-- =============================================================================
-- KILVORA GROUP — MY KILVORA
-- Reversão da M5 / KG-G1 (20261215120000_kg_g1_foundation). APENAS AMBIENTE LOCAL.
-- Repõe o estado exacto da M4: sem tabelas privadas G1, sem RPCs G1, auxiliares
-- is_account_member/is_account_owner/can_view_ticket com o corpo da M2, política
-- api_tickets_select com o corpo da M3, colunas de revogação e de autorização removidas,
-- lista de entity_type da auditoria da M1.
-- Variante para o Supabase alojado (preparada, não executada):
--   supabase/rollback/20261215120000_kg_g1_foundation.hosted.down.sql
--
-- Efeitos sobre dados (locais, sintéticos):
--   * Perdem-se convites, equipas, papéis granulares, subscrições/pedidos de ampliação
--     sintéticos, registos de documentos e leituras de notificações.
--   * Membros voltam a ver todos os pedidos da organização (regra da M2/M3); perde-se a
--     autorização expressa por membro (can_view_all_tickets).
--   * Associações REVOGADAS são apagadas antes de remover revoked_at: sem esta coluna
--     voltariam a dar acesso (reactivação silenciosa). O facto fica na auditoria.
--   * Organizações criadas com create_organization e os seus pedidos comerciais mantêm-se
--     (são dados válidos no modelo da M4).
--   * private.audit_log é imutável: se já houver linhas com os novos entity_type, a
--     restrição da M1 é reposta NOT VALID (aplica-se a todas as linhas novas).
--
-- Execução (PowerShell), só com autorização expressa:
--   Get-Content -Encoding UTF8 supabase\rollback\20261215120000_kg_g1_foundation.down.sql |
--     docker exec -i <contentor_db_local> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f -
--   npx.cmd supabase migration repair --status reverted 20261215120000 --local
--
-- Regras: sem CASCADE, sem IF EXISTS, sem DROP OWNED BY, sem db reset.
-- Transacção única explícita: qualquer erro reverte tudo.
-- =============================================================================

\set ON_ERROR_STOP on

begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M5: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.account_invitations') is null
     or to_regprocedure('public.create_organization(text,text,text)') is null then
    raise exception 'Reversão M5: a M5 não está aplicada';
  end if;
end
$guard$;

-- 1. Políticas novas em tabelas existentes (dependem de jwt_email e de account_invitations);
--    política da API para pedidos com o corpo da M3 (deixa de usar can_view_account_ticket).
alter policy api_tickets_select on public.tickets
  using (
    private.is_account_member(account_id)
    or (assigned_operator_id = (select private.jwt_sub()) and (select private.is_staff()))
    or (select private.is_admin()));
drop policy portal_definer_select_org_member on public.profiles;
drop policy portal_definer_select_new_or_invited on public.accounts;
drop policy portal_definer_insert on public.accounts;
drop policy portal_definer_select_owner on public.account_members;
drop policy portal_definer_insert on public.account_members;
drop policy portal_definer_update on public.account_members;

-- 2. RPCs G1.
drop function public.create_organization(text, text, text);
drop function public.my_organizations();
drop function public.account_members_overview(uuid);
drop function public.account_invitations_overview(uuid);
drop function public.invite_account_member(uuid, text);
drop function public.revoke_account_invitation(uuid);
drop function public.my_account_invitations();
drop function public.accept_account_invitation(uuid);
drop function public.decline_account_invitation(uuid);
drop function public.remove_account_member(uuid, uuid);
drop function public.set_member_ticket_access(uuid, uuid, boolean);
drop function public.create_account_ticket(uuid, public.ticket_type, text, text);
drop function public.service_catalog_list();
drop function public.account_subscriptions_list(uuid);
drop function public.request_capacity_increase(uuid, integer, text);
drop function public.account_capacity_requests(uuid);
drop function public.account_documents_list(uuid);
drop function public.my_notifications(integer);
drop function public.mark_notifications_read(uuid);
drop function public.role_catalog_list();
drop function public.admin_create_team(text, text, text);
drop function public.admin_set_team_member(uuid, uuid, boolean);
drop function public.admin_grant_role_assignment(uuid, text, uuid, text);
drop function public.admin_revoke_role_assignment(uuid, text);
drop function public.admin_teams_overview();
drop function public.admin_staff_directory();
drop function public.admin_role_assignments_list();
drop function public.admin_upsert_subscription(uuid, text, text, integer, integer, text);
drop function public.admin_capacity_requests(boolean);
drop function public.admin_decide_capacity_request(uuid, text, text);
drop function public.admin_register_document(uuid, text, text, text);
drop function public.admin_withdraw_document(uuid);
drop function private.require_client();
drop function private.has_role(text);

