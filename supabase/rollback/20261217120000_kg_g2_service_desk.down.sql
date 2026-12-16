-- =============================================================================
-- KILVORA GROUP — REVERSÃO LOCAL da M6 / KG-G2 (KILVORA SERVICE DESK)
-- Migração revertida: supabase/migrations/20261217120000_kg_g2_service_desk.sql
--
-- Efeitos:
--   * remove as 48 RPCs public.sd_*, as 10 funções internas, os 8 auxiliares portal_guard,
--     os 7 utilitários temporais, a função de protecção de pedidos e a sequência de referências;
--   * remove as 14 tabelas private.sd_* (DADOS DE SUPORTE PERDIDOS: pedidos, mensagens, notas,
--     eventos, alertas, notificações, avaliações, artigos, políticas e calendários);
--   * remove as políticas/privilégios acrescentados a teams, team_members e role_assignments;
--   * repõe a lista de entity_type da M5 em private.audit_log (NOT VALID se já houver registos
--     sd_*: a auditoria é imutável e não se apaga).
--
-- Execução (SÓ instâncias locais isoladas; nunca no alojado, que exige reversão própria):
--   docker exec -i <contentor_db> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q < este_ficheiro
-- Transacção única, sem CASCADE nem IF EXISTS: qualquer divergência aborta sem efeitos.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M6: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.sd_tickets') is null
     or to_regprocedure('public.sd_create_ticket(uuid,text,text,text,text,text,text,text,uuid)') is null then
    raise exception 'Reversão M6: a M6 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'sd\_%') <> 48 then
    raise exception 'Reversão M6: superfície sd_* inesperada (esperadas 48 RPCs)';
  end if;
end
$guard$;

-- 1. RPCs públicas (48).
do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'sd\_%'
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

-- 2. Funções internas (dependem do tipo de linha private.sd_tickets).
drop function private.sd_do_reopen(private.sd_tickets, text);
drop function private.sd_record_first_response(private.sd_tickets);
drop function private.sd_resumed_due(private.sd_tickets);
drop function private.sd_notify_staff(private.sd_tickets, text, text);
drop function private.sd_notify_managers(uuid, text, text);
drop function private.sd_notify(uuid, uuid, text, text);
drop function private.sd_reason(text, boolean);
drop function private.sd_add_event(uuid, text, text, text, jsonb, text);
drop function private.sd_lock_ticket(uuid, integer);
drop function private.sd_require_agent();

-- 3. Políticas acrescentadas a tabelas existentes.
drop policy portal_definer_select_sd on private.role_assignments;
drop policy portal_definer_select_sd on private.team_members;
drop policy portal_guard_read on private.team_members;
drop policy portal_guard_read on private.teams;
revoke select (team_id, user_id, removed_at) on private.team_members from portal_guard;
revoke select (id, active) on private.teams from portal_guard;

-- 4. Tabelas (políticas, índices, gatilhos e sequências de identidade caem com cada tabela).
drop table private.sd_kb_articles;
drop table private.sd_surveys;
drop table private.sd_notifications;
drop table private.sd_sla_alerts;
drop table private.sd_events;
drop table private.sd_internal_notes;
drop table private.sd_messages;
drop table private.sd_tickets;
drop table private.sd_account_support;
drop table private.sd_services;
drop table private.sd_sla_targets;
drop table private.sd_sla_policies;
drop table private.sd_calendar_holidays;
drop table private.sd_calendars;
drop sequence private.sd_ticket_reference_seq;
drop function private.sd_protect_ticket();

-- 5. Auxiliares portal_guard e utilitários.
drop function private.sd_is_eligible(uuid, uuid, integer);
drop function private.sd_can_work(uuid);
drop function private.sd_can_view(uuid);
drop function private.sd_in_team(uuid);
drop function private.sd_has_level(integer);
drop function private.sd_is_config_admin();
drop function private.sd_is_manager();
drop function private.sd_is_agent();
drop function private.sd_next_reference();
drop function private.sd_due(uuid, text, text, timestamptz, text);
drop function private.sd_current_policy(text);
drop function private.sd_business_minutes_between(timestamptz, timestamptz, text);
drop function private.sd_add_business_minutes(timestamptz, integer, text);
drop function private.sd_target_minutes(integer, text, text);
drop function private.sd_priority(text, text);

-- 6. Auditoria: lista de entity_type da M5.
alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $audit$
begin
  if exists (select 1 from private.audit_log where entity_type like 'sd\_%') then
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document')) not valid;
  else
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document'));
  end if;
end
$audit$;

do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private') and p.proname like 'sd\_%')
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and c.relname like 'sd\_%')
     or exists (select 1 from pg_catalog.pg_policies
                where schemaname = 'private'
                  and ((tablename in ('teams', 'team_members') and policyname = 'portal_guard_read')
                       or (tablename in ('role_assignments', 'team_members')
                           and policyname = 'portal_definer_select_sd')))
     or has_any_column_privilege('portal_guard', 'private.teams', 'SELECT')
     or has_any_column_privilege('portal_guard', 'private.team_members', 'SELECT')
     or to_regprocedure('private.has_role(text)') is null
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M6: verificação final falhou';
  end if;
end
$verify$;

commit;
