-- =============================================================================
-- KILVORA GROUP — REVERSÃO LOCAL da M9 / WC.INT-HCM (DEMO, proposta simulada e avaliação)
-- Migração revertida: supabase/migrations/20261223120000_wc_int_hcm_demo.sql
--
-- Efeitos:
--   * remove as 8 RPCs public.wc_*, as 2 funções internas, o gatilho em public.tickets e a função;
--   * remove as 4 tabelas private.wc_* (DADOS PERDIDOS: agendamentos, simulações, avaliações e
--     histórico da DEMO). Os pedidos comerciais G1 (public.tickets `acesso_demo` /
--     `informacoes_hcm`) e o respectivo histórico ficam intactos;
--   * repõe a lista da M8 em private.audit_log.entity_type (NOT VALID se já houver registos wc_*:
--     a auditoria é imutável).
--
-- Execução (SÓ instâncias locais isoladas; no alojado exige a variante …hosted.down.sql, a
-- preparar e ensaiar numa cópia restaurada antes de qualquer aplicação alojada da M9):
--   docker exec -i <contentor_db> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q < este_ficheiro
-- Transacção única, sem CASCADE nem IF EXISTS: qualquer divergência aborta sem efeitos.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M9: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.wc_demos') is null
     or to_regprocedure('public.wc_request_demo(uuid,text,integer,text,date,text)') is null then
    raise exception 'Reversão M9: a M9 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'wc\_%') <> 8 then
    raise exception 'Reversão M9: superfície wc_* inesperada (esperadas 8 RPCs)';
  end if;
end
$guard$;

do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'wc\_%'
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

drop trigger wc_on_ticket_closed on public.tickets;
drop function private.wc_on_ticket_closed();
drop function private.wc_add_event(uuid, text, text, text, text, text);
drop function private.wc_reason(text, boolean);

drop table private.wc_events;
drop table private.wc_feedback;
drop table private.wc_simulations;
drop table private.wc_demos;

alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $lists$
declare
  v_audit text := 'NOT VALID';
begin
  if not exists (select 1 from private.audit_log where entity_type like 'wc\_%') then
    v_audit := '';
  end if;
  execute format($sql$alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article',
                      'partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                      'pt_proposal', 'pt_price',
                      'pb_mfa_recovery', 'pb_rule_set', 'pb_commission', 'pb_material', 'pb_demo_env',
                      'pb_demo', 'pb_support')) %s$sql$, v_audit);
end
$lists$;

do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private') and p.proname like 'wc\_%')
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and c.relname like 'wc\_%')
     or exists (select 1 from pg_catalog.pg_trigger where tgname like 'wc\_%')
     or (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'pb\_%') <> 38
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M9: verificação final falhou';
  end if;
end
$verify$;

commit;
