-- =============================================================================
-- KILVORA GROUP — Reversão da M9 / WC.INT-HCM (DEMO, proposta simulada e avaliação) — VARIANTE
-- PARA O SUPABASE ALOJADO. Mesmo efeito que 20261223120000_wc_int_hcm_demo.down.sql (que se
-- mantém para o psql local), mas compatível com `supabase db query`: sem comandos do psql; o
-- ficheiro é enviado como uma única mensagem e corre numa transacção explícita.
--
-- Papéis: a CLI liga-se como `cli_login_postgres` (NOINHERIT, membro de `postgres` com SET).
-- `SET LOCAL ROLE postgres` assume `postgres` só nesta transacção. O postgres alojado não é
-- superutilizador e é membro de portal_definer com INHERIT false: as funções desse dono só se
-- removem com `SET LOCAL ROLE portal_definer`.
--
-- Execução, só com autorização expressa, plano aprovado e cópia de segurança recente:
--   npx.cmd supabase db query --remote -f supabase\rollback\20261223120000_wc_int_hcm_demo.hosted.down.sql --yes
--   npx.cmd supabase migration repair --status reverted 20261223120000 --remote
--
-- Âmbito declarado da perda (verificado antes do COMMIT; tudo o resto fica intacto):
--   * dados das 4 tabelas private.wc_* (agendamentos, simulações, avaliações e histórico da DEMO).
-- Os pedidos comerciais G1 (public.tickets `acesso_demo` / `informacoes_hcm`), o seu histórico,
-- perfis, organizações, Service Desk (M6), Partner Portal (M7/M8), papéis e auditoria não mudam
-- (a auditoria é imutável: a restrição da M8 é reposta NOT VALID se houver registos wc_*).
-- Regras: sem CASCADE, sem IF EXISTS, sem DROP OWNED BY, sem db reset.
-- =============================================================================
begin;

set local role postgres;

do $guard$
begin
  if session_user not in ('cli_login_postgres', 'postgres') then
    raise exception 'Reversão M9 (alojado): papel de sessão não autorizado (%)', session_user;
  end if;
  if current_user <> 'postgres' then
    raise exception 'Reversão M9 (alojado): executar como postgres (actual: %)', current_user;
  end if;
  if not pg_has_role('postgres', 'portal_definer', 'MEMBER') then
    raise exception 'Reversão M9 (alojado): postgres sem SET para portal_definer';
  end if;
  if to_regclass('private.wc_demos') is null
     or to_regprocedure('public.wc_request_demo(uuid,text,integer,text,date,text)') is null then
    raise exception 'Reversão M9 (alojado): a M9 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'wc\_%') <> 8 then
    raise exception 'Reversão M9 (alojado): superfície wc_* inesperada (esperadas 8 RPCs)';
  end if;
end
$guard$;

-- Referência dos dados que NÃO podem mudar (verificada no fim, antes do COMMIT).
create temp table m9_rollback_before on commit drop as
  select (select count(*) from auth.users)               as auth_users,
         (select count(*) from public.profiles)          as profiles,
         (select count(*) from public.accounts)          as accounts,
         (select count(*) from public.account_members)   as members,
         (select count(*) from public.user_roles)        as user_roles,
         (select count(*) from public.tickets)           as tickets,
         (select count(*) from public.ticket_events)     as ticket_events,
         (select count(*) from private.role_assignments) as role_assignments,
         (select count(*) from private.sd_tickets)       as sd_tickets,
         (select count(*) from private.pt_partners)      as pt_partners,
         (select count(*) from private.pb_commissions)   as pb_commissions,
         (select count(*) from private.audit_log)        as audit_log,
         (select max(id) from private.audit_log)         as audit_max_id,
         (select count(*) from private.wc_demos)         as wc_demos;

-- 1. RPCs públicas wc_* e funções internas (dono portal_definer).
set local role portal_definer;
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

drop function private.wc_add_event(uuid, text, text, text, text, text);
drop function private.wc_reason(text, boolean);
set local role postgres;

-- 2. Gatilho e respectiva função (dono postgres).
drop trigger wc_on_ticket_closed on public.tickets;
drop function private.wc_on_ticket_closed();

-- 3. Tabelas (ordem inversa das dependências; políticas e índices caem com as tabelas).
drop table private.wc_events;
drop table private.wc_feedback;
drop table private.wc_simulations;
drop table private.wc_demos;

-- 4. Lista de auditoria da M8 (NOT VALID se já houver registos wc_*: a auditoria é imutável).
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

-- 5. Verificação estrutural e dos dados fora do âmbito (falha → ROLLBACK de tudo).
do $verify$
declare
  b record;
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private') and p.proname like 'wc\_%')
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and c.relname like 'wc\_%')
     or exists (select 1 from pg_catalog.pg_trigger where tgname like 'wc\_%')
     or (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'pb\_%') <> 38
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'public', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M9 (alojado): verificação estrutural falhou';
  end if;
  select * into b from m9_rollback_before;
  if (select count(*) from auth.users) <> b.auth_users
     or (select count(*) from public.profiles) <> b.profiles
     or (select count(*) from public.accounts) <> b.accounts
     or (select count(*) from public.account_members) <> b.members
     or (select count(*) from public.user_roles) <> b.user_roles
     or (select count(*) from public.tickets) <> b.tickets
     or (select count(*) from public.ticket_events) <> b.ticket_events
     or (select count(*) from private.role_assignments) <> b.role_assignments
     or (select count(*) from private.sd_tickets) <> b.sd_tickets
     or (select count(*) from private.pt_partners) <> b.pt_partners
     or (select count(*) from private.pb_commissions) <> b.pb_commissions
     or (select count(*) from private.audit_log) <> b.audit_log
     or (select max(id) from private.audit_log) is distinct from b.audit_max_id then
    raise exception 'Reversão M9 (alojado): dados fora do âmbito alterados';
  end if;
  raise notice 'Reversão M9 (alojado): concluída; DEMO descartadas: %', b.wc_demos;
end
$verify$;

commit;
