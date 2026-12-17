-- =============================================================================
-- KILVORA GROUP — Reversão da M8 / KG-B05 (Partner Portal avançado + MFA de parceiro) — VARIANTE
-- PARA O SUPABASE ALOJADO. Mesmo efeito que 20261221120000_kg_b05_partner_advanced.down.sql (que se
-- mantém para o psql local), mas compatível com `supabase db query`: sem comandos do psql; o
-- ficheiro é enviado como uma única mensagem e corre numa transacção explícita.
--
-- Papéis: a CLI liga-se como `cli_login_postgres` (NOINHERIT, membro de `postgres` com SET).
-- `SET LOCAL ROLE postgres` assume `postgres` só nesta transacção. O postgres alojado não é
-- superutilizador e é membro de portal_guard/portal_definer com INHERIT false: as funções desses
-- donos só se removem/substituem com `SET LOCAL ROLE <dono>`.
--
-- Execução, só com autorização expressa, plano aprovado e cópia de segurança recente:
--   npx.cmd supabase db query --remote -f supabase\rollback\20261221120000_kg_b05_partner_advanced.hosted.down.sql --yes
--   npx.cmd supabase migration repair --status reverted 20261221120000 --remote
--
-- Âmbito declarado da perda (verificado antes do COMMIT; tudo o resto fica intacto):
--   * dados das 10 tabelas private.pb_* (reposições de MFA, regras e comissões demonstrativas,
--     biblioteca, formação, demonstrações e ligações de suporte).
-- private.pt_is_active_partner volta ao corpo da M7 (R-G3-05 deixa de vigorar). Perfis,
-- organizações, pedidos, Service Desk (M6), parceiros e propostas (M7), papéis e auditoria não
-- mudam (auditoria e histórico são imutáveis: as restrições da M7 são repostas NOT VALID se houver
-- registos da M8). Regras: sem CASCADE, sem IF EXISTS, sem DROP OWNED BY, sem db reset.
-- =============================================================================
begin;

set local role postgres;

do $guard$
begin
  if session_user not in ('cli_login_postgres', 'postgres') then
    raise exception 'Reversão M8 (alojado): papel de sessão não autorizado (%)', session_user;
  end if;
  if current_user <> 'postgres' then
    raise exception 'Reversão M8 (alojado): executar como postgres (actual: %)', current_user;
  end if;
  if not pg_has_role('postgres', 'portal_definer', 'MEMBER')
     or not pg_has_role('postgres', 'portal_guard', 'MEMBER') then
    raise exception 'Reversão M8 (alojado): postgres sem SET para portal_definer/portal_guard';
  end if;
  if to_regclass('private.pb_commissions') is null
     or to_regprocedure('private.pb_is_entitled_partner(uuid)') is null
     or to_regprocedure('public.pb_mfa_status()') is null then
    raise exception 'Reversão M8 (alojado): a M8 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'pb\_%') <> 38 then
    raise exception 'Reversão M8 (alojado): superfície pb_* inesperada (esperadas 38 RPCs)';
  end if;
end
$guard$;

-- Referência dos dados que NÃO podem mudar (verificada no fim, antes do COMMIT).
create temp table m8_rollback_before on commit drop as
  select (select count(*) from auth.users)               as auth_users,
         (select count(*) from public.profiles)          as profiles,
         (select count(*) from public.accounts)          as accounts,
         (select count(*) from public.account_members)   as members,
         (select count(*) from public.user_roles)        as user_roles,
         (select count(*) from public.tickets)           as tickets,
         (select count(*) from private.teams)            as teams,
         (select count(*) from private.role_assignments) as role_assignments,
         (select count(*) from private.sd_tickets)       as sd_tickets,
         (select count(*) from private.pt_partners)      as pt_partners,
         (select count(*) from private.pt_agreements)    as pt_agreements,
         (select count(*) from private.pt_proposals)     as pt_proposals,
         (select count(*) from private.pt_events)        as pt_events,
         (select count(*) from private.audit_log)        as audit_log,
         (select max(id) from private.audit_log)         as audit_max_id,
         (select count(*) from private.pb_commissions)   as pb_commissions;

-- 1. RPCs públicas pb_* e funções internas (dono portal_definer).
set local role portal_definer;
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

drop function private.pb_visible_course(uuid, uuid);
drop function private.pb_commission_compute(uuid);
drop function private.pb_reason(text);
drop function private.pb_require_admin();
set local role postgres;

-- 2. Gatilhos e respectivas funções (dono postgres).
drop trigger pb_on_proposal_approved on private.pt_proposals;
drop trigger pb_on_partner_ceased on private.pt_partners;
drop function private.pb_on_proposal_approved();
drop function private.pb_on_partner_ceased();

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
set local role portal_guard;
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
drop function private.pb_is_entitled_partner(uuid);
set local role postgres;
revoke create on schema private from portal_guard;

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
declare
  b record;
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
    raise exception 'Reversão M8 (alojado): verificação estrutural falhou';
  end if;
  select * into b from m8_rollback_before;
  if (select count(*) from auth.users) <> b.auth_users
     or (select count(*) from public.profiles) <> b.profiles
     or (select count(*) from public.accounts) <> b.accounts
     or (select count(*) from public.account_members) <> b.members
     or (select count(*) from public.user_roles) <> b.user_roles
     or (select count(*) from public.tickets) <> b.tickets
     or (select count(*) from private.teams) <> b.teams
     or (select count(*) from private.role_assignments) <> b.role_assignments
     or (select count(*) from private.sd_tickets) <> b.sd_tickets
     or (select count(*) from private.pt_partners) <> b.pt_partners
     or (select count(*) from private.pt_agreements) <> b.pt_agreements
     or (select count(*) from private.pt_proposals) <> b.pt_proposals
     or (select count(*) from private.pt_events) <> b.pt_events
     or (select count(*) from private.audit_log) <> b.audit_log
     or (select max(id) from private.audit_log) is distinct from b.audit_max_id then
    raise exception 'Reversão M8 (alojado): dados fora do âmbito alterados';
  end if;
  raise notice 'Reversão M8 (alojado): concluída; comissões demonstrativas descartadas: %', b.pb_commissions;
end
$verify$;

commit;
