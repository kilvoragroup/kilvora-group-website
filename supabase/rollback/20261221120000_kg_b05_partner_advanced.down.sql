-- =============================================================================
-- KILVORA GROUP — REVERSÃO LOCAL da M8 / KG-B05 (Partner Portal avançado + MFA de parceiro)
-- Migração revertida: supabase/migrations/20261221120000_kg_b05_partner_advanced.sql
--
-- Efeitos:
--   * remove as RPCs public.pb_*, as 4 funções internas, os 2 gatilhos (pt_proposals e
--     pt_partners) e as respectivas funções;
--   * remove as 10 tabelas private.pb_* (DADOS PERDIDOS: reposições de MFA, regras e comissões
--     demonstrativas, biblioteca, formação, demonstrações e ligações de suporte). Os pedidos do
--     Service Desk (private.sd_tickets) abertos por parceiros ficam intactos;
--   * repõe private.pt_is_active_partner com o corpo da M7 (sem exigência de aal2 — R-G3-05
--     deixa de vigorar) e remove private.pb_is_entitled_partner;
--   * repõe as listas da M7 em private.audit_log.entity_type e private.pt_events.entity
--     (NOT VALID se já houver registos pb_*/novas entidades: auditoria e histórico são imutáveis).
--
-- Execução (SÓ instâncias locais isoladas; no alojado será necessária a variante …hosted.down.sql,
-- a preparar e ensaiar numa cópia restaurada na homologação da M8):
--   docker exec -i <contentor_db> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q < este_ficheiro
-- Transacção única, sem CASCADE nem IF EXISTS: qualquer divergência aborta sem efeitos.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M8: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.pb_commissions') is null
     or to_regprocedure('private.pb_is_entitled_partner(uuid)') is null
     or to_regprocedure('public.pb_mfa_status()') is null then
    raise exception 'Reversão M8: a M8 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'pb\_%') <> 38 then
    raise exception 'Reversão M8: superfície pb_* inesperada (esperadas 38 RPCs)';
  end if;
end
$guard$;

-- 1. RPCs públicas pb_*.
do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'pb\_%'
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

-- 2. Gatilhos e funções internas.
drop trigger pb_on_proposal_approved on private.pt_proposals;
drop trigger pb_on_partner_ceased on private.pt_partners;
drop function private.pb_on_proposal_approved();
drop function private.pb_on_partner_ceased();
drop function private.pb_visible_course(uuid, uuid);
drop function private.pb_commission_compute(uuid);
drop function private.pb_reason(text);
drop function private.pb_require_admin();

-- 3. Tabelas (ordem inversa das dependências; políticas e índices caem com as tabelas).
drop table private.pb_support_links;
drop table private.pb_demos;
drop table private.pb_demo_envs;
drop table private.pb_training;
drop table private.pb_quiz_questions;
drop table private.pb_materials;
drop table private.pb_commissions;
drop table private.pb_rule_lines;
drop table private.pb_rule_sets;
drop table private.pb_mfa_recoveries;

-- 4. Auxiliar portal_guard: pt_is_active_partner volta ao corpo da M7 (mesmo dono e privilégios).
grant create on schema private to portal_guard;
set role portal_guard;
create or replace function private.pt_is_active_partner(p_partner_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.pt_owns_partner(p_partner_id)
     and exists (select 1 from private.pt_partners pt where pt.id = p_partner_id and pt.status = 'activo')
     and exists (
       select 1
       from private.role_assignments a
       join private.role_catalog c on c.code = a.role_code
       where a.user_id = private.jwt_sub()
         and a.role_code = 'partner'
         and a.revoked_at is null
         and c.active
         and c.scope = 'parceiro');
$fn$;
reset role;
revoke create on schema private from portal_guard;
drop function private.pb_is_entitled_partner(uuid);

-- 5. Listas da M7 (auditoria e histórico de parceiros).
alter table private.audit_log drop constraint audit_log_entity_type_valid;
alter table private.pt_events drop constraint pt_events_entity_valid;
do $lists$
declare
  v_audit text := 'NOT VALID';
  v_events text := 'NOT VALID';
begin
  if not exists (select 1 from private.audit_log where entity_type like 'pb\_%') then
    v_audit := '';
  end if;
  if not exists (select 1 from private.pt_events
                 where entity in ('mfa_recovery', 'commission', 'training', 'demo', 'support')) then
    v_events := '';
  end if;
  execute format($sql$alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article',
                      'partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                      'pt_proposal', 'pt_price')) %s$sql$, v_audit);
  execute format($sql$alter table private.pt_events add constraint pt_events_entity_valid
      check (entity in ('partner', 'agreement', 'prospect', 'conflict', 'opportunity', 'proposal')) %s$sql$,
    v_events);
end
$lists$;

do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private') and p.proname like 'pb\_%')
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and c.relname like 'pb\_%')
     or exists (select 1 from pg_catalog.pg_trigger where tgname like 'pb\_%')
     or (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'pt\_%') <> 29
     or pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
                                    where oid = 'private.pt_is_active_partner(uuid)'::regprocedure)) <> 'portal_guard'
     or position('aal2' in pg_catalog.pg_get_functiondef('private.pt_is_active_partner(uuid)'::regprocedure)) > 0
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M8: verificação final falhou';
  end if;
end
$verify$;

commit;