-- 3. Auxiliares: corpo exacto da M2 (dono portal_guard mantém-se; CREATE temporário).
grant create on schema private to portal_guard;
set role portal_guard;
create or replace function private.is_account_member(p_account_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1
    from public.account_members m
    join public.profiles p on p.id = m.user_id
    where m.account_id = p_account_id
      and m.user_id = private.jwt_sub()
      and p.kind = 'cliente'
      and p.status = 'activo');
$fn$;

create or replace function private.is_account_owner(p_account_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1
    from public.account_members m
    join public.profiles p on p.id = m.user_id
    where m.account_id = p_account_id
      and m.user_id = private.jwt_sub()
      and m.member_role = 'titular'
      and p.kind = 'cliente'
      and p.status = 'activo');
$fn$;

create or replace function private.can_view_ticket(p_ticket_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1 from public.tickets t
    where t.id = p_ticket_id
      and (private.is_account_member(t.account_id)
           or (t.assigned_operator_id = private.jwt_sub() and private.is_staff())
           or private.is_admin()));
$fn$;
drop function private.can_view_account_ticket(uuid, uuid);
reset role;
revoke create on schema private from portal_guard;

-- 4. Tabelas privadas G1 (políticas, índices e privilégios caem com cada tabela).
drop table private.notification_reads;
drop table private.account_documents;
drop table private.capacity_requests;
drop table private.account_subscriptions;
drop table private.service_catalog;
drop table private.role_assignments;
drop table private.team_members;
drop table private.teams;
drop table private.role_catalog;
drop table private.account_invitations;

-- Só depois das tabelas: as políticas de account_invitations dependem de jwt_email.
drop function private.jwt_email();

-- 5. Privilégios novos em tabelas existentes.
revoke select (revoked_at, can_view_all_tickets) on public.account_members from portal_guard;
revoke select (requester_id) on public.tickets from portal_guard;
revoke select (full_name) on public.profiles from portal_definer;
revoke select (name, country, sector, created_at) on public.accounts from portal_definer;
revoke insert (id, name, country, sector, created_by) on public.accounts from portal_definer;
revoke select (revoked_at, revoked_by, invited_by, created_at, can_view_all_tickets)
  on public.account_members from portal_definer;
revoke insert (account_id, user_id, member_role, invited_by) on public.account_members from portal_definer;
revoke update (revoked_at, revoked_by, invited_by, can_view_all_tickets) on public.account_members from portal_definer;

-- 6. Associações revogadas não podem regressar como activas.
delete from public.account_members where revoked_at is not null;
alter table public.account_members drop constraint account_members_titular_not_revoked;
alter table public.account_members drop constraint account_members_revocation_consistent;
alter table public.account_members drop column can_view_all_tickets;
alter table public.account_members drop column invited_by;
alter table public.account_members drop column revoked_by;
alter table public.account_members drop column revoked_at;

-- 7. Auditoria: lista de entity_type da M1.
alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $audit$
begin
  if exists (select 1 from private.audit_log
             where entity_type not in ('profile', 'account', 'account_member', 'user_role', 'ticket',
                                       'staff_provisioning', 'system')) then
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket',
                      'staff_provisioning', 'system')) not valid;
  else
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket',
                      'staff_provisioning', 'system'));
  end if;
end
$audit$;

do $verify$
begin
  if to_regclass('private.account_invitations') is not null
     or to_regclass('private.role_assignments') is not null
     or to_regprocedure('public.create_organization(text,text,text)') is not null
     or to_regprocedure('private.jwt_email()') is not null
     or to_regprocedure('private.has_role(text)') is not null
     or to_regprocedure('private.can_view_account_ticket(uuid,uuid)') is not null
     or to_regprocedure('public.set_member_ticket_access(uuid,uuid,boolean)') is not null
     or (select qual from pg_catalog.pg_policies
         where schemaname = 'public' and tablename = 'tickets' and policyname = 'api_tickets_select')
        not like '%is_account_member(account_id)%'
     or has_column_privilege('portal_guard', 'public.tickets', 'requester_id', 'SELECT')
     or exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'account_members'
                  and column_name in ('revoked_at', 'revoked_by', 'invited_by', 'can_view_all_tickets'))
     or exists (select 1 from pg_catalog.pg_policies
                where schemaname = 'public'
                  and ((tablename = 'profiles' and policyname = 'portal_definer_select_org_member')
                       or (tablename in ('accounts', 'account_members')
                           and policyname in ('portal_definer_select_new_or_invited', 'portal_definer_select_owner',
                                              'portal_definer_insert', 'portal_definer_update'))))
     or has_any_column_privilege('portal_definer', 'public.accounts', 'INSERT')
     or has_any_column_privilege('portal_definer', 'public.account_members', 'INSERT')
     or has_column_privilege('portal_definer', 'public.profiles', 'full_name', 'SELECT')
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
          where oid = 'private.is_account_member(uuid)'::regprocedure)) <> 'portal_guard'
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M5: verificação final falhou';
  end if;
end
$verify$;

commit;
