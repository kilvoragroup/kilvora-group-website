-- =============================================================================
-- KILVORA GROUP — Reversão da M7 / KG-G3 (KILVORA PARTNER PORTAL, KG-B04) — VARIANTE PARA O
-- SUPABASE ALOJADO. Mesmo efeito que 20261219120000_kg_g3_partner_portal.down.sql (que se mantém
-- para o psql local), mas compatível com `supabase db query`: sem comandos do psql; o ficheiro é
-- enviado como uma única mensagem e corre numa transacção explícita.
--
-- Papéis: a CLI liga-se como `cli_login_postgres` (NOINHERIT, membro de `postgres` com SET).
-- `SET LOCAL ROLE postgres` assume `postgres` só nesta transacção. O postgres alojado não é
-- superutilizador e é membro de portal_guard/portal_definer com INHERIT false: as funções desses
-- donos só se removem com `SET LOCAL ROLE <dono>`.
--
-- Execução, só com autorização expressa, plano aprovado e cópia de segurança recente:
--   npx.cmd supabase db query --remote -f supabase\rollback\20261219120000_kg_g3_partner_portal.hosted.down.sql --yes
--   npx.cmd supabase migration repair --status reverted 20261219120000 --remote
--
-- Âmbito declarado da perda (verificado antes do COMMIT; tudo o resto fica intacto):
--   * dados das 9 tabelas private.pt_* e de private.team_status_changes (parceiros, acordos,
--     carteiras, conflitos, oportunidades, preçário, propostas, histórico e motivos de activação).
-- Ficam como registo inerte (tabelas da M5): atribuições do papel `partner` em
-- private.role_assignments e o estado `active` das equipas alterado pela RPC.
-- Perfis, organizações, pedidos, Service Desk (M6), equipas, papéis e auditoria não mudam (a
-- auditoria é imutável: registos partner/pt_* ficam e a restrição da M6 é reposta NOT VALID).
-- Regras: sem CASCADE, sem IF EXISTS, sem DROP OWNED BY, sem db reset. Qualquer erro reverte tudo.
-- =============================================================================
begin;

set local role postgres;

do $guard$
begin
  if session_user not in ('cli_login_postgres', 'postgres') then
    raise exception 'Reversão M7 (alojado): papel de sessão não autorizado (%)', session_user;
  end if;
  if current_user <> 'postgres' then
    raise exception 'Reversão M7 (alojado): executar como postgres (actual: %)', current_user;
  end if;
  if not pg_has_role('postgres', 'portal_definer', 'MEMBER')
     or not pg_has_role('postgres', 'portal_guard', 'MEMBER') then
    raise exception 'Reversão M7 (alojado): postgres sem SET para portal_definer/portal_guard';
  end if;
  if to_regclass('private.pt_partners') is null
     or to_regprocedure('public.pt_apply(text,text,text,text)') is null
     or to_regprocedure('public.admin_set_team_active(uuid,boolean,text)') is null then
    raise exception 'Reversão M7 (alojado): a M7 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'pt\_%') <> 29 then
    raise exception 'Reversão M7 (alojado): superfície pt_* inesperada (esperadas 29 RPCs)';
  end if;
end
$guard$;

-- Referência dos dados que NÃO podem mudar (verificada no fim, antes do COMMIT).
create temp table m7_rollback_before on commit drop as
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
         (select count(*) from private.sd_tickets)       as sd_tickets,
         (select count(*) from private.sd_kb_articles)   as sd_kb_articles,
         (select count(*) from private.audit_log)        as audit_log,
         (select max(id) from private.audit_log)         as audit_max_id,
         (select count(*) from private.pt_partners)      as pt_partners;

-- 1. RPCs públicas (29 pt_* + admin_set_team_active) e funções internas (dono portal_definer).
set local role portal_definer;
do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active')
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

-- 2. Funções internas (algumas dependem dos tipos de linha das tabelas).
drop function private.pt_conflict_target(private.pt_conflicts);
drop function private.pt_prices_current(uuid);
drop function private.pt_recalc_proposal(uuid);
drop function private.pt_cancel_open_work(uuid, uuid, text);
drop function private.pt_agreement_valid(uuid, text);
drop function private.pt_add_event(uuid, text, uuid, text, text, text, text);
drop function private.pt_require_commercial();
drop function private.pt_require_partner();

set local role postgres;

-- 3. Políticas acrescentadas a tabelas da M5 (dono postgres).
drop policy portal_definer_update_pt on private.role_assignments;
drop policy portal_definer_insert_pt on private.role_assignments;
drop policy portal_definer_select_pt on private.role_assignments;

-- 4. Tabelas (políticas, índices, gatilhos e sequências de identidade caem com cada tabela).
drop table private.team_status_changes;
drop table private.pt_events;
drop table private.pt_proposal_lines;
drop table private.pt_proposals;
drop table private.pt_price_list;
drop table private.pt_opportunities;
drop table private.pt_conflicts;
drop table private.pt_prospects;
drop table private.pt_agreements;
drop table private.pt_partners;
drop sequence private.pt_proposal_reference_seq;
drop sequence private.pt_opportunity_reference_seq;
drop function private.pt_protect_line();
drop function private.pt_protect_row();

-- 5. Auxiliares portal_guard e utilitários (dono postgres).
set local role portal_guard;
drop function private.pt_prospect_taken(text, text, text);
drop function private.pt_can_view(uuid);
drop function private.pt_is_partner();
drop function private.pt_is_active_partner(uuid);
drop function private.pt_owns_partner(uuid);
drop function private.pt_is_commercial();
set local role postgres;
drop function private.pt_next_reference(text);
drop function private.pt_tax_key(text);
drop function private.pt_company_key(text);

-- 6. Auditoria: lista de entity_type da M6.
alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $audit$
begin
  if exists (select 1 from private.audit_log where entity_type = 'partner' or entity_type like 'pt\_%') then
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article')) not valid;
  else
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article'));
  end if;
end
$audit$;

do $verify$
declare
  b record;
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private')
               and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active'))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and (c.relname like 'pt\_%' or c.relname like 'team_status_changes%'))
     or exists (select 1 from pg_catalog.pg_policies
                where schemaname = 'private' and tablename = 'role_assignments' and policyname like '%\_pt')
     or to_regclass('private.sd_tickets') is null
     or to_regprocedure('private.has_role(text)') is null
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M7 (alojado): verificação estrutural falhou';
  end if;
  select * into b from m7_rollback_before;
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
     or (select count(*) from private.sd_tickets) <> b.sd_tickets
     or (select count(*) from private.sd_kb_articles) <> b.sd_kb_articles
     or (select count(*) from private.audit_log) <> b.audit_log
     or (select max(id) from private.audit_log) is distinct from b.audit_max_id then
    raise exception 'Reversão M7 (alojado): dados fora do âmbito alterados';
  end if;
  raise notice 'Reversão M7 (alojado): concluída; parceiros descartados: %', b.pt_partners;
end
$verify$;

commit;
