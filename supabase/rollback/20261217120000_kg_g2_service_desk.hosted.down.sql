-- =============================================================================
-- KILVORA GROUP — Reversão da M6 / KG-G2 (KILVORA SERVICE DESK) — VARIANTE PARA O SUPABASE ALOJADO.
-- Mesmo efeito que 20261217120000_kg_g2_service_desk.down.sql (que se mantém para o psql local),
-- mas compatível com `supabase db query`: sem comandos do psql; o ficheiro é enviado como uma
-- única mensagem e corre numa transacção explícita.
--
-- Papéis: a CLI liga-se como `cli_login_postgres` (NOINHERIT, membro de `postgres` com SET).
-- `SET LOCAL ROLE postgres` assume `postgres` só nesta transacção. O postgres alojado não é
-- superutilizador e é membro de portal_guard/portal_definer com INHERIT false: as funções desses
-- donos só se removem com `SET LOCAL ROLE <dono>`.
--
-- Execução, só com autorização expressa, plano aprovado e cópia de segurança recente:
--   npx.cmd supabase db query --remote -f supabase\rollback\20261217120000_kg_g2_service_desk.hosted.down.sql --yes
--   npx.cmd supabase migration repair --status reverted 20261217120000 --remote
--
-- Âmbito declarado da perda (verificado antes do COMMIT; tudo o resto fica intacto):
--   * dados das 14 tabelas private.sd_* (pedidos de suporte, mensagens, notas internas, eventos,
--     alertas, notificações, avaliações, artigos, políticas SLA, calendários e serviços).
-- Perfis, organizações, pedidos comerciais, equipas, papéis e auditoria não mudam (a auditoria
-- é imutável: registos sd_* ficam e a restrição da M5 é reposta NOT VALID se existirem).
-- Regras: sem CASCADE, sem IF EXISTS, sem DROP OWNED BY, sem db reset. Qualquer erro reverte tudo.
-- =============================================================================
begin;

set local role postgres;

do $guard$
begin
  if session_user not in ('cli_login_postgres', 'postgres') then
    raise exception 'Reversão M6 (alojado): papel de sessão não autorizado (%)', session_user;
  end if;
  if current_user <> 'postgres' then
    raise exception 'Reversão M6 (alojado): executar como postgres (actual: %)', current_user;
  end if;
  if not pg_has_role('postgres', 'portal_definer', 'MEMBER')
     or not pg_has_role('postgres', 'portal_guard', 'MEMBER') then
    raise exception 'Reversão M6 (alojado): postgres sem SET para portal_definer/portal_guard';
  end if;
  if to_regclass('private.sd_tickets') is null
     or to_regprocedure('public.sd_create_ticket(uuid,text,text,text,text,text,text,text,uuid)') is null then
    raise exception 'Reversão M6 (alojado): a M6 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'sd\_%') <> 48 then
    raise exception 'Reversão M6 (alojado): superfície sd_* inesperada (esperadas 48 RPCs)';
  end if;
end
$guard$;

-- Referência dos dados que NÃO podem mudar (verificada no fim, antes do COMMIT).
create temp table m6_rollback_before on commit drop as
  select (select count(*) from auth.users)               as auth_users,
         (select count(*) from public.profiles)          as profiles,
         (select count(*) from public.accounts)          as accounts,
         (select count(*) from public.account_members)   as members,
         (select count(*) from public.user_roles)        as user_roles,
         (select count(*) from public.tickets)           as tickets,
         (select count(*) from public.ticket_events)     as ticket_events,
         (select count(*) from public.ticket_messages)   as ticket_messages,
         (select count(*) from private.teams)            as teams,
         (select count(*) from private.team_members)     as team_members,
         (select count(*) from private.role_assignments) as role_assignments,
         (select count(*) from private.system_bootstrap) as system_bootstrap,
         (select count(*) from private.audit_log)        as audit_log,
         (select max(id) from private.audit_log)         as audit_max_id,
         (select count(*) from private.sd_tickets)       as sd_tickets;

-- 1. RPCs públicas (48) e funções internas (dono portal_definer).
set local role portal_definer;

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

set local role postgres;

-- 3. Políticas acrescentadas a tabelas existentes (dono postgres).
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

-- 5. Auxiliares portal_guard e utilitários (dono postgres).
set local role portal_guard;
drop function private.sd_is_eligible(uuid, uuid, integer);
drop function private.sd_can_work(uuid);
drop function private.sd_can_view(uuid);
drop function private.sd_in_team(uuid);
drop function private.sd_has_level(integer);
drop function private.sd_is_config_admin();
drop function private.sd_is_manager();
drop function private.sd_is_agent();
set local role postgres;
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
declare
  b record;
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
    raise exception 'Reversão M6 (alojado): verificação estrutural falhou';
  end if;
  select * into b from m6_rollback_before;
  if (select count(*) from auth.users) <> b.auth_users
     or (select count(*) from public.profiles) <> b.profiles
     or (select count(*) from public.accounts) <> b.accounts
     or (select count(*) from public.account_members) <> b.members
     or (select count(*) from public.user_roles) <> b.user_roles
     or (select count(*) from public.tickets) <> b.tickets
     or (select count(*) from public.ticket_events) <> b.ticket_events
     or (select count(*) from public.ticket_messages) <> b.ticket_messages
     or (select count(*) from private.teams) <> b.teams
     or (select count(*) from private.team_members) <> b.team_members
     or (select count(*) from private.role_assignments) <> b.role_assignments
     or (select count(*) from private.system_bootstrap) <> b.system_bootstrap
     or (select count(*) from private.audit_log) <> b.audit_log
     or (select max(id) from private.audit_log) is distinct from b.audit_max_id then
    raise exception 'Reversão M6 (alojado): dados fora do âmbito alterados';
  end if;
  raise notice 'Reversão M6 (alojado): concluída; pedidos de suporte descartados: %', b.sd_tickets;
end
$verify$;

commit;
