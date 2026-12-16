-- =============================================================================
-- KILVORA GROUP — MY KILVORA — M5 / KG-G1: fundação comum e Client Portal
-- (documentacao/engenharia/kg-g1-fundacao.md)
--
-- Decisões aplicadas (KG-B00 → G1):
--   D-1  domínio de suporte independente (G2); os pedidos comerciais não mudam.
--   D-2  várias organizações por utilizador, convites, revogação; a organização activa é
--        validada no servidor (DAL) e em cada RPC.
--   D-3  papéis granulares em catálogo de TEXTO (sem novos enums), equipas e âmbito parceiro.
--   D-4  documentos privados só como registo; nenhum ficheiro nem upload externo (Storage off).
--   D-5  rotas existentes preservadas; «MY KILVORA» é designação de interface.
--
-- Princípios (iguais à M2–M4):
--   * Tabelas novas só no esquema `private`, sem qualquer privilégio para os papéis da API, e
--     nenhuma política nova para esses papéis (continuam 12; api_tickets_select é alterada no
--     corpo). Nenhuma tabela nova na PostgREST/GraphQL. As colunas novas de account_members
--     ficam legíveis pela API como as restantes (SELECT de tabela da M3), só nas linhas do
--     próprio (admin: todas). A superfície de RPC cresce (32 funções `public`, EXECUTE só para
--     `authenticated`); no GraphQL, as 17 voláteis de retorno escalar aparecem como Mutation
--     (como as da M2), com as mesmas guardas da /rest/v1/rpc. Delta verificado localmente:
--     e2e-portal-g1/graphql/m5-graphql-delta.sql (G1.R).
--   * Leituras e escritas só por RPCs SECURITY DEFINER (dono portal_definer, search_path '').
--   * Políticas RLS para portal_definer como defesa em profundidade, além das guardas das RPCs.
--   * Auditoria imutável em private.audit_log (sem dados pessoais).
--   * Alterações a objectos existentes (todas aditivas no efeito):
--       - public.account_members: +revoked_at, +revoked_by, +invited_by, +can_view_all_tickets;
--       - private.is_account_member / is_account_owner: ignoram membros revogados;
--       - private.can_view_ticket e a política api_tickets_select (mesmo nome, mesma contagem):
--         o MEMBRO vê só os pedidos que criou, salvo autorização expressa do titular
--         (can_view_all_tickets); o titular vê todos os da organização (G1.R).
--       - private.audit_log: lista de entity_type alargada.
--
-- Sem alteração de dados existentes. Reversão: local
-- supabase/rollback/20261215120000_kg_g1_foundation.down.sql; alojada (preparada, não
-- executada) supabase/rollback/20261215120000_kg_g1_foundation.hosted.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M5: executar como postgres (actual: %)', current_user;
  end if;
  if to_regprocedure('public.admin_remove_misclassified_registration(uuid,bigint)') is null then
    raise exception 'M5: a M4 não está aplicada';
  end if;
  if to_regclass('private.account_invitations') is not null
     or to_regprocedure('public.create_organization(text,text,text)') is not null
     or exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'account_members'
                  and column_name = 'revoked_at') then
    raise exception 'M5: objectos da M5 já existem';
  end if;
end
$guard$;

-- -----------------------------------------------------------------------------
-- 1. Associações: revogação e origem do convite (D-2)
-- -----------------------------------------------------------------------------
alter table public.account_members
  add column revoked_at timestamptz,
  add column revoked_by uuid references public.profiles (id) on delete restrict,
  add column invited_by uuid references public.profiles (id) on delete restrict,
  add column can_view_all_tickets boolean not null default false;
alter table public.account_members
  add constraint account_members_revocation_consistent
    check ((revoked_at is null) = (revoked_by is null)),
  add constraint account_members_titular_not_revoked
    check (member_role <> 'titular' or revoked_at is null);
comment on column public.account_members.revoked_at is
  'M5: associação revogada (pelo titular) ou abandonada (pelo próprio). Nunca se apaga.';
comment on column public.account_members.can_view_all_tickets is
  'M5: autorização expressa do titular para o membro ver todos os pedidos da organização. '
  'Sem ela, o membro vê só os pedidos que criou. Repõe-se a false na revogação e na reentrada.';

-- Auditoria: novos tipos de entidade (lista fechada alargada).
alter table private.audit_log drop constraint audit_log_entity_type_valid;
alter table private.audit_log add constraint audit_log_entity_type_valid check (
  entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                  'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                  'capacity_request', 'document'));

-- -----------------------------------------------------------------------------
-- 2. Tabelas privadas (RLS activa, sem FORCE, como na M1; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 2.1 Convites para organizações (só papel «membro»: o titular é único por conta)
create table private.account_invitations (
  id                uuid primary key default gen_random_uuid(),
  account_id        uuid not null references public.accounts (id) on delete restrict,
  email_normalized  text not null,
  member_role       public.member_role not null default 'membro',
  invited_by        uuid not null references public.profiles (id) on delete restrict,
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null,
  accepted_at       timestamptz,
  accepted_by       uuid references public.profiles (id) on delete restrict,
  declined_at       timestamptz,
  revoked_at        timestamptz,
  revoked_by        uuid references public.profiles (id) on delete restrict,
  constraint account_invitations_email_format
    check (email_normalized ~ '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[^@[:space:]]+$'
           and char_length(email_normalized) <= 254
           and email_normalized = lower(email_normalized)),
  constraint account_invitations_role_membro check (member_role = 'membro'),
  constraint account_invitations_expiry check (expires_at > created_at),
  constraint account_invitations_single_outcome check (
    (accepted_at is not null)::int + (declined_at is not null)::int + (revoked_at is not null)::int <= 1),
  constraint account_invitations_accepted_consistent check ((accepted_at is null) = (accepted_by is null)),
  constraint account_invitations_revoked_consistent check ((revoked_at is null) = (revoked_by is null))
);
create unique index account_invitations_one_pending_idx
  on private.account_invitations (account_id, email_normalized)
  where accepted_at is null and declined_at is null and revoked_at is null;
create index account_invitations_email_idx on private.account_invitations (email_normalized);
comment on table private.account_invitations is
  'M5: convites para organizações. Entregues no MY KILVORA ao e-mail verificado (sem envio de e-mail).';

-- 2.2 Catálogo de papéis granulares (texto, extensível sem migrar enums — D-3)
create table private.role_catalog (
  code        text primary key,
  scope       text not null,
  label       text not null,
  description text not null,
  active      boolean not null default true,
  sort_order  integer not null default 100,
  constraint role_catalog_code_format check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  constraint role_catalog_scope_valid check (scope in ('interno', 'parceiro')),
  constraint role_catalog_label_len check (char_length(label) between 2 and 80),
  constraint role_catalog_description_len check (char_length(description) between 2 and 300)
);
comment on table private.role_catalog is 'M5: papéis granulares (SD-N1…N4, gestão, comercial, parceiro).';

-- 2.3 Equipas internas
create table private.teams (
  id          uuid primary key default gen_random_uuid(),
  code        text not null,
  name        text not null,
  product     text not null,
  active      boolean not null default true,
  created_by  uuid not null references public.profiles (id) on delete restrict,
  created_at  timestamptz not null default now(),
  constraint teams_code_key unique (code),
  constraint teams_code_format check (code ~ '^[a-z][a-z0-9-]{1,39}$'),
  constraint teams_name_len check (char_length(name) between 2 and 80),
  constraint teams_product_valid check (product in ('hcm', 'core', 'pos', 'websites', 'geral'))
);

create table private.team_members (
  team_id     uuid not null references private.teams (id) on delete restrict,
  user_id     uuid not null references public.profiles (id) on delete restrict,
  added_by    uuid not null references public.profiles (id) on delete restrict,
  added_at    timestamptz not null default now(),
  removed_at  timestamptz,
  removed_by  uuid references public.profiles (id) on delete restrict,
  primary key (team_id, user_id),
  constraint team_members_removed_consistent check ((removed_at is null) = (removed_by is null))
);
create index team_members_user_idx on private.team_members (user_id);

-- 2.4 Atribuições de papéis granulares (auditadas; revogação sem apagar)
create table private.role_assignments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete restrict,
  role_code      text not null references private.role_catalog (code) on delete restrict,
  team_id        uuid references private.teams (id) on delete restrict,
  reason         text not null,
  granted_by     uuid not null references public.profiles (id) on delete restrict,
  granted_at     timestamptz not null default now(),
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles (id) on delete restrict,
  revoke_reason  text,
  constraint role_assignments_reason_len check (char_length(reason) between 3 and 300),
  constraint role_assignments_revoke_reason_len
    check (revoke_reason is null or char_length(revoke_reason) between 3 and 300),
  constraint role_assignments_revoked_consistent check ((revoked_at is null) = (revoked_by is null)),
  constraint role_assignments_no_self_grant check (user_id <> granted_by)
);
create unique index role_assignments_one_active_idx
  on private.role_assignments (user_id, role_code, coalesce(team_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where revoked_at is null;

-- 2.5 Catálogo de serviços e subscrições (SÓ dados sintéticos na G1)
create table private.service_catalog (
  code        text primary key,
  product     text not null,
  name        text not null,
  description text not null,
  unit        text not null,
  active      boolean not null default true,
  synthetic   boolean not null default true,
  sort_order  integer not null default 100,
  constraint service_catalog_code_format check (code ~ '^[a-z][a-z0-9_]{2,39}$'),
  constraint service_catalog_product_valid check (product in ('hcm', 'core', 'pos', 'websites', 'servicos')),
  constraint service_catalog_name_len check (char_length(name) between 3 and 120),
  constraint service_catalog_description_len check (char_length(description) between 3 and 500),
  constraint service_catalog_unit_valid check (unit in ('licenca', 'utilizador', 'projecto', 'hora')),
  constraint service_catalog_synthetic_only check (synthetic)
);

create table private.account_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid not null references public.accounts (id) on delete restrict,
  service_code    text not null references private.service_catalog (code) on delete restrict,
  plan            text not null,
  licenses_total  integer not null,
  licenses_used   integer not null default 0,
  status          text not null default 'activa',
  starts_on       date not null default current_date,
  ends_on         date,
  synthetic       boolean not null default true,
  created_by      uuid not null references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint account_subscriptions_plan_len check (char_length(plan) between 1 and 80),
  constraint account_subscriptions_total_range check (licenses_total between 0 and 100000),
  constraint account_subscriptions_used_range check (licenses_used between 0 and licenses_total),
  constraint account_subscriptions_status_valid check (status in ('activa', 'suspensa', 'terminada')),
  constraint account_subscriptions_dates check (ends_on is null or ends_on >= starts_on),
  constraint account_subscriptions_synthetic_only check (synthetic)
);
create unique index account_subscriptions_one_open_idx
  on private.account_subscriptions (account_id, service_code) where status <> 'terminada';

create table private.capacity_requests (
  id               uuid primary key default gen_random_uuid(),
  subscription_id  uuid not null references private.account_subscriptions (id) on delete restrict,
  account_id       uuid not null references public.accounts (id) on delete restrict,
  ticket_id        uuid not null references public.tickets (id) on delete restrict,
  requested_by     uuid not null references public.profiles (id) on delete restrict,
  current_total    integer not null,
  requested_total  integer not null,
  justification    text not null,
  status           text not null default 'pendente',
  decided_by       uuid references public.profiles (id) on delete restrict,
  decided_at       timestamptz,
  decision_note    text,
  created_at       timestamptz not null default now(),
  constraint capacity_requests_increase check (requested_total > current_total and requested_total <= 100000),
  constraint capacity_requests_justification_len check (char_length(justification) between 10 and 1000),
  constraint capacity_requests_status_valid check (status in ('pendente', 'aprovado', 'recusado')),
  constraint capacity_requests_decision_consistent
    check ((status = 'pendente') = (decided_at is null) and (decided_at is null) = (decided_by is null)),
  constraint capacity_requests_note_len check (decision_note is null or char_length(decision_note) <= 1000)
);
create unique index capacity_requests_one_pending_idx
  on private.capacity_requests (subscription_id) where status = 'pendente';

-- 2.6 Documentos da organização: só registo (sem ficheiros na G1 — D-4)
create table private.account_documents (
  id                  uuid primary key default gen_random_uuid(),
  account_id          uuid not null references public.accounts (id) on delete restrict,
  title               text not null,
  category            text not null,
  visibility          text not null default 'organizacao',
  status              text not null default 'registado',
  storage_object_key  text,
  published_by        uuid not null references public.profiles (id) on delete restrict,
  created_at          timestamptz not null default now(),
  withdrawn_at        timestamptz,
  withdrawn_by        uuid references public.profiles (id) on delete restrict,
  constraint account_documents_title_len check (char_length(title) between 3 and 160),
  constraint account_documents_category_valid
    check (category in ('contrato', 'proposta', 'factura', 'relatorio', 'manual', 'outro')),
  constraint account_documents_visibility_valid check (visibility in ('organizacao', 'titular')),
  constraint account_documents_status_valid check (status in ('registado', 'retirado')),
  constraint account_documents_withdrawn_consistent
    check ((status = 'retirado') = (withdrawn_at is not null) and (withdrawn_at is null) = (withdrawn_by is null)),
  -- D-4: nenhum ficheiro até haver validação segura de anexos (quarentena/análise).
  constraint account_documents_no_storage_g1 check (storage_object_key is null)
);
create index account_documents_account_idx on private.account_documents (account_id);

-- 2.7 Leitura de notificações (a caixa é derivada dos eventos; sem duplicação)
create table private.notification_reads (
  user_id       uuid not null references public.profiles (id) on delete restrict,
  ticket_id     uuid references public.tickets (id) on delete restrict,
  last_read_at  timestamptz not null default now()
);
create unique index notification_reads_scope_idx
  on private.notification_reads (user_id, coalesce(ticket_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- RLS e privilégios: nada para PUBLIC e para os papéis da API.
do $rls$
declare
  t text;
begin
  foreach t in array array['account_invitations', 'role_catalog', 'teams', 'team_members',
                           'role_assignments', 'service_catalog', 'account_subscriptions',
                           'capacity_requests', 'account_documents', 'notification_reads'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$rls$;

-- -----------------------------------------------------------------------------
-- 3. Dados de referência (catálogos; serviços explicitamente SINTÉTICOS)
-- -----------------------------------------------------------------------------
insert into private.role_catalog (code, scope, label, description, sort_order) values
  ('sd_n1', 'interno', 'Suporte N1', 'Triagem, respostas e encaminhamento.', 10),
  ('sd_n2', 'interno', 'Suporte N2', 'Diagnóstico funcional, solução e notas.', 20),
  ('sd_n3', 'interno', 'Suporte N3', 'Escalonamento de engenharia e evidências (sem acesso técnico automático).', 30),
  ('sd_n4', 'interno', 'Suporte N4', 'Escalonamento de infra-estrutura e incidentes (sem credenciais permanentes).', 40),
  ('sd_manager', 'interno', 'Gestor de suporte', 'Filas, escalonamento e relatórios autorizados.', 50),
  ('sd_admin', 'interno', 'Administrador do suporte', 'Catálogo, equipas e políticas do suporte.', 60),
  ('commercial_admin', 'interno', 'Administrador comercial', 'Contratos, aprovações comerciais e preços.', 70),
  ('security_owner', 'interno', 'Responsável de segurança', 'Governação e revisão de acessos.', 80),
  ('partner', 'parceiro', 'Parceiro', 'Acesso comercial limitado à carteira própria (activação na G3).', 90);

insert into private.service_catalog (code, product, name, description, unit, sort_order) values
  ('hcm_starter', 'hcm', 'Kilvora HCM — Starter (exemplo)', 'Plano fictício de demonstração do Kilvora HCM.', 'licenca', 10),
  ('hcm_business', 'hcm', 'Kilvora HCM — Business (exemplo)', 'Plano fictício de demonstração do Kilvora HCM.', 'licenca', 20),
  ('core_essencial', 'core', 'Kilvora Core — Essencial (exemplo)', 'Plano fictício de demonstração do Kilvora Core.', 'utilizador', 30),
  ('pos_loja', 'pos', 'Kilvora POS — Loja (exemplo)', 'Plano fictício de demonstração do Kilvora POS.', 'licenca', 40),
  ('websites_manutencao', 'websites', 'Websites — Manutenção (exemplo)', 'Serviço fictício de manutenção de website.', 'projecto', 50);

-- -----------------------------------------------------------------------------
-- 4. Auxiliares
-- -----------------------------------------------------------------------------

-- 4.1 E-mail verificado da sessão (claim `email` do JWT assinado). SECURITY INVOKER.
create function private.jwt_email()
  returns text
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_claims jsonb := private.jwt_claims();
  v_email  text;
begin
  if v_claims is null or pg_catalog.jsonb_typeof(v_claims -> 'email') is distinct from 'string' then
    return null;
  end if;
  v_email := pg_catalog.lower(pg_catalog.btrim(v_claims ->> 'email'));
  if v_email = '' or pg_catalog.strpos(v_email, '@') = 0 then
    return null;
  end if;
  return v_email;
end
$fn$;
revoke all on function private.jwt_email() from public, anon, authenticated, service_role;
grant execute on function private.jwt_email() to authenticated, portal_guard, portal_definer;

-- 4.2 portal_guard: leitura das colunas de autorização novas
grant select (revoked_at, can_view_all_tickets) on public.account_members to portal_guard;
grant select (requester_id) on public.tickets to portal_guard;
grant select (user_id, role_code, team_id, revoked_at) on private.role_assignments to portal_guard;
grant select (code, scope, active) on private.role_catalog to portal_guard;
create policy portal_guard_read on private.role_assignments
  as permissive for select to portal_guard using (true);
create policy portal_guard_read on private.role_catalog
  as permissive for select to portal_guard using (true);

-- 4.3 Auxiliares existentes passam a ignorar associações revogadas (dono: portal_guard).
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
      and m.revoked_at is null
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
      and m.revoked_at is null
      and p.kind = 'cliente'
      and p.status = 'activo');
$fn$;

-- 4.3.1 Visibilidade de pedidos do cliente (G1.R): associação activa E (titular, ou autorização
--       expressa do titular, ou pedido criado pelo próprio). Substitui is_account_member na
--       leitura de pedidos (can_view_ticket, api_tickets_select, notificações).
create function private.can_view_account_ticket(p_account_id uuid, p_requester_id uuid)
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
      and m.revoked_at is null
      and p.kind = 'cliente'
      and p.status = 'activo'
      and (m.member_role = 'titular' or m.can_view_all_tickets or p_requester_id = m.user_id));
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
      and (private.can_view_account_ticket(t.account_id, t.requester_id)
           or (t.assigned_operator_id = private.jwt_sub() and private.is_staff())
           or private.is_admin()));
$fn$;

revoke all on function private.can_view_account_ticket(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.can_view_account_ticket(uuid, uuid) to authenticated, portal_definer;

-- 4.4 Papel granular activo de quem chama (só staff aal2; âmbito interno — D-3).
create function private.has_role(p_code text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.is_staff()
     and exists (
       select 1
       from private.role_assignments a
       join private.role_catalog c on c.code = a.role_code
       where a.user_id = private.jwt_sub()
         and a.role_code = p_code
         and a.revoked_at is null
         and c.active
         and c.scope = 'interno');
$fn$;

-- Ainda como dono (o postgres alojado não é superutilizador).
revoke all on function private.has_role(text) from public, anon, authenticated, service_role;
grant execute on function private.has_role(text) to authenticated, portal_definer;

reset role;
revoke create on schema private from portal_guard;

-- 4.5 Política da API para pedidos (mesmo nome; a contagem de 12 não muda).
alter policy api_tickets_select on public.tickets
  using (
    private.can_view_account_ticket(account_id, requester_id)
    or (assigned_operator_id = (select private.jwt_sub()) and (select private.is_staff()))
    or (select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 5. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------

-- 5.1 Tabelas existentes
grant select (full_name) on public.profiles to portal_definer;
grant select (name, country, sector, created_at) on public.accounts to portal_definer;
grant insert (id, name, country, sector, created_by) on public.accounts to portal_definer;
grant select (revoked_at, revoked_by, invited_by, created_at, can_view_all_tickets)
  on public.account_members to portal_definer;
grant insert (account_id, user_id, member_role, invited_by) on public.account_members to portal_definer;
grant update (revoked_at, revoked_by, invited_by, can_view_all_tickets) on public.account_members to portal_definer;

-- Titular vê os nomes dos membros das suas organizações (só por RPC).
create policy portal_definer_select_org_member on public.profiles
  as permissive for select to portal_definer
  using (exists (select 1 from public.account_members m
                 where m.user_id = profiles.id and private.is_account_owner(m.account_id)));

-- Organização acabada de criar pelo próprio (ainda sem membros) ou com convite pendente.
create policy portal_definer_select_new_or_invited on public.accounts
  as permissive for select to portal_definer
  using (
    (created_by = private.jwt_sub()
     and not exists (select 1 from public.account_members m where m.account_id = accounts.id))
    or exists (select 1 from private.account_invitations i
               where i.account_id = accounts.id
                 and i.email_normalized = private.jwt_email()
                 and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
                 and i.expires_at > pg_catalog.now()));

create policy portal_definer_insert on public.accounts
  as permissive for insert to portal_definer
  with check (created_by = private.jwt_sub() and status = 'activa');

create policy portal_definer_select_owner on public.account_members
  as permissive for select to portal_definer
  using (private.is_account_owner(account_id));

-- Entrada só do próprio: titular de uma organização nova, ou membro com convite pendente.
create policy portal_definer_insert on public.account_members
  as permissive for insert to portal_definer
  with check (
    user_id = private.jwt_sub()
    and revoked_at is null
    and ((member_role = 'titular'
          and exists (select 1 from public.accounts a
                      where a.id = account_members.account_id and a.created_by = private.jwt_sub())
          and not exists (select 1 from public.account_members m2
                          where m2.account_id = account_members.account_id))
         or (member_role = 'membro'
             and exists (select 1 from private.account_invitations i
                         where i.account_id = account_members.account_id
                           and i.email_normalized = private.jwt_email()
                           and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
                           and i.expires_at > pg_catalog.now()))));

-- Revogação ou autorização de pedidos pelo titular (outro membro); saída ou reactivação
-- (com convite e sem autorização herdada) pelo próprio.
create policy portal_definer_update on public.account_members
  as permissive for update to portal_definer
  using (private.is_account_owner(account_id) or user_id = private.jwt_sub())
  with check (
    member_role = 'membro'
    and ((private.is_account_owner(account_id) and user_id <> private.jwt_sub())
         or (user_id = private.jwt_sub() and revoked_by = private.jwt_sub() and not can_view_all_tickets)
         or (user_id = private.jwt_sub() and revoked_at is null and not can_view_all_tickets
             and exists (select 1 from private.account_invitations i
                         where i.account_id = account_members.account_id
                           and i.email_normalized = private.jwt_email()
                           and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
                           and i.expires_at > pg_catalog.now()))));

-- 5.2 Convites
grant select on private.account_invitations to portal_definer;
grant insert (account_id, email_normalized, member_role, invited_by, expires_at)
  on private.account_invitations to portal_definer;
grant update (accepted_at, accepted_by, declined_at, revoked_at, revoked_by)
  on private.account_invitations to portal_definer;
create policy portal_definer_select on private.account_invitations
  as permissive for select to portal_definer
  using (private.is_account_owner(account_id) or email_normalized = private.jwt_email());
create policy portal_definer_insert on private.account_invitations
  as permissive for insert to portal_definer
  with check (private.is_account_owner(account_id) and invited_by = private.jwt_sub());
create policy portal_definer_update on private.account_invitations
  as permissive for update to portal_definer
  using (private.is_account_owner(account_id) or email_normalized = private.jwt_email())
  with check (private.is_account_owner(account_id) or email_normalized = private.jwt_email());

-- 5.3 Papéis e equipas (administração: admin aal2)
grant select on private.role_catalog to portal_definer;
create policy portal_definer_select on private.role_catalog
  as permissive for select to portal_definer using (true);

grant select on private.teams to portal_definer;
grant insert (code, name, product, created_by) on private.teams to portal_definer;
grant update (active) on private.teams to portal_definer;
create policy portal_definer_select on private.teams
  as permissive for select to portal_definer using (private.is_staff());
create policy portal_definer_insert on private.teams
  as permissive for insert to portal_definer
  with check (private.is_admin() and created_by = private.jwt_sub());
create policy portal_definer_update on private.teams
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin());

grant select on private.team_members to portal_definer;
grant insert (team_id, user_id, added_by) on private.team_members to portal_definer;
grant update (added_by, added_at, removed_at, removed_by) on private.team_members to portal_definer;
create policy portal_definer_select on private.team_members
  as permissive for select to portal_definer using (private.is_staff());
create policy portal_definer_insert on private.team_members
  as permissive for insert to portal_definer
  with check (private.is_admin() and added_by = private.jwt_sub());
create policy portal_definer_update on private.team_members
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin());

grant select on private.role_assignments to portal_definer;
grant insert (user_id, role_code, team_id, reason, granted_by) on private.role_assignments to portal_definer;
grant update (revoked_at, revoked_by, revoke_reason) on private.role_assignments to portal_definer;
create policy portal_definer_select on private.role_assignments
  as permissive for select to portal_definer
  using (user_id = private.jwt_sub() or private.is_admin());
create policy portal_definer_insert on private.role_assignments
  as permissive for insert to portal_definer
  with check (private.is_admin() and granted_by = private.jwt_sub() and user_id <> private.jwt_sub());
create policy portal_definer_update on private.role_assignments
  as permissive for update to portal_definer
  using (private.is_admin() and user_id <> private.jwt_sub())
  with check (private.is_admin() and user_id <> private.jwt_sub() and revoked_by = private.jwt_sub());

-- 5.4 Catálogo, subscrições e pedidos de ampliação
grant select on private.service_catalog to portal_definer;
create policy portal_definer_select on private.service_catalog
  as permissive for select to portal_definer using (true);

grant select on private.account_subscriptions to portal_definer;
grant insert (account_id, service_code, plan, licenses_total, licenses_used, status, created_by)
  on private.account_subscriptions to portal_definer;
grant update (plan, licenses_total, licenses_used, status, ends_on, updated_at)
  on private.account_subscriptions to portal_definer;
create policy portal_definer_select on private.account_subscriptions
  as permissive for select to portal_definer
  using (private.is_account_member(account_id) or private.is_admin());
create policy portal_definer_insert on private.account_subscriptions
  as permissive for insert to portal_definer
  with check (private.is_admin() and created_by = private.jwt_sub() and synthetic);
create policy portal_definer_update on private.account_subscriptions
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin() and synthetic);

grant select on private.capacity_requests to portal_definer;
grant insert (subscription_id, account_id, ticket_id, requested_by, current_total, requested_total, justification)
  on private.capacity_requests to portal_definer;
grant update (status, decided_by, decided_at, decision_note) on private.capacity_requests to portal_definer;
create policy portal_definer_select on private.capacity_requests
  as permissive for select to portal_definer
  using (private.is_account_owner(account_id) or private.is_admin());
create policy portal_definer_insert on private.capacity_requests
  as permissive for insert to portal_definer
  with check (private.is_account_owner(account_id) and requested_by = private.jwt_sub());
create policy portal_definer_update on private.capacity_requests
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin() and decided_by = private.jwt_sub());

-- 5.5 Documentos (registo)
grant select on private.account_documents to portal_definer;
grant insert (account_id, title, category, visibility, published_by) on private.account_documents to portal_definer;
grant update (status, withdrawn_at, withdrawn_by) on private.account_documents to portal_definer;
create policy portal_definer_select on private.account_documents
  as permissive for select to portal_definer
  using ((private.is_account_member(account_id)
          and status = 'registado'
          and (visibility = 'organizacao' or private.is_account_owner(account_id)))
         or private.is_admin());
create policy portal_definer_insert on private.account_documents
  as permissive for insert to portal_definer
  with check (private.is_admin() and published_by = private.jwt_sub());
create policy portal_definer_update on private.account_documents
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin() and withdrawn_by = private.jwt_sub());

-- 5.6 Leituras de notificações (só as do próprio)
grant select, insert (user_id, ticket_id, last_read_at), update (last_read_at)
  on private.notification_reads to portal_definer;
create policy portal_definer_all on private.notification_reads
  as permissive for all to portal_definer
  using (user_id = private.jwt_sub()) with check (user_id = private.jwt_sub());

-- -----------------------------------------------------------------------------
-- 6. RPCs — organizações, membros e convites (dono final: portal_definer)
--    Erros: PT404 not_found_or_forbidden · PT409 conflito · PT422 regra ·
--           PT429 limite · 42501 autenticação/auto-acção · 22023 validação
-- -----------------------------------------------------------------------------

-- Cliente activo que chama (sem isso: recusa neutra).
create function private.require_client()
  returns uuid
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if not exists (select 1 from public.profiles p
                 where p.id = v_uid and p.kind = 'cliente' and p.status = 'activo') then
    raise exception using errcode = '42501', message = 'not_a_client';
  end if;
  return v_uid;
end
$fn$;
revoke all on function private.require_client() from public, anon, authenticated, service_role;

create function public.create_organization(p_name text, p_country text default null, p_sector text default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_name    text := pg_catalog.btrim(coalesce(p_name, ''));
  v_country text := nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_country, ''))), '');
  v_sector  text := nullif(pg_catalog.btrim(coalesce(p_sector, '')), '');
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  if pg_catalog.char_length(v_name) not between 2 and 160 then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception using errcode = '22023', message = 'invalid_country';
  end if;
  if v_sector is not null and pg_catalog.char_length(v_sector) > 80 then
    raise exception using errcode = '22023', message = 'invalid_sector';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.org_create:' || v_uid::text));
  if (select count(*) from public.accounts a
      where a.created_by = v_uid and a.created_at > pg_catalog.now() - interval '24 hours') >= 5
     or (select count(*) from public.account_members m
         where m.user_id = v_uid and m.revoked_at is null) >= 20 then
    raise exception using errcode = 'PT429', message = 'too_many_organizations';
  end if;

  insert into public.accounts (id, name, country, sector, created_by)
  values (v_id, v_name, v_country, v_sector, v_uid);
  insert into public.account_members (account_id, user_id, member_role)
  values (v_id, v_uid, 'titular');
  perform private.write_audit('organization_created', 'account', v_id::text, null,
                              pg_catalog.jsonb_build_object('country', v_country));
  return v_id;
end
$fn$;

-- Organizações activas do utilizador (fonte única do selector e da validação da organização
-- activa no servidor). A política API de account_members (M3) continua a devolver ao próprio
-- as linhas revogadas; a aplicação usa SEMPRE esta RPC, que as exclui.
create function public.my_organizations()
  returns table (account_id uuid, name text, member_role public.member_role, country text,
                 sector text, joined_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_client();
begin
  return query
    select m.account_id, a.name, m.member_role, a.country, a.sector, m.created_at
    from public.account_members m
    join public.accounts a on a.id = m.account_id
    where m.user_id = v_uid and m.revoked_at is null and a.status = 'activa'
    order by (m.member_role = 'titular') desc, m.created_at, m.account_id
    limit 50;
end
$fn$;

create function public.account_members_overview(p_account_id uuid)
  returns table (user_id uuid, full_name text, member_role public.member_role,
                 joined_at timestamptz, is_self boolean, can_view_all_tickets boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_client();
begin
  if p_account_id is null or not private.is_account_owner(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select m.user_id, p.full_name, m.member_role, m.created_at, m.user_id = v_uid,
           m.member_role = 'titular' or m.can_view_all_tickets
    from public.account_members m
    join public.profiles p on p.id = m.user_id
    where m.account_id = p_account_id and m.revoked_at is null
    order by (m.member_role = 'titular') desc, m.created_at, m.user_id;
end
$fn$;

create function public.account_invitations_overview(p_account_id uuid)
  returns table (id uuid, email text, state text, created_at timestamptz, expires_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_client();
begin
  if p_account_id is null or not private.is_account_owner(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select i.id, i.email_normalized,
           case when i.accepted_at is not null then 'aceite'
                when i.declined_at is not null then 'recusado'
                when i.revoked_at is not null then 'revogado'
                when i.expires_at <= pg_catalog.now() then 'expirado'
                else 'pendente' end,
           i.created_at, i.expires_at
    from private.account_invitations i
    where i.account_id = p_account_id
    order by i.created_at desc, i.id
    limit 50;
end
$fn$;

create function public.invite_account_member(p_account_id uuid, p_email text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.require_client();
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  if p_account_id is null or not private.is_account_owner(p_account_id)
     or not exists (select 1 from public.accounts a where a.id = p_account_id and a.status = 'activa') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if pg_catalog.char_length(v_email) > 254
     or v_email !~ '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception using errcode = '22023', message = 'invalid_email';
  end if;
  if v_email = private.jwt_email() then
    raise exception using errcode = '42501', message = 'self_action_forbidden';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.org_invite:' || p_account_id::text));
  if exists (select 1 from private.account_invitations i
             where i.account_id = p_account_id and i.email_normalized = v_email
               and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
               and i.expires_at > pg_catalog.now()) then
    raise exception using errcode = 'PT409', message = 'invitation_pending';
  end if;
  if (select count(*) from private.account_invitations i
      where i.account_id = p_account_id and i.created_at > pg_catalog.now() - interval '24 hours') >= 30
     or (select count(*) from private.account_invitations i
         where i.account_id = p_account_id
           and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
           and i.expires_at > pg_catalog.now()) >= 20 then
    raise exception using errcode = 'PT429', message = 'too_many_invitations';
  end if;

  -- Um convite expirado e nunca resolvido deixa de bloquear o índice: é fechado como revogado.
  update private.account_invitations
     set revoked_at = pg_catalog.now(), revoked_by = v_uid
   where account_id = p_account_id and email_normalized = v_email
     and accepted_at is null and declined_at is null and revoked_at is null
     and expires_at <= pg_catalog.now();

  insert into private.account_invitations (account_id, email_normalized, member_role, invited_by, expires_at)
  values (p_account_id, v_email, 'membro', v_uid, pg_catalog.now() + interval '7 days')
  returning id into v_id;
  perform private.write_audit('member_invited', 'account_invitation', v_id::text, null,
                              pg_catalog.jsonb_build_object('account_id', p_account_id,
                                                            'email_domain', pg_catalog.split_part(v_email, '@', 2)));
  return v_id;
end
$fn$;

create function public.revoke_account_invitation(p_invitation_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  v_inv record;
begin
  select i.id, i.account_id, i.accepted_at, i.declined_at, i.revoked_at into v_inv
  from private.account_invitations i where i.id = p_invitation_id
  for update;
  if not found or not private.is_account_owner(v_inv.account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_inv.accepted_at is not null or v_inv.declined_at is not null or v_inv.revoked_at is not null then
    raise exception using errcode = 'PT409', message = 'invitation_closed';
  end if;
  update private.account_invitations set revoked_at = pg_catalog.now(), revoked_by = v_uid
   where id = p_invitation_id;
  perform private.write_audit('invitation_revoked', 'account_invitation', p_invitation_id::text, null,
                              pg_catalog.jsonb_build_object('account_id', v_inv.account_id));
end
$fn$;

create function public.my_account_invitations()
  returns table (id uuid, account_name text, created_at timestamptz, expires_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.require_client();
  v_email text := private.jwt_email();
begin
  if v_email is null then
    return;
  end if;
  return query
    select i.id, a.name, i.created_at, i.expires_at
    from private.account_invitations i
    join public.accounts a on a.id = i.account_id
    where i.email_normalized = v_email
      and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
      and i.expires_at > pg_catalog.now()
      and a.status = 'activa'
      and not exists (select 1 from public.account_members m
                      where m.account_id = i.account_id and m.user_id = v_uid and m.revoked_at is null)
    order by i.created_at desc, i.id
    limit 50;
end
$fn$;

create function public.accept_account_invitation(p_invitation_id uuid)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_email  text := private.jwt_email();
  v_inv    record;
  v_member record;
begin
  if v_email is null or p_invitation_id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select i.id, i.account_id, i.invited_by, i.expires_at, i.accepted_at, i.declined_at, i.revoked_at
    into v_inv
  from private.account_invitations i
  where i.id = p_invitation_id and i.email_normalized = v_email
  for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_inv.accepted_at is not null or v_inv.declined_at is not null or v_inv.revoked_at is not null then
    raise exception using errcode = 'PT409', message = 'invitation_closed';
  end if;
  if v_inv.expires_at <= pg_catalog.now() then
    raise exception using errcode = 'PT409', message = 'invitation_expired';
  end if;
  if not exists (select 1 from public.accounts a where a.id = v_inv.account_id and a.status = 'activa') then
    raise exception using errcode = 'PT422', message = 'account_inactive';
  end if;

  select m.member_role, m.revoked_at into v_member
  from public.account_members m
  where m.account_id = v_inv.account_id and m.user_id = v_uid
  for update;
  if found and v_member.revoked_at is null then
    raise exception using errcode = 'PT409', message = 'already_member';
  elsif found then
    update public.account_members
       set revoked_at = null, revoked_by = null, invited_by = v_inv.invited_by,
           can_view_all_tickets = false
     where account_id = v_inv.account_id and user_id = v_uid;
  else
    insert into public.account_members (account_id, user_id, member_role, invited_by)
    values (v_inv.account_id, v_uid, 'membro', v_inv.invited_by);
  end if;

  update private.account_invitations set accepted_at = pg_catalog.now(), accepted_by = v_uid
   where id = p_invitation_id;
  perform private.write_audit('invitation_accepted', 'account_member', v_inv.account_id::text, null,
                              pg_catalog.jsonb_build_object('user_id', v_uid, 'invitation_id', p_invitation_id));
  return v_inv.account_id;
end
$fn$;

create function public.decline_account_invitation(p_invitation_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.require_client();
  v_email text := private.jwt_email();
  v_inv   record;
begin
  select i.id, i.account_id, i.accepted_at, i.declined_at, i.revoked_at into v_inv
  from private.account_invitations i
  where i.id = p_invitation_id and i.email_normalized = v_email
  for update;
  if v_email is null or not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_inv.accepted_at is not null or v_inv.declined_at is not null or v_inv.revoked_at is not null then
    raise exception using errcode = 'PT409', message = 'invitation_closed';
  end if;
  update private.account_invitations set declined_at = pg_catalog.now() where id = p_invitation_id;
  perform private.write_audit('invitation_declined', 'account_invitation', p_invitation_id::text, null,
                              pg_catalog.jsonb_build_object('account_id', v_inv.account_id, 'user_id', v_uid));
end
$fn$;

-- Revogação pelo titular (outro membro) ou saída do próprio (membro). O titular não sai.
create function public.remove_account_member(p_account_id uuid, p_user_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_member record;
begin
  if p_account_id is null or p_user_id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_user_id <> v_uid and not private.is_account_owner(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_user_id = v_uid and not private.is_account_member(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select m.member_role, m.revoked_at into v_member
  from public.account_members m
  where m.account_id = p_account_id and m.user_id = p_user_id
  for update;
  if not found or v_member.revoked_at is not null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_member.member_role = 'titular' then
    raise exception using errcode = 'PT409', message = 'titular_cannot_leave';
  end if;

  update public.account_members
     set revoked_at = pg_catalog.now(), revoked_by = v_uid, can_view_all_tickets = false
   where account_id = p_account_id and user_id = p_user_id;
  perform private.write_audit(case when p_user_id = v_uid then 'member_left' else 'member_removed' end,
                              'account_member', p_account_id::text, null,
                              pg_catalog.jsonb_build_object('user_id', p_user_id));
end
$fn$;

-- Autorização expressa (só o titular) para um membro activo ver todos os pedidos da
-- organização (G1.R). Sem ela, o membro vê só os pedidos que criou.
create function public.set_member_ticket_access(p_account_id uuid, p_user_id uuid, p_allowed boolean)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_member record;
begin
  if p_account_id is null or p_user_id is null or not private.is_account_owner(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_allowed is null then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  if p_user_id = v_uid then
    raise exception using errcode = '42501', message = 'self_action_forbidden';
  end if;
  select m.member_role, m.revoked_at, m.can_view_all_tickets into v_member
  from public.account_members m
  where m.account_id = p_account_id and m.user_id = p_user_id
  for update;
  if not found or v_member.revoked_at is not null or v_member.member_role <> 'membro' then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_member.can_view_all_tickets = p_allowed then
    return;
  end if;
  update public.account_members set can_view_all_tickets = p_allowed
   where account_id = p_account_id and user_id = p_user_id;
  perform private.write_audit('member_ticket_access_changed', 'account_member', p_account_id::text,
                              pg_catalog.jsonb_build_object('can_view_all_tickets', v_member.can_view_all_tickets),
                              pg_catalog.jsonb_build_object('user_id', p_user_id, 'can_view_all_tickets', p_allowed));
end
$fn$;

-- Pedido comercial numa organização EXPLÍCITA (o cliente com várias organizações escolhe;
-- a base valida a associação). Mesmas regras e limites de create_ticket (M2).
create function public.create_account_ticket(
  p_account_id uuid, p_type public.ticket_type, p_subject text, p_description text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_user();
  v_subject text := pg_catalog.btrim(coalesce(p_subject, ''));
  v_desc    text := pg_catalog.btrim(coalesce(p_description, ''));
  v_id      uuid := pg_catalog.gen_random_uuid();
  v_ref     text;
begin
  if p_account_id is null or not private.is_account_member(p_account_id)
     or not exists (select 1 from public.accounts a where a.id = p_account_id and a.status = 'activa') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_type is null then
    raise exception using errcode = '22023', message = 'invalid_type';
  end if;
  if pg_catalog.char_length(v_subject) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_subject';
  end if;
  if pg_catalog.char_length(v_desc) not between 10 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.ticket_create:' || v_uid::text));
  if (select count(*) from public.tickets t
      where t.requester_id = v_uid and t.created_at > pg_catalog.now() - interval '1 hour') >= 5 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  if (select count(*) from public.tickets t
      where t.requester_id = v_uid and t.status not in ('concluido', 'recusado', 'cancelado')) >= 10 then
    raise exception using errcode = 'PT429', message = 'too_many_open_tickets';
  end if;

  v_ref := private.next_ticket_reference();
  insert into public.tickets (id, reference, account_id, requester_id, type, subject, description)
  values (v_id, v_ref, p_account_id, v_uid, p_type, v_subject, v_desc);
  insert into public.ticket_events (ticket_id, actor_id, event_type, to_status, visibility)
  values (v_id, v_uid, 'created', 'recebido', 'cliente');
  perform private.write_audit('ticket_created', 'ticket', v_id::text, null,
                              pg_catalog.jsonb_build_object('reference', v_ref, 'type', p_type,
                                                            'account_id', p_account_id));
  return pg_catalog.jsonb_build_object('id', v_id, 'reference', v_ref);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 7. RPCs — catálogo, subscrições (sintéticas), ampliação e documentos
-- -----------------------------------------------------------------------------
create function public.service_catalog_list()
  returns table (code text, product text, name text, description text, unit text, synthetic boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.status = 'activo') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select c.code, c.product, c.name, c.description, c.unit, c.synthetic
    from private.service_catalog c
    where c.active
    order by c.sort_order, c.code;
end
$fn$;

create function public.account_subscriptions_list(p_account_id uuid)
  returns table (id uuid, service_code text, service_name text, product text, unit text, plan text,
                 licenses_total integer, licenses_used integer, status text, starts_on date,
                 ends_on date, synthetic boolean, pending_request boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if p_account_id is null or not (private.is_account_member(p_account_id) or private.is_admin()) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select s.id, s.service_code, c.name, c.product, c.unit, s.plan, s.licenses_total, s.licenses_used,
           s.status, s.starts_on, s.ends_on, s.synthetic,
           exists (select 1 from private.capacity_requests r
                   where r.subscription_id = s.id and r.status = 'pendente')
    from private.account_subscriptions s
    join private.service_catalog c on c.code = s.service_code
    where s.account_id = p_account_id and s.status <> 'terminada'
    order by c.sort_order, s.created_at;
end
$fn$;

create function public.request_capacity_increase(
  p_subscription_id uuid, p_requested_total integer, p_justification text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_just    text := pg_catalog.btrim(coalesce(p_justification, ''));
  v_sub     record;
  v_ticket  jsonb;
  v_id      uuid;
begin
  -- Sem FOR UPDATE: sob RLS aplicaria a política UPDATE (só admin) e esconderia a linha ao
  -- titular. Serialização por subscrição com bloqueio consultivo; o índice único parcial
  -- capacity_requests_one_pending_idx garante um único pedido pendente.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.capacity:' || coalesce(p_subscription_id::text, '')));
  select s.id, s.account_id, s.status, s.licenses_total, s.licenses_used, c.name, c.unit into v_sub
  from private.account_subscriptions s
  join private.service_catalog c on c.code = s.service_code
  where s.id = p_subscription_id;
  if not found or not private.is_account_owner(v_sub.account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_sub.status <> 'activa' then
    raise exception using errcode = 'PT422', message = 'subscription_inactive';
  end if;
  if p_requested_total is null or p_requested_total <= v_sub.licenses_total or p_requested_total > 100000 then
    raise exception using errcode = '22023', message = 'invalid_quantity';
  end if;
  if pg_catalog.char_length(v_just) not between 10 and 1000 then
    raise exception using errcode = '22023', message = 'invalid_justification';
  end if;
  if exists (select 1 from private.capacity_requests r
             where r.subscription_id = p_subscription_id and r.status = 'pendente') then
    raise exception using errcode = 'PT409', message = 'request_pending';
  end if;

  -- Reutiliza o pedido comercial (CP03): sem estrutura de pedidos duplicada.
  v_ticket := public.create_account_ticket(
    v_sub.account_id, 'pedido_generico',
    pg_catalog.left('Ampliação de capacidade: ' || v_sub.name, 160),
    pg_catalog.left('Pedido de ampliação de ' || v_sub.licenses_total || ' para ' || p_requested_total
                    || ' (' || v_sub.unit || '). Ocupação actual: ' || v_sub.licenses_used
                    || '. Justificação: ' || v_just, 5000));

  insert into private.capacity_requests (subscription_id, account_id, ticket_id, requested_by,
                                         current_total, requested_total, justification)
  values (p_subscription_id, v_sub.account_id, (v_ticket ->> 'id')::uuid, v_uid,
          v_sub.licenses_total, p_requested_total, v_just)
  returning id into v_id;
  perform private.write_audit('capacity_requested', 'capacity_request', v_id::text, null,
                              pg_catalog.jsonb_build_object('subscription_id', p_subscription_id,
                                                            'current_total', v_sub.licenses_total,
                                                            'requested_total', p_requested_total));
  return pg_catalog.jsonb_build_object('id', v_id, 'ticket_id', v_ticket ->> 'id',
                                       'reference', v_ticket ->> 'reference');
end
$fn$;

create function public.account_capacity_requests(p_account_id uuid)
  returns table (id uuid, subscription_id uuid, service_name text, current_total integer,
                 requested_total integer, status text, ticket_id uuid, reference text,
                 created_at timestamptz, decided_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  -- Só titular (ou admin): cada pedido de ampliação liga a um pedido comercial do titular.
  if p_account_id is null or not (private.is_account_owner(p_account_id) or private.is_admin()) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select r.id, r.subscription_id, c.name, r.current_total, r.requested_total, r.status, r.ticket_id,
           t.reference, r.created_at, r.decided_at
    from private.capacity_requests r
    join private.account_subscriptions s on s.id = r.subscription_id
    join private.service_catalog c on c.code = s.service_code
    join public.tickets t on t.id = r.ticket_id
    where r.account_id = p_account_id
    order by r.created_at desc, r.id
    limit 50;
end
$fn$;

create function public.account_documents_list(p_account_id uuid)
  returns table (id uuid, title text, category text, visibility text, created_at timestamptz,
                 file_available boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if p_account_id is null or not (private.is_account_member(p_account_id) or private.is_admin()) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select d.id, d.title, d.category, d.visibility, d.created_at, d.storage_object_key is not null
    from private.account_documents d
    where d.account_id = p_account_id
      and d.status = 'registado'
      and (d.visibility = 'organizacao' or private.is_account_owner(p_account_id) or private.is_admin())
    order by d.created_at desc, d.id
    limit 100;
end
$fn$;

-- -----------------------------------------------------------------------------
-- 8. RPCs — notificações (derivadas dos eventos visíveis ao cliente; sem duplicação)
-- -----------------------------------------------------------------------------
create function public.my_notifications(p_limit integer default 30)
  returns table (kind text, ticket_id uuid, reference text, subject text, occurred_at timestamptz,
                 unread boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid    uuid := private.require_client();
  v_limit  integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_global timestamptz;
begin
  select r.last_read_at into v_global
  from private.notification_reads r where r.user_id = v_uid and r.ticket_id is null;
  return query
    with visible as (
      select t.id, t.reference, t.subject from public.tickets t
      where private.can_view_account_ticket(t.account_id, t.requester_id)
    ),
    activity as (
      select 'mensagem'::text as kind, m.ticket_id, m.created_at as occurred_at
      from public.ticket_messages m join visible v on v.id = m.ticket_id
      where m.author_id is distinct from v_uid
      union all
      select case when e.event_type = 'reopened' then 'reaberto' else 'estado' end, e.ticket_id, e.created_at
      from public.ticket_events e join visible v on v.id = e.ticket_id
      -- Só mudanças de estado: message_added já vem das mensagens (sem duplicar).
      where e.visibility = 'cliente' and e.event_type in ('status_changed', 'reopened')
        and e.actor_id is distinct from v_uid
    )
    select a.kind, a.ticket_id, v.reference, v.subject, a.occurred_at,
           a.occurred_at > greatest(coalesce(v_global, '-infinity'::timestamptz),
                                    coalesce(r.last_read_at, '-infinity'::timestamptz))
    from activity a
    join visible v on v.id = a.ticket_id
    left join private.notification_reads r on r.user_id = v_uid and r.ticket_id = a.ticket_id
    order by a.occurred_at desc, a.ticket_id
    limit v_limit;
end
$fn$;

create function public.mark_notifications_read(p_ticket_id uuid default null)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
begin
  if p_ticket_id is not null
     and not exists (select 1 from public.tickets t
                     where t.id = p_ticket_id
                       and private.can_view_account_ticket(t.account_id, t.requester_id)) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  insert into private.notification_reads (user_id, ticket_id, last_read_at)
  values (v_uid, p_ticket_id, pg_catalog.now())
  on conflict (user_id, coalesce(ticket_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set last_read_at = excluded.last_read_at;
end
$fn$;

-- -----------------------------------------------------------------------------
-- 9. RPCs — administração mínima (admin aal2; D-3, CP04, CP06)
-- -----------------------------------------------------------------------------
create function public.role_catalog_list()
  returns table (code text, scope text, label text, description text, active boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_staff() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select c.code, c.scope, c.label, c.description, c.active
    from private.role_catalog c order by c.sort_order, c.code;
end
$fn$;

create function public.admin_create_team(p_code text, p_name text, p_product text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.require_user();
  v_code text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_code, '')));
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_id   uuid;
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_code !~ '^[a-z][a-z0-9-]{1,39}$' then
    raise exception using errcode = '22023', message = 'invalid_code';
  end if;
  if pg_catalog.char_length(v_name) not between 2 and 80 then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites', 'geral') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if exists (select 1 from private.teams t where t.code = v_code) then
    raise exception using errcode = 'PT409', message = 'code_in_use';
  end if;
  insert into private.teams (code, name, product, created_by)
  values (v_code, v_name, p_product, v_uid) returning id into v_id;
  perform private.write_audit('team_created', 'team', v_id::text, null,
                              pg_catalog.jsonb_build_object('code', v_code, 'product', p_product));
  return v_id;
end
$fn$;

create function public.admin_set_team_member(p_team_id uuid, p_user_id uuid, p_active boolean)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_user();
  v_member record;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_team_id is null or p_user_id is null or p_active is null
     or not exists (select 1 from private.teams t where t.id = p_team_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select tm.removed_at into v_member
  from private.team_members tm where tm.team_id = p_team_id and tm.user_id = p_user_id
  for update;

  if p_active then
    if not exists (select 1 from private.teams t where t.id = p_team_id and t.active) then
      raise exception using errcode = 'PT422', message = 'team_inactive';
    end if;
    if not exists (select 1 from public.profiles p
                   where p.id = p_user_id and p.kind = 'interno' and p.status = 'activo') then
      raise exception using errcode = '22023', message = 'invalid_target';
    end if;
    if found and v_member.removed_at is null then
      raise exception using errcode = 'PT409', message = 'already_member';
    elsif found then
      update private.team_members
         set removed_at = null, removed_by = null, added_by = v_uid, added_at = pg_catalog.now()
       where team_id = p_team_id and user_id = p_user_id;
    else
      insert into private.team_members (team_id, user_id, added_by) values (p_team_id, p_user_id, v_uid);
    end if;
    perform private.write_audit('team_member_added', 'team', p_team_id::text, null,
                                pg_catalog.jsonb_build_object('user_id', p_user_id));
  else
    if not found or v_member.removed_at is not null then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    update private.team_members set removed_at = pg_catalog.now(), removed_by = v_uid
     where team_id = p_team_id and user_id = p_user_id;
    perform private.write_audit('team_member_removed', 'team', p_team_id::text, null,
                                pg_catalog.jsonb_build_object('user_id', p_user_id));
  end if;
end
$fn$;

create function public.admin_grant_role_assignment(
  p_user_id uuid, p_role_code text, p_team_id uuid, p_reason text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_user();
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
  v_role   record;
  v_id     uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    raise exception using errcode = '42501', message = 'self_grant_forbidden';
  end if;
  select c.code, c.scope, c.active into v_role from private.role_catalog c where c.code = p_role_code;
  if not found or not v_role.active then
    raise exception using errcode = '22023', message = 'invalid_role';
  end if;
  if v_role.scope <> 'interno' then
    -- Âmbito parceiro: activação com o Partner Portal (G3).
    raise exception using errcode = 'PT422', message = 'role_scope_unavailable';
  end if;
  if pg_catalog.char_length(v_reason) not between 3 and 300 then
    raise exception using errcode = '22023', message = 'invalid_reason';
  end if;
  if not exists (select 1 from public.profiles p
                 where p.id = p_user_id and p.kind = 'interno' and p.status = 'activo') then
    raise exception using errcode = '22023', message = 'invalid_target';
  end if;
  if p_team_id is not null
     and not exists (select 1 from private.team_members tm join private.teams t on t.id = tm.team_id
                     where tm.team_id = p_team_id and tm.user_id = p_user_id
                       and tm.removed_at is null and t.active) then
    raise exception using errcode = '22023', message = 'invalid_team_member';
  end if;
  if exists (select 1 from private.role_assignments a
             where a.user_id = p_user_id and a.role_code = p_role_code and a.revoked_at is null
               and a.team_id is not distinct from p_team_id) then
    raise exception using errcode = 'PT409', message = 'role_already_active';
  end if;
  insert into private.role_assignments (user_id, role_code, team_id, reason, granted_by)
  values (p_user_id, p_role_code, p_team_id, v_reason, v_uid)
  returning id into v_id;
  perform private.write_audit('role_assignment_granted', 'role_assignment', v_id::text, null,
                              pg_catalog.jsonb_build_object('user_id', p_user_id, 'role_code', p_role_code,
                                                            'team_id', p_team_id));
  return v_id;
end
$fn$;

create function public.admin_revoke_role_assignment(p_assignment_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_user();
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
  v_row    record;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select a.id, a.user_id, a.role_code, a.revoked_at into v_row
  from private.role_assignments a where a.id = p_assignment_id
  for update;
  if not found or v_row.revoked_at is not null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_row.user_id = v_uid then
    raise exception using errcode = '42501', message = 'self_revoke_forbidden';
  end if;
  if pg_catalog.char_length(v_reason) not between 3 and 300 then
    raise exception using errcode = '22023', message = 'invalid_reason';
  end if;
  update private.role_assignments
     set revoked_at = pg_catalog.now(), revoked_by = v_uid, revoke_reason = v_reason
   where id = p_assignment_id;
  perform private.write_audit('role_assignment_revoked', 'role_assignment', p_assignment_id::text, null,
                              pg_catalog.jsonb_build_object('user_id', v_row.user_id, 'role_code', v_row.role_code));
end
$fn$;

create function public.admin_teams_overview()
  returns table (id uuid, code text, name text, product text, active boolean, member_count bigint)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select t.id, t.code, t.name, t.product, t.active,
           (select count(*) from private.team_members tm where tm.team_id = t.id and tm.removed_at is null)
    from private.teams t order by t.active desc, t.code;
end
$fn$;

create function public.admin_staff_directory()
  returns table (user_id uuid, full_name text, base_roles text[], team_codes text[])
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select p.id, p.full_name,
           coalesce((select pg_catalog.array_agg(r.role::text order by r.role)
                     from public.user_roles r where r.user_id = p.id and r.revoked_at is null), '{}'),
           coalesce((select pg_catalog.array_agg(t.code order by t.code)
                     from private.team_members tm join private.teams t on t.id = tm.team_id
                     where tm.user_id = p.id and tm.removed_at is null), '{}')
    from public.profiles p
    where p.kind = 'interno' and p.status = 'activo'
    order by p.full_name nulls last, p.id;
end
$fn$;

create function public.admin_role_assignments_list()
  returns table (id uuid, user_id uuid, full_name text, role_code text, role_label text, team_code text,
                 reason text, granted_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select a.id, a.user_id, p.full_name, a.role_code, c.label, t.code, a.reason, a.granted_at
    from private.role_assignments a
    join private.role_catalog c on c.code = a.role_code
    join public.profiles p on p.id = a.user_id
    left join private.teams t on t.id = a.team_id
    where a.revoked_at is null
    order by c.sort_order, p.full_name nulls last, a.granted_at;
end
$fn$;

create function public.admin_upsert_subscription(
  p_account_id uuid, p_service_code text, p_plan text, p_licenses_total integer,
  p_licenses_used integer, p_status text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.require_user();
  v_plan text := pg_catalog.btrim(coalesce(p_plan, ''));
  v_id   uuid;
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_account_id is null
     or not exists (select 1 from public.accounts a where a.id = p_account_id and a.status = 'activa') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not exists (select 1 from private.service_catalog c where c.code = p_service_code and c.active) then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;
  if pg_catalog.char_length(v_plan) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'invalid_plan';
  end if;
  if p_licenses_total is null or p_licenses_used is null or p_licenses_total not between 0 and 100000
     or p_licenses_used not between 0 and p_licenses_total then
    raise exception using errcode = '22023', message = 'invalid_quantity';
  end if;
  if p_status is null or p_status not in ('activa', 'suspensa', 'terminada') then
    raise exception using errcode = '22023', message = 'status_not_supported';
  end if;

  select s.id into v_id from private.account_subscriptions s
  where s.account_id = p_account_id and s.service_code = p_service_code and s.status <> 'terminada'
  for update;
  if found then
    update private.account_subscriptions
       set plan = v_plan, licenses_total = p_licenses_total, licenses_used = p_licenses_used,
           status = p_status, updated_at = pg_catalog.now(),
           ends_on = case when p_status = 'terminada' then current_date else null end
     where id = v_id;
  else
    if p_status = 'terminada' then
      raise exception using errcode = '22023', message = 'status_not_supported';
    end if;
    insert into private.account_subscriptions (account_id, service_code, plan, licenses_total,
                                               licenses_used, status, created_by)
    values (p_account_id, p_service_code, v_plan, p_licenses_total, p_licenses_used, p_status, v_uid)
    returning id into v_id;
  end if;
  perform private.write_audit('subscription_set', 'subscription', v_id::text, null,
                              pg_catalog.jsonb_build_object('account_id', p_account_id,
                                                            'service_code', p_service_code,
                                                            'licenses_total', p_licenses_total,
                                                            'licenses_used', p_licenses_used,
                                                            'status', p_status, 'synthetic', true));
  return v_id;
end
$fn$;

create function public.admin_capacity_requests(p_only_pending boolean default true)
  returns table (id uuid, account_id uuid, account_name text, service_name text, current_total integer,
                 requested_total integer, justification text, status text, reference text,
                 created_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select r.id, r.account_id, a.name, c.name, r.current_total, r.requested_total, r.justification,
           r.status, t.reference, r.created_at
    from private.capacity_requests r
    join public.accounts a on a.id = r.account_id
    join private.account_subscriptions s on s.id = r.subscription_id
    join private.service_catalog c on c.code = s.service_code
    join public.tickets t on t.id = r.ticket_id
    where (not coalesce(p_only_pending, true) or r.status = 'pendente')
    order by r.created_at, r.id
    limit 100;
end
$fn$;

-- Decisão administrativa registada; NÃO altera a subscrição (sem efeito comercial automático).
create function public.admin_decide_capacity_request(p_request_id uuid, p_decision text, p_note text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.require_user();
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  v_row  record;
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_decision is null or p_decision not in ('aprovado', 'recusado') then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 1000 then
    raise exception using errcode = '22023', message = 'invalid_reason';
  end if;
  select r.id, r.status into v_row from private.capacity_requests r where r.id = p_request_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_row.status <> 'pendente' then
    raise exception using errcode = 'PT409', message = 'request_decided';
  end if;
  update private.capacity_requests
     set status = p_decision, decided_by = v_uid, decided_at = pg_catalog.now(), decision_note = v_note
   where id = p_request_id;
  perform private.write_audit('capacity_decided', 'capacity_request', p_request_id::text, null,
                              pg_catalog.jsonb_build_object('decision', p_decision));
end
$fn$;

create function public.admin_register_document(
  p_account_id uuid, p_title text, p_category text, p_visibility text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.require_user();
  v_title text := pg_catalog.btrim(coalesce(p_title, ''));
  v_id    uuid;
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_account_id is null
     or not exists (select 1 from public.accounts a where a.id = p_account_id and a.status = 'activa') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if pg_catalog.char_length(v_title) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_category is null
     or p_category not in ('contrato', 'proposta', 'factura', 'relatorio', 'manual', 'outro') then
    raise exception using errcode = '22023', message = 'invalid_category';
  end if;
  if p_visibility is null or p_visibility not in ('organizacao', 'titular') then
    raise exception using errcode = '22023', message = 'invalid_visibility';
  end if;
  insert into private.account_documents (account_id, title, category, visibility, published_by)
  values (p_account_id, v_title, p_category, p_visibility, v_uid)
  returning id into v_id;
  perform private.write_audit('document_registered', 'document', v_id::text, null,
                              pg_catalog.jsonb_build_object('account_id', p_account_id,
                                                            'category', p_category, 'visibility', p_visibility));
  return v_id;
end
$fn$;

create function public.admin_withdraw_document(p_document_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
  v_row record;
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select d.id, d.status into v_row from private.account_documents d where d.id = p_document_id for update;
  if not found or v_row.status <> 'registado' then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  update private.account_documents
     set status = 'retirado', withdrawn_at = pg_catalog.now(), withdrawn_by = v_uid
   where id = p_document_id;
  perform private.write_audit('document_withdrawn', 'document', p_document_id::text, null, null);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 10. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.create_organization(text,text,text)',
    'public.my_organizations()',
    'public.account_members_overview(uuid)',
    'public.account_invitations_overview(uuid)',
    'public.invite_account_member(uuid,text)',
    'public.revoke_account_invitation(uuid)',
    'public.my_account_invitations()',
    'public.accept_account_invitation(uuid)',
    'public.decline_account_invitation(uuid)',
    'public.remove_account_member(uuid,uuid)',
    'public.set_member_ticket_access(uuid,uuid,boolean)',
    'public.create_account_ticket(uuid,public.ticket_type,text,text)',
    'public.service_catalog_list()',
    'public.account_subscriptions_list(uuid)',
    'public.request_capacity_increase(uuid,integer,text)',
    'public.account_capacity_requests(uuid)',
    'public.account_documents_list(uuid)',
    'public.my_notifications(integer)',
    'public.mark_notifications_read(uuid)',
    'public.role_catalog_list()',
    'public.admin_create_team(text,text,text)',
    'public.admin_set_team_member(uuid,uuid,boolean)',
    'public.admin_grant_role_assignment(uuid,text,uuid,text)',
    'public.admin_revoke_role_assignment(uuid,text)',
    'public.admin_teams_overview()',
    'public.admin_staff_directory()',
    'public.admin_role_assignments_list()',
    'public.admin_upsert_subscription(uuid,text,text,integer,integer,text)',
    'public.admin_capacity_requests(boolean)',
    'public.admin_decide_capacity_request(uuid,text,text)',
    'public.admin_register_document(uuid,text,text,text)',
    'public.admin_withdraw_document(uuid)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 11. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4)
-- -----------------------------------------------------------------------------
grant create on schema public to portal_definer;
grant create on schema private to portal_definer;
do $owner$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in (
             'create_organization', 'my_organizations', 'account_members_overview', 'account_invitations_overview',
             'invite_account_member', 'revoke_account_invitation', 'my_account_invitations',
             'accept_account_invitation', 'decline_account_invitation', 'remove_account_member',
             'set_member_ticket_access', 'create_account_ticket', 'service_catalog_list', 'account_subscriptions_list',
             'request_capacity_increase', 'account_capacity_requests', 'account_documents_list',
             'my_notifications', 'mark_notifications_read', 'role_catalog_list', 'admin_create_team',
             'admin_set_team_member', 'admin_grant_role_assignment', 'admin_revoke_role_assignment',
             'admin_teams_overview', 'admin_staff_directory', 'admin_role_assignments_list',
             'admin_upsert_subscription', 'admin_capacity_requests', 'admin_decide_capacity_request',
             'admin_register_document', 'admin_withdraw_document'))
       or (n.nspname = 'private' and p.proname = 'require_client')
  loop
    execute format('alter function %s owner to portal_definer', f);
  end loop;
end
$owner$;
revoke create on schema public from portal_definer;
revoke create on schema private from portal_definer;

-- -----------------------------------------------------------------------------
-- 12. Auto-verificação
-- -----------------------------------------------------------------------------
do $selfcheck$
declare
  v_list text;
begin
  -- 12.1 RPCs novas: SECURITY DEFINER, dono portal_definer, search_path vazio
  select string_agg(p.oid::regprocedure::text, ', ') into v_list
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('create_organization', 'invite_account_member', 'accept_account_invitation',
                      'remove_account_member', 'set_member_ticket_access', 'create_account_ticket',
                      'request_capacity_increase',
                      'my_notifications', 'admin_grant_role_assignment', 'admin_upsert_subscription',
                      'admin_register_document')
    and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false));
  if v_list is not null then
    raise exception 'M5 auto-verificação: RPCs com dono/SECURITY DEFINER/search_path inesperados: %', v_list;
  end if;
  if pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
       where oid = 'private.has_role(text)'::regprocedure)) <> 'portal_guard'
     or pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
       where oid = 'private.is_account_member(uuid)'::regprocedure)) <> 'portal_guard'
     or pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
       where oid = 'private.can_view_account_ticket(uuid,uuid)'::regprocedure)) <> 'portal_guard'
     or pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
       where oid = 'private.can_view_ticket(uuid)'::regprocedure)) <> 'portal_guard' then
    raise exception 'M5 auto-verificação: auxiliares sem dono portal_guard';
  end if;

  -- 12.2 Tabelas novas: RLS activa e nenhum privilégio para PUBLIC/anon/authenticated/service_role
  select string_agg(c.oid::regclass::text, ', ') into v_list
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private'
    and c.relname in ('account_invitations', 'role_catalog', 'teams', 'team_members', 'role_assignments',
                      'service_catalog', 'account_subscriptions', 'capacity_requests',
                      'account_documents', 'notification_reads')
    and (not c.relrowsecurity
         or pg_catalog.has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or pg_catalog.has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'));
  if v_list is not null then
    raise exception 'M5 auto-verificação: tabelas privadas expostas ou sem RLS: %', v_list;
  end if;

  -- 12.3 Nenhuma política nova para os papéis da API (superfície de tabelas inalterada)
  if (select count(*) from pg_catalog.pg_policies
      where schemaname in ('public', 'private')
        and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'M5 auto-verificação: políticas para papéis da API alteradas';
  end if;
  if (select qual from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'tickets' and policyname = 'api_tickets_select')
     not like '%can_view_account_ticket(account_id, requester_id)%' then
    raise exception 'M5 auto-verificação: api_tickets_select sem a regra de visibilidade do membro';
  end if;

  -- 12.4 EXECUTE: nada para anon nas RPCs novas; CREATE temporário revogado
  if has_function_privilege('anon', 'public.create_organization(text,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.admin_upsert_subscription(uuid,text,text,integer,integer,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.require_client()', 'EXECUTE') then
    raise exception 'M5 auto-verificação: EXECUTE indevido';
  end if;
  if has_schema_privilege('portal_definer', 'public', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_guard', 'private', 'CREATE') then
    raise exception 'M5 auto-verificação: CREATE temporário não revogado';
  end if;

  -- 12.5 Catálogo de serviços: só sintético
  if exists (select 1 from private.service_catalog where not synthetic) then
    raise exception 'M5 auto-verificação: serviço não sintético';
  end if;
end
$selfcheck$;
