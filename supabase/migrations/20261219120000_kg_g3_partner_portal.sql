-- =============================================================================
-- KILVORA GROUP — KILVORA PARTNER PORTAL — M7 / KG-G3 (KG-B04): Partner Portal núcleo
-- (documentacao/engenharia/kg-g3-partner-portal.md)
--
-- Âmbito (Plano Director do Ecossistema v3.0, §05 PP01–04 e PP08; R-G3-01 herdado do G2):
--   * PP01 registo e aprovação do parceiro: conta INDIVIDUAL (perfil `cliente` existente, sem
--     novos enums), estados pendente / activo / recusado / suspenso / cessado; aprovação central.
--   * PP02 NDA e contrato só em METADADOS (versão, referência, vigência); assinatura nunca
--     presumida (confirmação explícita); segregação: quem regista não aprova.
--   * PP03 carteira atribuída, prospectos e oportunidades; deduplicação por chave normalizada e
--     NIF/CNPJ; conflito comercial registado sem revelar o detentor; resolução central.
--   * PP04 propostas com o preçário oficial SÓ DE LEITURA (versões imutáveis) e aprovação central.
--   * PP08 cessação: revogação do acesso e do papel `partner`, cancelamento do trabalho aberto,
--     libertação da carteira e preservação integral do histórico (nada se apaga).
--   * R-G3-01 desactivação/reactivação controlada de equipas (aal2, motivo, auditoria,
--     dependências).
--   PP05–PP07 (comissões, biblioteca/formação, demonstração) ficam para o KG-B05.
--
-- Princípios (iguais à M2–M6):
--   * Tabelas novas só no esquema `private`, sem privilégios nem políticas para os papéis da API
--     (as políticas desses papéis continuam 12). Nada novo na PostgREST/GraphQL além de RPCs.
--   * Leituras e escritas só por RPCs SECURITY DEFINER (dono portal_definer, search_path '').
--   * Auxiliares de autorização SECURITY DEFINER, dono portal_guard, sem EXECUTE para a API.
--   * Políticas RLS para portal_definer como defesa em profundidade (isolamento parceiro/parceiro).
--   * Pessoal comercial = admin ou papel granular `commercial_admin` (M5), sempre com aal2.
--   * Auditoria imutável em private.audit_log (sem dados pessoais nem textos livres).
--   * Anexos BLOQUEADOS: nenhum ficheiro, URL de objecto ou chave de Storage.
--   * Alterações a objectos existentes (aditivas no efeito):
--       - private.audit_log: lista de entity_type alargada;
--       - private.role_assignments: +3 políticas para portal_definer limitadas ao papel `partner`
--         e ao pessoal comercial (o papel é concedido/revogado pelo fluxo de parceiros; a RPC
--         admin_grant_role_assignment da M5 continua a recusar o âmbito parceiro).
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261219120000_kg_g3_partner_portal.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M7: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.sd_tickets') is null
     or to_regprocedure('private.sd_reason(text,boolean)') is null
     or to_regclass('private.role_assignments') is null then
    raise exception 'M7: a M6 não está aplicada';
  end if;
  if not exists (select 1 from private.role_catalog where code = 'partner' and scope = 'parceiro')
     or not exists (select 1 from private.role_catalog where code = 'commercial_admin' and scope = 'interno') then
    raise exception 'M7: catálogo de papéis da M5 incompleto (partner/commercial_admin)';
  end if;
  if to_regclass('private.pt_partners') is not null
     or to_regprocedure('public.pt_apply(text,text,text,text)') is not null
     or to_regprocedure('public.admin_set_team_active(uuid,boolean,text)') is not null then
    raise exception 'M7: objectos da M7 já existem';
  end if;
end
$guard$;

-- Auditoria: novos tipos de entidade (lista fechada alargada).
alter table private.audit_log drop constraint audit_log_entity_type_valid;
alter table private.audit_log add constraint audit_log_entity_type_valid check (
  entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                  'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                  'capacity_request', 'document',
                  'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                  'sd_kb_article',
                  'partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                  'pt_proposal', 'pt_price'));

-- -----------------------------------------------------------------------------
-- 1. Tabelas privadas (RLS activa, sem FORCE; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 1.1 Parceiros (PP01): conta individual, um registo por utilizador; nunca se apaga.
create table private.pt_partners (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete restrict,
  display_name   text not null,
  country        text not null,
  sector         text,
  presentation   text,
  status         text not null default 'pendente',
  status_reason  text,
  applied_at     timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     uuid references public.profiles (id) on delete restrict,
  ceased_at      timestamptz,
  ceased_by      uuid references public.profiles (id) on delete restrict,
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint pt_partners_user_key unique (user_id),
  constraint pt_partners_name_len check (char_length(display_name) between 3 and 120),
  constraint pt_partners_country_valid check (country in ('AO', 'BR')),
  constraint pt_partners_sector_len check (sector is null or char_length(sector) between 2 and 80),
  constraint pt_partners_presentation_len
    check (presentation is null or char_length(presentation) between 10 and 1000),
  constraint pt_partners_status_valid
    check (status in ('pendente', 'activo', 'recusado', 'suspenso', 'cessado')),
  constraint pt_partners_reason_len check (status_reason is null or char_length(status_reason) between 3 and 1000),
  constraint pt_partners_ceased_consistent
    check ((status = 'cessado') = (ceased_at is not null) and (ceased_at is null) = (ceased_by is null)),
  constraint pt_partners_version_positive check (version >= 1)
);
create index pt_partners_status_idx on private.pt_partners (status);

-- 1.2 NDA e contratos (PP02): só metadados; assinatura confirmada explicitamente; segregação.
create table private.pt_agreements (
  id                      uuid primary key default gen_random_uuid(),
  partner_id              uuid not null references private.pt_partners (id) on delete restrict,
  kind                    text not null,
  version_label           text not null,
  reference               text not null,
  valid_from              date not null,
  valid_until             date,
  status                  text not null default 'registado',
  registered_by           uuid not null references public.profiles (id) on delete restrict,
  registered_at           timestamptz not null default now(),
  decided_by              uuid references public.profiles (id) on delete restrict,
  decided_at              timestamptz,
  decision_reason         text,
  signature_confirmed_by  uuid references public.profiles (id) on delete restrict,
  signature_confirmed_at  timestamptz,
  revoked_by              uuid references public.profiles (id) on delete restrict,
  revoked_at              timestamptz,
  revoke_reason           text,
  constraint pt_agreements_kind_valid check (kind in ('nda', 'contrato')),
  constraint pt_agreements_version_format check (version_label ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$'),
  constraint pt_agreements_reference_len check (char_length(reference) between 3 and 80),
  constraint pt_agreements_validity check (valid_until is null or valid_until >= valid_from),
  constraint pt_agreements_status_valid
    check (status in ('registado', 'aprovado', 'recusado', 'substituido', 'revogado')),
  constraint pt_agreements_segregation check (decided_by is null or decided_by <> registered_by),
  constraint pt_agreements_signature
    check (status not in ('aprovado', 'substituido', 'revogado') or signature_confirmed_at is not null),
  constraint pt_agreements_decision_len
    check (decision_reason is null or char_length(decision_reason) between 3 and 1000),
  constraint pt_agreements_revoke_len check (revoke_reason is null or char_length(revoke_reason) between 3 and 1000)
);
create unique index pt_agreements_one_approved_idx on private.pt_agreements (partner_id, kind)
  where status = 'aprovado';
create unique index pt_agreements_one_pending_idx on private.pt_agreements (partner_id, kind)
  where status = 'registado';

-- 1.3 Prospectos da carteira (PP03): deduplicação por país + chave normalizada ou NIF/CNPJ.
create table private.pt_prospects (
  id             uuid primary key default gen_random_uuid(),
  partner_id     uuid not null references private.pt_partners (id) on delete restrict,
  company_name   text not null,
  company_key    text not null,
  country        text not null,
  tax_id         text,
  status         text not null default 'activo',
  registered_by  uuid not null references public.profiles (id) on delete restrict,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  released_at    timestamptz,
  version        integer not null default 1,
  constraint pt_prospects_name_len check (char_length(company_name) between 2 and 160),
  constraint pt_prospects_key_format check (company_key ~ '^[a-z0-9]{2,160}$'),
  constraint pt_prospects_country_valid check (country in ('AO', 'BR')),
  constraint pt_prospects_tax_format check (tax_id is null or tax_id ~ '^[A-Z0-9]{5,20}$'),
  constraint pt_prospects_status_valid check (status in ('activo', 'libertado')),
  constraint pt_prospects_released_consistent check ((status = 'libertado') = (released_at is not null))
);
create unique index pt_prospects_key_active_idx on private.pt_prospects (country, company_key)
  where status = 'activo';
create unique index pt_prospects_tax_active_idx on private.pt_prospects (country, tax_id)
  where status = 'activo' and tax_id is not null;
create index pt_prospects_partner_idx on private.pt_prospects (partner_id);

-- 1.4 Conflitos comerciais (PP03): o requerente nunca vê o detentor. O conflito guarda só a
-- chave pedida (país, chave normalizada, NIF/CNPJ); o prospecto detentor é ligado pelo pessoal
-- comercial na decisão (prospect_id, para histórico).
create table private.pt_conflicts (
  id                   uuid primary key default gen_random_uuid(),
  claimant_partner_id  uuid not null references private.pt_partners (id) on delete restrict,
  country              text not null,
  company_key          text not null,
  claimed_name         text not null,
  claimed_tax_id       text,
  prospect_id          uuid references private.pt_prospects (id) on delete restrict,
  status               text not null default 'aberto',
  created_at           timestamptz not null default now(),
  decided_by           uuid references public.profiles (id) on delete restrict,
  decided_at           timestamptz,
  decision_reason      text,
  constraint pt_conflicts_country_valid check (country in ('AO', 'BR')),
  constraint pt_conflicts_key_format check (company_key ~ '^[a-z0-9]{2,160}$'),
  constraint pt_conflicts_name_len check (char_length(claimed_name) between 2 and 160),
  constraint pt_conflicts_tax_format check (claimed_tax_id is null or claimed_tax_id ~ '^[A-Z0-9]{5,20}$'),
  constraint pt_conflicts_status_valid check (status in ('aberto', 'mantido', 'transferido', 'anulado')),
  constraint pt_conflicts_decided_consistent
    check ((status = 'aberto') = (decided_at is null) and (decided_at is null) = (decided_by is null)),
  constraint pt_conflicts_reason_len
    check (decision_reason is null or char_length(decision_reason) between 3 and 1000)
);
create unique index pt_conflicts_open_idx on private.pt_conflicts (claimant_partner_id, country, company_key)
  where status = 'aberto';
create index pt_conflicts_claimant_idx on private.pt_conflicts (claimant_partner_id);

-- 1.5 Oportunidades (PP03): uma aberta por prospecto e produto; moeda pelo país do prospecto.
create sequence private.pt_opportunity_reference_seq as bigint minvalue 1 no cycle;
create table private.pt_opportunities (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null,
  partner_id       uuid not null references private.pt_partners (id) on delete restrict,
  prospect_id      uuid not null references private.pt_prospects (id) on delete restrict,
  product          text not null,
  title            text not null,
  currency         text not null,
  estimated_value  numeric(16, 2),
  stage            text not null default 'identificada',
  close_reason     text,
  closed_at        timestamptz,
  version          integer not null default 1,
  created_by       uuid not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint pt_opportunities_reference_key unique (reference),
  constraint pt_opportunities_reference_format check (reference ~ '^OP-[0-9]{4}-[0-9]{6,}$'),
  constraint pt_opportunities_product_valid check (product in ('hcm', 'core', 'pos', 'websites')),
  constraint pt_opportunities_title_len check (char_length(title) between 3 and 160),
  constraint pt_opportunities_currency_valid check (currency in ('AOA', 'BRL')),
  constraint pt_opportunities_value_range
    check (estimated_value is null or estimated_value between 0 and 99999999999999.99),
  constraint pt_opportunities_stage_valid
    check (stage in ('identificada', 'qualificada', 'em_negociacao', 'ganha', 'perdida', 'cancelada')),
  constraint pt_opportunities_closed_consistent
    check ((stage in ('ganha', 'perdida', 'cancelada')) = (closed_at is not null)),
  constraint pt_opportunities_reason_len check (close_reason is null or char_length(close_reason) between 3 and 1000),
  constraint pt_opportunities_version_positive check (version >= 1)
);
create unique index pt_opportunities_open_idx on private.pt_opportunities (prospect_id, product)
  where stage in ('identificada', 'qualificada', 'em_negociacao');
create index pt_opportunities_partner_idx on private.pt_opportunities (partner_id, updated_at desc);

-- 1.6 Preçário oficial (PP04): versões imutáveis; a nova versão substitui a anterior.
create table private.pt_price_list (
  id             uuid primary key default gen_random_uuid(),
  service_code   text not null references private.service_catalog (code) on delete restrict,
  currency       text not null,
  unit_price     numeric(16, 2) not null,
  version        integer not null,
  status         text not null default 'publicado',
  published_by   uuid not null references public.profiles (id) on delete restrict,
  published_at   timestamptz not null default now(),
  superseded_at  timestamptz,
  constraint pt_price_list_version_key unique (service_code, currency, version),
  constraint pt_price_list_currency_valid check (currency in ('AOA', 'BRL')),
  constraint pt_price_list_price_range check (unit_price > 0 and unit_price <= 999999999999.99),
  constraint pt_price_list_version_positive check (version >= 1),
  constraint pt_price_list_status_valid check (status in ('publicado', 'substituido')),
  constraint pt_price_list_superseded_consistent check ((status = 'substituido') = (superseded_at is not null))
);
create unique index pt_price_list_current_idx on private.pt_price_list (service_code, currency)
  where status = 'publicado';

-- 1.7 Propostas (PP04): rascunho do parceiro → submissão → aprovação central.
create sequence private.pt_proposal_reference_seq as bigint minvalue 1 no cycle;
create table private.pt_proposals (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null,
  opportunity_id   uuid not null references private.pt_opportunities (id) on delete restrict,
  partner_id       uuid not null references private.pt_partners (id) on delete restrict,
  currency         text not null,
  status           text not null default 'rascunho',
  total            numeric(18, 2) not null default 0,
  version          integer not null default 1,
  created_by       uuid not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  submitted_at     timestamptz,
  decided_by       uuid references public.profiles (id) on delete restrict,
  decided_at       timestamptz,
  decision_reason  text,
  cancelled_at     timestamptz,
  cancel_reason    text,
  constraint pt_proposals_reference_key unique (reference),
  constraint pt_proposals_reference_format check (reference ~ '^PP-[0-9]{4}-[0-9]{6,}$'),
  constraint pt_proposals_currency_valid check (currency in ('AOA', 'BRL')),
  constraint pt_proposals_status_valid
    check (status in ('rascunho', 'submetida', 'aprovada', 'recusada', 'cancelada')),
  constraint pt_proposals_total_range check (total >= 0),
  constraint pt_proposals_segregation check (decided_by is null or decided_by <> created_by),
  constraint pt_proposals_decided_consistent
    check ((status in ('aprovada', 'recusada')) = (decided_at is not null)),
  constraint pt_proposals_cancelled_consistent check ((status = 'cancelada') = (cancelled_at is not null)),
  constraint pt_proposals_decision_len
    check (decision_reason is null or char_length(decision_reason) between 3 and 1000),
  constraint pt_proposals_cancel_len check (cancel_reason is null or char_length(cancel_reason) between 3 and 1000),
  constraint pt_proposals_version_positive check (version >= 1)
);
create unique index pt_proposals_active_idx on private.pt_proposals (opportunity_id)
  where status in ('rascunho', 'submetida');
create index pt_proposals_partner_idx on private.pt_proposals (partner_id);
create index pt_proposals_status_idx on private.pt_proposals (status);

create table private.pt_proposal_lines (
  proposal_id   uuid not null references private.pt_proposals (id) on delete restrict,
  partner_id    uuid not null references private.pt_partners (id) on delete restrict,
  service_code  text not null references private.service_catalog (code) on delete restrict,
  price_id      uuid not null references private.pt_price_list (id) on delete restrict,
  quantity      integer not null,
  unit_price    numeric(16, 2) not null,
  line_total    numeric(18, 2) not null,
  primary key (proposal_id, service_code),
  constraint pt_proposal_lines_quantity_range check (quantity between 1 and 100000),
  constraint pt_proposal_lines_price_positive check (unit_price > 0),
  constraint pt_proposal_lines_total_exact check (line_total = unit_price * quantity)
);

-- 1.8 Histórico (PP08): append-only, actor e motivo; nunca se apaga.
create table private.pt_events (
  id           bigint generated always as identity primary key,
  partner_id   uuid not null references private.pt_partners (id) on delete restrict,
  entity       text not null,
  entity_id    uuid not null,
  kind         text not null,
  from_status  text,
  to_status    text,
  reason       text,
  actor_id     uuid not null references public.profiles (id) on delete restrict,
  actor_role   text not null,
  created_at   timestamptz not null default now(),
  constraint pt_events_entity_valid
    check (entity in ('partner', 'agreement', 'prospect', 'conflict', 'opportunity', 'proposal')),
  constraint pt_events_kind_format check (kind ~ '^[a-z][a-z_]{2,39}$'),
  constraint pt_events_reason_len check (reason is null or char_length(reason) between 3 and 1000),
  constraint pt_events_actor_role_valid check (actor_role in ('parceiro', 'comercial'))
);
create index pt_events_partner_idx on private.pt_events (partner_id, created_at desc);
create index pt_events_entity_idx on private.pt_events (entity_id);

-- 1.9 R-G3-01: histórico de activação de equipas (motivo obrigatório; append-only).
create table private.team_status_changes (
  id          bigint generated always as identity primary key,
  team_id     uuid not null references private.teams (id) on delete restrict,
  active      boolean not null,
  reason      text not null,
  changed_by  uuid not null references public.profiles (id) on delete restrict,
  changed_at  timestamptz not null default now(),
  constraint team_status_changes_reason_len check (char_length(reason) between 3 and 300)
);
create index team_status_changes_team_idx on private.team_status_changes (team_id, changed_at desc);

-- 1.10 Imutabilidade e protecção de colunas
do $immutable$
declare
  t text;
begin
  foreach t in array array['pt_events', 'team_status_changes'] loop
    execute format('create trigger %I before update or delete on private.%I
                      for each row execute function private.reject_mutation()', t || '_immutable', t);
  end loop;
  foreach t in array array['pt_partners', 'pt_agreements', 'pt_prospects', 'pt_conflicts', 'pt_opportunities',
                           'pt_price_list', 'pt_proposals'] loop
    execute format('create trigger %I before delete on private.%I
                      for each row execute function private.reject_mutation()', t || '_no_delete', t);
  end loop;
  foreach t in array array['pt_partners', 'pt_agreements', 'pt_prospects', 'pt_conflicts', 'pt_opportunities',
                           'pt_price_list', 'pt_proposals', 'pt_proposal_lines', 'pt_events',
                           'team_status_changes'] loop
    execute format('create trigger %I before truncate on private.%I
                      for each statement execute function private.reject_mutation()', t || '_no_truncate', t);
  end loop;
end
$immutable$;

-- Identidade e âmbito nunca mudam; estados finais são terminais; updated_at mantido pela base.
create function private.pt_protect_row()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if new.id <> old.id then
    raise exception using errcode = '42501', message = 'pt_immutable_column';
  end if;
  if tg_table_name = 'pt_partners' then
    if new.user_id <> old.user_id or new.created_at <> old.created_at then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    if old.status = 'cessado' then
      raise exception using errcode = '42501', message = 'pt_terminal_status';
    end if;
    new.updated_at := pg_catalog.now();
  elsif tg_table_name = 'pt_agreements' then
    if new.partner_id <> old.partner_id or new.kind <> old.kind or new.version_label <> old.version_label
       or new.reference <> old.reference or new.valid_from <> old.valid_from
       or new.valid_until is distinct from old.valid_until or new.registered_by <> old.registered_by
       or new.registered_at <> old.registered_at then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    if old.status in ('recusado', 'substituido', 'revogado') then
      raise exception using errcode = '42501', message = 'pt_terminal_status';
    end if;
  elsif tg_table_name = 'pt_prospects' then
    if new.company_name <> old.company_name or new.company_key <> old.company_key or new.country <> old.country
       or new.tax_id is distinct from old.tax_id or new.registered_by <> old.registered_by
       or new.created_at <> old.created_at then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    new.updated_at := pg_catalog.now();
  elsif tg_table_name = 'pt_conflicts' then
    if new.claimant_partner_id <> old.claimant_partner_id or new.country <> old.country
       or new.company_key <> old.company_key or new.claimed_name <> old.claimed_name
       or new.claimed_tax_id is distinct from old.claimed_tax_id or new.created_at <> old.created_at
       or (old.prospect_id is not null and new.prospect_id is distinct from old.prospect_id) then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    if old.status <> 'aberto' then
      raise exception using errcode = '42501', message = 'pt_terminal_status';
    end if;
  elsif tg_table_name = 'pt_opportunities' then
    if new.reference <> old.reference or new.partner_id <> old.partner_id or new.prospect_id <> old.prospect_id
       or new.product <> old.product or new.currency <> old.currency or new.created_by <> old.created_by
       or new.created_at <> old.created_at then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    if old.stage in ('ganha', 'perdida', 'cancelada') then
      raise exception using errcode = '42501', message = 'pt_terminal_status';
    end if;
    new.updated_at := pg_catalog.now();
  elsif tg_table_name = 'pt_price_list' then
    if new.service_code <> old.service_code or new.currency <> old.currency or new.unit_price <> old.unit_price
       or new.version <> old.version or new.published_by <> old.published_by
       or new.published_at <> old.published_at or old.status <> 'publicado' then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
  elsif tg_table_name = 'pt_proposals' then
    if new.reference <> old.reference or new.opportunity_id <> old.opportunity_id
       or new.partner_id <> old.partner_id or new.currency <> old.currency or new.created_by <> old.created_by
       or new.created_at <> old.created_at then
      raise exception using errcode = '42501', message = 'pt_immutable_column';
    end if;
    if old.status in ('aprovada', 'recusada', 'cancelada') then
      raise exception using errcode = '42501', message = 'pt_terminal_status';
    end if;
    new.updated_at := pg_catalog.now();
  end if;
  return new;
end
$fn$;
revoke all on function private.pt_protect_row() from public, anon, authenticated, service_role;

do $protect$
declare
  t text;
begin
  foreach t in array array['pt_partners', 'pt_agreements', 'pt_prospects', 'pt_conflicts', 'pt_opportunities',
                           'pt_price_list', 'pt_proposals'] loop
    execute format('create trigger %I before update on private.%I
                      for each row execute function private.pt_protect_row()', t || '_protect', t);
  end loop;
end
$protect$;

-- Linhas: só se alteram enquanto a proposta está em rascunho.
create function private.pt_protect_line()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_status text;
begin
  select p.status into v_status from private.pt_proposals p
  where p.id = (case when tg_op = 'DELETE' then old.proposal_id else new.proposal_id end);
  if v_status is distinct from 'rascunho' then
    raise exception using errcode = '42501', message = 'pt_proposal_locked';
  end if;
  if tg_op = 'UPDATE' and (new.proposal_id <> old.proposal_id or new.partner_id <> old.partner_id
                           or new.service_code <> old.service_code) then
    raise exception using errcode = '42501', message = 'pt_immutable_column';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$fn$;
revoke all on function private.pt_protect_line() from public, anon, authenticated, service_role;
create trigger pt_proposal_lines_protect before insert or update or delete on private.pt_proposal_lines
  for each row execute function private.pt_protect_line();

-- RLS e privilégios: nada para PUBLIC e para os papéis da API.
do $rls$
declare
  t text;
begin
  foreach t in array array['pt_partners', 'pt_agreements', 'pt_prospects', 'pt_conflicts', 'pt_opportunities',
                           'pt_price_list', 'pt_proposals', 'pt_proposal_lines', 'pt_events',
                           'team_status_changes'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$rls$;
revoke all on sequence private.pt_opportunity_reference_seq from public, anon, authenticated, service_role;
revoke all on sequence private.pt_proposal_reference_seq from public, anon, authenticated, service_role;
revoke all on sequence private.pt_events_id_seq from public, anon, authenticated, service_role;
revoke all on sequence private.team_status_changes_id_seq from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Utilitários (SECURITY INVOKER, dono postgres; EXECUTE só para portal_definer)
-- -----------------------------------------------------------------------------

-- Chave de deduplicação: minúsculas, sem acentos nem pontuação («Alfa, Lda.» = «alfalda»).
create function private.pt_company_key(p_name text)
  returns text
  language sql
  immutable
  security invoker
  set search_path = ''
as $fn$
  select pg_catalog.regexp_replace(
           pg_catalog.translate(pg_catalog.lower(coalesce(p_name, '')),
                                'áàâãäåéèêëíìîïóòôõöúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn'),
           '[^a-z0-9]', '', 'g');
$fn$;

-- NIF/CNPJ normalizado: maiúsculas, só letras e algarismos (vazio → NULL).
create function private.pt_tax_key(p_tax text)
  returns text
  language sql
  immutable
  security invoker
  set search_path = ''
as $fn$
  select nullif(pg_catalog.regexp_replace(pg_catalog.upper(coalesce(p_tax, '')), '[^A-Z0-9]', '', 'g'), '');
$fn$;

create function private.pt_next_reference(p_kind text)
  returns text
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if p_kind = 'opportunity' then
    return 'OP-' || pg_catalog.to_char(pg_catalog.now(), 'YYYY') || '-'
        || pg_catalog.lpad(pg_catalog.nextval('private.pt_opportunity_reference_seq')::text, 6, '0');
  end if;
  return 'PP-' || pg_catalog.to_char(pg_catalog.now(), 'YYYY') || '-'
      || pg_catalog.lpad(pg_catalog.nextval('private.pt_proposal_reference_seq')::text, 6, '0');
end
$fn$;

do $utils$
declare
  f regprocedure;
begin
  foreach f in array array['private.pt_company_key(text)', 'private.pt_tax_key(text)',
                           'private.pt_next_reference(text)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to portal_definer', f);
  end loop;
end
$utils$;

-- -----------------------------------------------------------------------------
-- 3. Auxiliares de autorização (SECURITY DEFINER, dono portal_guard)
-- -----------------------------------------------------------------------------
grant select (id, user_id, status) on private.pt_partners to portal_guard;
grant select (country, company_key, tax_id, status) on private.pt_prospects to portal_guard;
create policy portal_guard_read on private.pt_partners as permissive for select to portal_guard using (true);
create policy portal_guard_read on private.pt_prospects as permissive for select to portal_guard using (true);

grant create on schema private to portal_guard;
set role portal_guard;

-- Pessoal comercial: admin ou papel granular commercial_admin (ambos exigem staff aal2).
create function private.pt_is_commercial()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.is_admin() or private.has_role('commercial_admin');
$fn$;

-- Titular do registo de parceiro (qualquer estado): perfil cliente activo da própria sessão.
create function private.pt_owns_partner(p_partner_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select p_partner_id is not null
     and exists (
       select 1
       from private.pt_partners pt
       join public.profiles p on p.id = pt.user_id
       where pt.id = p_partner_id
         and pt.user_id = private.jwt_sub()
         and p.kind = 'cliente'
         and p.status = 'activo');
$fn$;

-- Parceiro ACTIVO da sessão: titular, estado activo e papel `partner` activo (âmbito parceiro).
create function private.pt_is_active_partner(p_partner_id uuid)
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

-- A sessão é um parceiro activo (sem indicar o registo).
create function private.pt_is_partner()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.pt_is_active_partner(
    (select pt.id from private.pt_partners pt where pt.user_id = private.jwt_sub()));
$fn$;

-- Dados comerciais de um parceiro: o próprio parceiro activo ou o pessoal comercial.
create function private.pt_can_view(p_partner_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.pt_is_commercial() or private.pt_is_active_partner(p_partner_id);
$fn$;

-- Deduplicação entre carteiras: existe prospecto activo com a mesma chave ou NIF/CNPJ no mesmo
-- país? Só boolean: nunca revela o detentor nem o prospecto (a RPC trata o caso do próprio).
create function private.pt_prospect_taken(p_country text, p_key text, p_tax text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1
    from private.pt_prospects pr
    where pr.status = 'activo'
      and pr.country = p_country
      and (pr.company_key = p_key or (p_tax is not null and pr.tax_id = p_tax)));
$fn$;

revoke all on function private.pt_is_commercial() from public, anon, authenticated, service_role;
revoke all on function private.pt_owns_partner(uuid) from public, anon, authenticated, service_role;
revoke all on function private.pt_is_active_partner(uuid) from public, anon, authenticated, service_role;
revoke all on function private.pt_is_partner() from public, anon, authenticated, service_role;
revoke all on function private.pt_can_view(uuid) from public, anon, authenticated, service_role;
revoke all on function private.pt_prospect_taken(text, text, text) from public, anon, authenticated, service_role;
grant execute on function private.pt_is_commercial() to portal_definer;
grant execute on function private.pt_owns_partner(uuid) to portal_definer;
grant execute on function private.pt_is_active_partner(uuid) to portal_definer;
grant execute on function private.pt_is_partner() to portal_definer;
grant execute on function private.pt_can_view(uuid) to portal_definer;
grant execute on function private.pt_prospect_taken(text, text, text) to portal_definer;

reset role;
revoke create on schema private from portal_guard;

-- -----------------------------------------------------------------------------
-- 4. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------
grant usage on sequence private.pt_opportunity_reference_seq to portal_definer;
grant usage on sequence private.pt_proposal_reference_seq to portal_definer;

grant select on private.pt_partners to portal_definer;
grant insert (id, user_id, display_name, country, sector, presentation) on private.pt_partners to portal_definer;
grant update (display_name, country, sector, presentation, status, status_reason, applied_at, decided_at,
              decided_by, ceased_at, ceased_by, version)
  on private.pt_partners to portal_definer;
create policy portal_definer_select on private.pt_partners
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.pt_owns_partner(id));
create policy portal_definer_insert on private.pt_partners
  as permissive for insert to portal_definer
  with check (user_id = private.jwt_sub() and status = 'pendente');
create policy portal_definer_update on private.pt_partners
  as permissive for update to portal_definer
  using (private.pt_is_commercial() or private.pt_owns_partner(id))
  with check (private.pt_is_commercial() or (private.pt_owns_partner(id) and status = 'pendente'));

grant select on private.pt_agreements to portal_definer;
grant insert (id, partner_id, kind, version_label, reference, valid_from, valid_until, registered_by)
  on private.pt_agreements to portal_definer;
grant update (status, decided_by, decided_at, decision_reason, signature_confirmed_by, signature_confirmed_at,
              revoked_by, revoked_at, revoke_reason)
  on private.pt_agreements to portal_definer;
create policy portal_definer_select on private.pt_agreements
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.pt_owns_partner(partner_id));
create policy portal_definer_insert on private.pt_agreements
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and registered_by = private.jwt_sub());
create policy portal_definer_update on private.pt_agreements
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.pt_prospects to portal_definer;
grant insert (id, partner_id, company_name, company_key, country, tax_id, registered_by)
  on private.pt_prospects to portal_definer;
grant update (partner_id, status, released_at, version) on private.pt_prospects to portal_definer;
create policy portal_definer_select on private.pt_prospects
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pt_prospects
  as permissive for insert to portal_definer
  with check (registered_by = private.jwt_sub()
              and (private.pt_is_active_partner(partner_id) or private.pt_is_commercial()));
create policy portal_definer_update on private.pt_prospects
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.pt_conflicts to portal_definer;
grant insert (id, claimant_partner_id, country, company_key, claimed_name, claimed_tax_id)
  on private.pt_conflicts to portal_definer;
grant update (status, prospect_id, decided_by, decided_at, decision_reason) on private.pt_conflicts to portal_definer;
create policy portal_definer_select on private.pt_conflicts
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.pt_is_active_partner(claimant_partner_id));
create policy portal_definer_insert on private.pt_conflicts
  as permissive for insert to portal_definer
  with check (private.pt_is_active_partner(claimant_partner_id));
create policy portal_definer_update on private.pt_conflicts
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial() and decided_by = private.jwt_sub());

grant select on private.pt_opportunities to portal_definer;
grant insert (id, reference, partner_id, prospect_id, product, title, currency, estimated_value, created_by)
  on private.pt_opportunities to portal_definer;
grant update (title, estimated_value, stage, close_reason, closed_at, version) on private.pt_opportunities to portal_definer;
create policy portal_definer_select on private.pt_opportunities
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pt_opportunities
  as permissive for insert to portal_definer
  with check (private.pt_is_active_partner(partner_id) and created_by = private.jwt_sub());
create policy portal_definer_update on private.pt_opportunities
  as permissive for update to portal_definer
  using (private.pt_can_view(partner_id)) with check (private.pt_can_view(partner_id));

grant select on private.pt_price_list to portal_definer;
grant insert (id, service_code, currency, unit_price, version, published_by) on private.pt_price_list to portal_definer;
grant update (status, superseded_at) on private.pt_price_list to portal_definer;
create policy portal_definer_select on private.pt_price_list
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.pt_is_partner());
create policy portal_definer_insert on private.pt_price_list
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and published_by = private.jwt_sub());
create policy portal_definer_update on private.pt_price_list
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.pt_proposals to portal_definer;
grant insert (id, reference, opportunity_id, partner_id, currency, created_by) on private.pt_proposals to portal_definer;
grant update (status, total, version, submitted_at, decided_by, decided_at, decision_reason, cancelled_at,
              cancel_reason)
  on private.pt_proposals to portal_definer;
create policy portal_definer_select on private.pt_proposals
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pt_proposals
  as permissive for insert to portal_definer
  with check (private.pt_is_active_partner(partner_id) and created_by = private.jwt_sub());
create policy portal_definer_update on private.pt_proposals
  as permissive for update to portal_definer
  using (private.pt_can_view(partner_id)) with check (private.pt_can_view(partner_id));

grant select, delete on private.pt_proposal_lines to portal_definer;
grant insert (proposal_id, partner_id, service_code, price_id, quantity, unit_price, line_total)
  on private.pt_proposal_lines to portal_definer;
grant update (price_id, quantity, unit_price, line_total) on private.pt_proposal_lines to portal_definer;
create policy portal_definer_select on private.pt_proposal_lines
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pt_proposal_lines
  as permissive for insert to portal_definer with check (private.pt_is_active_partner(partner_id));
create policy portal_definer_update on private.pt_proposal_lines
  as permissive for update to portal_definer
  using (private.pt_is_active_partner(partner_id)) with check (private.pt_is_active_partner(partner_id));
create policy portal_definer_delete on private.pt_proposal_lines
  as permissive for delete to portal_definer using (private.pt_is_active_partner(partner_id));

grant select on private.pt_events to portal_definer;
grant insert (partner_id, entity, entity_id, kind, from_status, to_status, reason, actor_id, actor_role)
  on private.pt_events to portal_definer;
create policy portal_definer_select on private.pt_events
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.pt_owns_partner(partner_id));
create policy portal_definer_insert on private.pt_events
  as permissive for insert to portal_definer
  with check (actor_id = private.jwt_sub()
              and ((actor_role = 'comercial' and private.pt_is_commercial())
                   or (actor_role = 'parceiro' and private.pt_owns_partner(partner_id))));

grant select on private.team_status_changes to portal_definer;
grant insert (team_id, active, reason, changed_by) on private.team_status_changes to portal_definer;
create policy portal_definer_select on private.team_status_changes
  as permissive for select to portal_definer using (private.is_admin());
create policy portal_definer_insert on private.team_status_changes
  as permissive for insert to portal_definer
  with check (private.is_admin() and changed_by = private.jwt_sub());

-- Papel `partner` (âmbito parceiro, M5): concedido e revogado só pelo fluxo comercial da M7.
create policy portal_definer_select_pt on private.role_assignments
  as permissive for select to portal_definer
  using (role_code = 'partner' and private.pt_is_commercial());
create policy portal_definer_insert_pt on private.role_assignments
  as permissive for insert to portal_definer
  with check (role_code = 'partner' and team_id is null and private.pt_is_commercial()
              and granted_by = private.jwt_sub() and user_id <> private.jwt_sub());
create policy portal_definer_update_pt on private.role_assignments
  as permissive for update to portal_definer
  using (role_code = 'partner' and private.pt_is_commercial() and user_id <> private.jwt_sub())
  with check (role_code = 'partner' and private.pt_is_commercial() and user_id <> private.jwt_sub()
              and revoked_by = private.jwt_sub());

-- -----------------------------------------------------------------------------
-- 5. Funções internas (SECURITY INVOKER; dono final portal_definer; sem EXECUTE para a API)
-- -----------------------------------------------------------------------------

-- Parceiro activo da sessão (cliente activo + registo activo + papel `partner`); senão PT404.
create function private.pt_require_partner()
  returns uuid
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  v_id  uuid;
begin
  select pt.id into v_id from private.pt_partners pt where pt.user_id = v_uid;
  if v_id is null or not private.pt_is_active_partner(v_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return v_id;
end
$fn$;

-- Pessoal comercial (admin ou commercial_admin, aal2); senão PT404 neutro.
create function private.pt_require_commercial()
  returns uuid
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if not private.pt_is_commercial() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return v_uid;
end
$fn$;

create function private.pt_add_event(
  p_partner_id uuid, p_entity text, p_entity_id uuid, p_kind text, p_from text, p_to text, p_reason text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  insert into private.pt_events (partner_id, entity, entity_id, kind, from_status, to_status, reason, actor_id, actor_role)
  values (p_partner_id, p_entity, p_entity_id, p_kind, p_from, p_to, p_reason, private.jwt_sub(),
          case when private.pt_is_commercial() then 'comercial' else 'parceiro' end);
end
$fn$;

-- Acordo vigente: aprovado, assinatura confirmada e dentro do período de vigência.
create function private.pt_agreement_valid(p_partner_id uuid, p_kind text)
  returns boolean
  language sql
  stable
  security invoker
  set search_path = ''
as $fn$
  select exists (
    select 1 from private.pt_agreements a
    where a.partner_id = p_partner_id
      and a.kind = p_kind
      and a.status = 'aprovado'
      and a.signature_confirmed_at is not null
      and a.valid_from <= current_date
      and (a.valid_until is null or a.valid_until >= current_date));
$fn$;

-- Cancela as oportunidades abertas (e as suas propostas activas) de um parceiro, opcionalmente
-- só de um prospecto. Devolve o número de oportunidades canceladas.
create function private.pt_cancel_open_work(p_partner_id uuid, p_prospect_id uuid, p_reason text)
  returns integer
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_opp record;
  v_n   integer := 0;
begin
  for v_opp in
    select o.id, o.stage
    from private.pt_opportunities o
    where o.partner_id = p_partner_id
      and (p_prospect_id is null or o.prospect_id = p_prospect_id)
      and o.stage in ('identificada', 'qualificada', 'em_negociacao')
    order by o.id
    for update
  loop
    update private.pt_proposals
       set status = 'cancelada', cancelled_at = pg_catalog.now(), cancel_reason = p_reason, version = version + 1
     where opportunity_id = v_opp.id and status in ('rascunho', 'submetida');
    update private.pt_opportunities
       set stage = 'cancelada', closed_at = pg_catalog.now(), close_reason = p_reason, version = version + 1
     where id = v_opp.id;
    perform private.pt_add_event(p_partner_id, 'opportunity', v_opp.id, 'opportunity_cancelled',
                                 v_opp.stage, 'cancelada', p_reason);
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$fn$;

-- Prospecto activo que corresponde à chave de um conflito (NIF/CNPJ primeiro); só para o pessoal
-- comercial (a RLS esconde os prospectos de outras carteiras a qualquer parceiro).
create function private.pt_conflict_target(c private.pt_conflicts)
  returns private.pt_prospects
  language sql
  stable
  security invoker
  set search_path = ''
as $fn$
  select p.*
  from private.pt_prospects p
  where (c.prospect_id is not null and p.id = c.prospect_id)
     or (c.prospect_id is null and p.status = 'activo' and p.country = c.country
         and (p.company_key = c.company_key or (c.claimed_tax_id is not null and p.tax_id = c.claimed_tax_id)))
  order by (p.tax_id is not distinct from c.claimed_tax_id) desc, p.id
  limit 1;
$fn$;

create function private.pt_recalc_proposal(p_proposal_id uuid)
  returns numeric
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_total numeric(18, 2);
begin
  select coalesce(sum(l.line_total), 0) into v_total
  from private.pt_proposal_lines l where l.proposal_id = p_proposal_id;
  update private.pt_proposals set total = v_total, version = version + 1 where id = p_proposal_id;
  return v_total;
end
$fn$;

-- Todas as linhas usam a versão de preço ainda publicada?
create function private.pt_prices_current(p_proposal_id uuid)
  returns boolean
  language sql
  stable
  security invoker
  set search_path = ''
as $fn$
  select not exists (
    select 1
    from private.pt_proposal_lines l
    join private.pt_price_list pl on pl.id = l.price_id
    where l.proposal_id = p_proposal_id and pl.status <> 'publicado');
$fn$;

-- -----------------------------------------------------------------------------
-- 6. RPCs — parceiro (PP01–PP04; perfil cliente; o estado e o papel são verificados em cada chamada)
-- -----------------------------------------------------------------------------

-- Estado do próprio registo e indicadores (null sem registo).
create function public.pt_my_partner()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v        private.pt_partners;
  v_active boolean;
begin
  select * into v from private.pt_partners pt where pt.user_id = v_uid;
  if not found then
    return null;
  end if;
  v_active := private.pt_is_active_partner(v.id);
  return pg_catalog.jsonb_build_object(
    'id', v.id, 'display_name', v.display_name, 'country', v.country, 'sector', v.sector,
    'status', v.status, 'active', v_active,
    'status_reason', case when v.status in ('recusado', 'suspenso', 'cessado') then v.status_reason end,
    'applied_at', v.applied_at, 'decided_at', v.decided_at, 'ceased_at', v.ceased_at,
    'nda_valid', private.pt_agreement_valid(v.id, 'nda'),
    'contract_valid', private.pt_agreement_valid(v.id, 'contrato'),
    'counts', case when v_active then pg_catalog.jsonb_build_object(
      'prospects', (select count(*) from private.pt_prospects p where p.partner_id = v.id and p.status = 'activo'),
      'open_opportunities', (select count(*) from private.pt_opportunities o
                             where o.partner_id = v.id and o.stage in ('identificada', 'qualificada', 'em_negociacao')),
      'negotiating', (select count(*) from private.pt_opportunities o
                      where o.partner_id = v.id and o.stage = 'em_negociacao'),
      'pending_proposals', (select count(*) from private.pt_proposals p
                            where p.partner_id = v.id and p.status = 'submetida'),
      'approved_proposals', (select count(*) from private.pt_proposals p
                             where p.partner_id = v.id and p.status = 'aprovada'),
      'won', (select count(*) from private.pt_opportunities o where o.partner_id = v.id and o.stage = 'ganha')) end,
    'claims', case when v_active then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', c.id, 'claimed_name', c.claimed_name, 'status', c.status,
               'created_at', c.created_at, 'decided_at', c.decided_at) order by c.created_at desc)
      from private.pt_conflicts c where c.claimant_partner_id = v.id), '[]'::jsonb) end);
end
$fn$;

-- PP01: candidatura (ou nova candidatura depois de recusa). Conta individual.
create function public.pt_apply(p_display_name text, p_country text, p_sector text, p_presentation text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_name   text := pg_catalog.btrim(coalesce(p_display_name, ''));
  v_sector text := nullif(pg_catalog.btrim(coalesce(p_sector, '')), '');
  v_pres   text := nullif(pg_catalog.btrim(coalesce(p_presentation, '')), '');
  v        private.pt_partners;
  v_id     uuid := pg_catalog.gen_random_uuid();
begin
  if pg_catalog.char_length(v_name) not between 3 and 120 then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if p_country is null or p_country not in ('AO', 'BR') then
    raise exception using errcode = '22023', message = 'invalid_country';
  end if;
  if v_sector is not null and pg_catalog.char_length(v_sector) not between 2 and 80 then
    raise exception using errcode = '22023', message = 'invalid_sector';
  end if;
  if v_pres is not null and pg_catalog.char_length(v_pres) not between 10 and 1000 then
    raise exception using errcode = '22023', message = 'invalid_presentation';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_apply:' || v_uid::text));
  select * into v from private.pt_partners pt where pt.user_id = v_uid for update;
  if found then
    if v.status <> 'recusado' then
      raise exception using errcode = 'PT409', message = 'already_partner';
    end if;
    if v.decided_at > pg_catalog.now() - interval '24 hours' then
      raise exception using errcode = 'PT429', message = 'reapply_too_soon';
    end if;
    update private.pt_partners
       set display_name = v_name, country = p_country, sector = v_sector, presentation = v_pres,
           status = 'pendente', status_reason = null, applied_at = pg_catalog.now(), decided_at = null,
           decided_by = null, version = version + 1
     where id = v.id;
    perform private.pt_add_event(v.id, 'partner', v.id, 'partner_reapplied', 'recusado', 'pendente', null);
    perform private.write_audit('partner_reapplied', 'partner', v.id::text, null,
                                pg_catalog.jsonb_build_object('country', p_country));
    return v.id;
  end if;

  insert into private.pt_partners (id, user_id, display_name, country, sector, presentation)
  values (v_id, v_uid, v_name, p_country, v_sector, v_pres);
  perform private.pt_add_event(v_id, 'partner', v_id, 'partner_applied', null, 'pendente', null);
  perform private.write_audit('partner_applied', 'partner', v_id::text, null,
                              pg_catalog.jsonb_build_object('country', p_country));
  return v_id;
end
$fn$;

-- PP02: NDA e contratos do próprio parceiro (metadados; pendente, activo ou suspenso).
create function public.pt_my_agreements()
  returns table (id uuid, kind text, version_label text, reference text, valid_from date, valid_until date,
                 status text, signature_confirmed boolean, decided_at timestamptz, in_force boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  v_pid uuid;
begin
  select pt.id into v_pid from private.pt_partners pt
  where pt.user_id = v_uid and pt.status in ('pendente', 'activo', 'suspenso');
  if v_pid is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select a.id, a.kind, a.version_label, a.reference, a.valid_from, a.valid_until, a.status,
           a.signature_confirmed_at is not null, a.decided_at,
           (a.status = 'aprovado' and a.valid_from <= current_date
            and (a.valid_until is null or a.valid_until >= current_date))
    from private.pt_agreements a
    where a.partner_id = v_pid
    order by a.kind, a.registered_at desc;
end
$fn$;

-- PP04: preçário oficial em vigor (só leitura; parceiro activo ou pessoal comercial).
create function public.pt_price_list()
  returns table (price_id uuid, service_code text, product text, service_name text, unit text, currency text,
                 unit_price numeric, version integer, published_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if not (private.pt_is_commercial() or private.pt_is_partner()) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select pl.id, pl.service_code, s.product, s.name, s.unit, pl.currency, pl.unit_price, pl.version, pl.published_at
    from private.pt_price_list pl
    join private.service_catalog s on s.code = pl.service_code
    where pl.status = 'publicado' and s.active
    order by s.sort_order, s.code, pl.currency;
end
$fn$;

-- PP03: carteira atribuída (só prospectos activos do próprio).
create function public.pt_my_prospects()
  returns table (id uuid, company_name text, country text, tax_id text, created_at timestamptz,
                 open_opportunities bigint)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  return query
    select p.id, p.company_name, p.country, p.tax_id, p.created_at,
           (select count(*) from private.pt_opportunities o
            where o.prospect_id = p.id and o.partner_id = v_pid
              and o.stage in ('identificada', 'qualificada', 'em_negociacao'))
    from private.pt_prospects p
    where p.partner_id = v_pid and p.status = 'activo'
    order by p.company_name;
end
$fn$;

-- PP03: registo de prospecto com deduplicação. Duplicado de OUTRA carteira → conflito registado
-- (o detentor nunca é revelado); duplicado da própria → devolve o existente.
create function public.pt_register_prospect(p_company_name text, p_country text, p_tax_id text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid    uuid := private.pt_require_partner();
  v_uid    uuid := private.jwt_sub();
  v_name   text := pg_catalog.btrim(coalesce(p_company_name, ''));
  v_key    text;
  v_tax    text := private.pt_tax_key(p_tax_id);
  v_own    uuid;
  v_id     uuid := pg_catalog.gen_random_uuid();
  v_open   uuid;
begin
  if pg_catalog.char_length(v_name) not between 2 and 160 then
    raise exception using errcode = '22023', message = 'invalid_company';
  end if;
  v_key := private.pt_company_key(v_name);
  if pg_catalog.char_length(v_key) not between 2 and 160 then
    raise exception using errcode = '22023', message = 'invalid_company';
  end if;
  if p_country is null or p_country not in ('AO', 'BR') then
    raise exception using errcode = '22023', message = 'invalid_country';
  end if;
  if v_tax is not null and v_tax !~ '^[A-Z0-9]{5,20}$' then
    raise exception using errcode = '22023', message = 'invalid_tax_id';
  end if;
  if (select count(*) from private.pt_prospects p
      where p.registered_by = v_uid and p.created_at > pg_catalog.now() - interval '1 hour')
     + (select count(*) from private.pt_conflicts c
        where c.claimant_partner_id = v_pid and c.created_at > pg_catalog.now() - interval '1 hour') >= 30 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;

  -- Serialização global da deduplicação (sem corridas entre carteiras).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_prospect'));
  -- Duplicado na própria carteira: devolve o existente (visível pela RLS só ao titular).
  select p.id into v_own from private.pt_prospects p
  where p.partner_id = v_pid and p.status = 'activo' and p.country = p_country
    and (p.company_key = v_key or (v_tax is not null and p.tax_id = v_tax))
  order by (p.tax_id is not distinct from v_tax) desc, p.id
  limit 1;
  if v_own is not null then
    return pg_catalog.jsonb_build_object('result', 'existente', 'id', v_own);
  end if;
  if private.pt_prospect_taken(p_country, v_key, v_tax) then
    select c.id into v_open from private.pt_conflicts c
    where c.claimant_partner_id = v_pid and c.country = p_country and c.company_key = v_key and c.status = 'aberto';
    if v_open is not null then
      return pg_catalog.jsonb_build_object('result', 'conflito', 'id', v_open);
    end if;
    insert into private.pt_conflicts (id, claimant_partner_id, country, company_key, claimed_name, claimed_tax_id)
    values (v_id, v_pid, p_country, v_key, v_name, v_tax);
    perform private.pt_add_event(v_pid, 'conflict', v_id, 'conflict_opened', null, 'aberto', null);
    perform private.write_audit('pt_conflict_opened', 'pt_conflict', v_id::text, null,
                                pg_catalog.jsonb_build_object('claimant_partner_id', v_pid, 'country', p_country));
    return pg_catalog.jsonb_build_object('result', 'conflito', 'id', v_id);
  end if;

  insert into private.pt_prospects (id, partner_id, company_name, company_key, country, tax_id, registered_by)
  values (v_id, v_pid, v_name, v_key, p_country, v_tax, v_uid);
  perform private.pt_add_event(v_pid, 'prospect', v_id, 'prospect_registered', null, 'activo', null);
  perform private.write_audit('pt_prospect_registered', 'pt_prospect', v_id::text, null,
                              pg_catalog.jsonb_build_object('partner_id', v_pid, 'country', p_country));
  return pg_catalog.jsonb_build_object('result', 'registado', 'id', v_id);
end
$fn$;

create function public.pt_my_opportunities()
  returns table (id uuid, reference text, prospect_id uuid, company_name text, product text, title text,
                 currency text, estimated_value numeric, stage text, version integer, updated_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  return query
    select o.id, o.reference, o.prospect_id, p.company_name, o.product, o.title, o.currency, o.estimated_value,
           o.stage, o.version, o.updated_at
    from private.pt_opportunities o
    left join private.pt_prospects p on p.id = o.prospect_id
    where o.partner_id = v_pid
    order by (o.stage in ('identificada', 'qualificada', 'em_negociacao')) desc, o.updated_at desc;
end
$fn$;

-- PP03: oportunidade só na carteira própria, com NDA vigente; uma aberta por prospecto e produto.
create function public.pt_create_opportunity(
  p_prospect_id uuid, p_product text, p_title text, p_estimated_value numeric)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid    uuid := private.pt_require_partner();
  v_uid    uuid := private.jwt_sub();
  v_title  text := pg_catalog.btrim(coalesce(p_title, ''));
  v_pros   record;
  v_id     uuid := pg_catalog.gen_random_uuid();
  v_ref    text;
begin
  select p.id, p.country into v_pros from private.pt_prospects p
  where p.id = p_prospect_id and p.partner_id = v_pid and p.status = 'activo';
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if pg_catalog.char_length(v_title) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_estimated_value is not null and (p_estimated_value < 0 or p_estimated_value > 99999999999999.99) then
    raise exception using errcode = '22023', message = 'invalid_value';
  end if;
  if not private.pt_agreement_valid(v_pid, 'nda') then
    raise exception using errcode = 'PT422', message = 'nda_required';
  end if;
  if (select count(*) from private.pt_opportunities o
      where o.created_by = v_uid and o.created_at > pg_catalog.now() - interval '1 hour') >= 20 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_opportunity:' || p_prospect_id::text));
  if exists (select 1 from private.pt_opportunities o
             where o.prospect_id = p_prospect_id and o.product = p_product
               and o.stage in ('identificada', 'qualificada', 'em_negociacao')) then
    raise exception using errcode = 'PT409', message = 'opportunity_exists';
  end if;
  v_ref := private.pt_next_reference('opportunity');
  insert into private.pt_opportunities (id, reference, partner_id, prospect_id, product, title, currency,
                                        estimated_value, created_by)
  values (v_id, v_ref, v_pid, p_prospect_id, p_product, v_title,
          case when v_pros.country = 'AO' then 'AOA' else 'BRL' end, p_estimated_value, v_uid);
  perform private.pt_add_event(v_pid, 'opportunity', v_id, 'opportunity_created', null, 'identificada', null);
  perform private.write_audit('pt_opportunity_created', 'pt_opportunity', v_id::text, null,
                              pg_catalog.jsonb_build_object('reference', v_ref, 'partner_id', v_pid,
                                                            'product', p_product));
  return v_id;
end
$fn$;

-- Detalhe de uma oportunidade (parceiro activo titular ou pessoal comercial).
create function public.pt_opportunity(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid        uuid := private.require_user();
  o            private.pt_opportunities;
  v_owner      boolean;
  v_commercial boolean := private.pt_is_commercial();
  v_open       boolean;
  v_active     boolean;
begin
  select * into o from private.pt_opportunities x where x.id = p_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  v_owner := private.pt_is_active_partner(o.partner_id);
  v_open := o.stage in ('identificada', 'qualificada', 'em_negociacao');
  v_active := exists (select 1 from private.pt_proposals p
                      where p.opportunity_id = o.id and p.status in ('rascunho', 'submetida'));
  return pg_catalog.jsonb_build_object(
    'id', o.id, 'reference', o.reference, 'title', o.title, 'product', o.product, 'currency', o.currency,
    'estimated_value', o.estimated_value, 'stage', o.stage, 'close_reason', o.close_reason,
    'closed_at', o.closed_at, 'version', o.version, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'prospect', (select pg_catalog.jsonb_build_object('id', p.id, 'company_name', p.company_name,
                                                      'country', p.country, 'tax_id', p.tax_id)
                 from private.pt_prospects p where p.id = o.prospect_id),
    'partner_name', case when v_commercial then
                      (select pt.display_name from private.pt_partners pt where pt.id = o.partner_id) end,
    'is_owner', v_owner,
    'can_advance', v_owner and o.stage in ('identificada', 'qualificada'),
    'next_stage', case o.stage when 'identificada' then 'qualificada' when 'qualificada' then 'em_negociacao' end,
    'can_close', v_owner and v_open,
    'can_win', v_owner and o.stage = 'em_negociacao'
               and exists (select 1 from private.pt_proposals p where p.opportunity_id = o.id and p.status = 'aprovada'),
    'can_propose', v_owner and o.stage in ('qualificada', 'em_negociacao') and not v_active
                   and private.pt_agreement_valid(o.partner_id, 'contrato'),
    'proposals', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', p.id, 'reference', p.reference, 'status', p.status, 'total', p.total,
               'currency', p.currency, 'created_at', p.created_at, 'submitted_at', p.submitted_at,
               'decided_at', p.decided_at) order by p.created_at desc)
      from private.pt_proposals p where p.opportunity_id = o.id), '[]'::jsonb),
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'kind', e.kind, 'from', e.from_status, 'to', e.to_status, 'actor_role', e.actor_role,
               'created_at', e.created_at) order by e.id)
      from private.pt_events e where e.entity = 'opportunity' and e.entity_id = o.id), '[]'::jsonb));
end
$fn$;

-- PP03: transições da oportunidade pelo parceiro titular (versão optimista).
create function public.pt_set_opportunity_stage(p_id uuid, p_to text, p_reason text, p_expected_version integer)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid    uuid := private.pt_require_partner();
  o        private.pt_opportunities;
  v_reason text;
begin
  select * into o from private.pt_opportunities x where x.id = p_id and x.partner_id = v_pid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and o.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if o.stage in ('ganha', 'perdida', 'cancelada') then
    raise exception using errcode = 'PT422', message = 'opportunity_closed';
  end if;
  if p_to is null or p_to not in ('qualificada', 'em_negociacao', 'ganha', 'perdida', 'cancelada') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  v_reason := private.sd_reason(p_reason, p_to in ('perdida', 'cancelada'));
  if not ((o.stage = 'identificada' and p_to = 'qualificada')
          or (o.stage = 'qualificada' and p_to = 'em_negociacao')
          or (o.stage = 'em_negociacao' and p_to = 'ganha')
          or p_to in ('perdida', 'cancelada')) then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  if p_to = 'ganha' and not exists (select 1 from private.pt_proposals p
                                    where p.opportunity_id = o.id and p.status = 'aprovada') then
    raise exception using errcode = 'PT422', message = 'approved_proposal_required';
  end if;
  if p_to in ('perdida', 'cancelada') then
    update private.pt_proposals
       set status = 'cancelada', cancelled_at = pg_catalog.now(), cancel_reason = v_reason, version = version + 1
     where opportunity_id = o.id and status in ('rascunho', 'submetida');
  end if;
  update private.pt_opportunities
     set stage = p_to, version = version + 1,
         closed_at = case when p_to in ('ganha', 'perdida', 'cancelada') then pg_catalog.now() end,
         close_reason = case when p_to in ('perdida', 'cancelada') then v_reason end
   where id = o.id;
  perform private.pt_add_event(v_pid, 'opportunity', o.id, 'opportunity_stage', o.stage, p_to, v_reason);
  perform private.write_audit('pt_opportunity_stage', 'pt_opportunity', o.id::text,
                              pg_catalog.jsonb_build_object('stage', o.stage),
                              pg_catalog.jsonb_build_object('stage', p_to));
end
$fn$;

-- PP04: nova proposta (rascunho) numa oportunidade qualificada, com contrato vigente.
create function public.pt_create_proposal(p_opportunity_id uuid)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
  v_uid uuid := private.jwt_sub();
  o     private.pt_opportunities;
  v_id  uuid := pg_catalog.gen_random_uuid();
  v_ref text;
begin
  select * into o from private.pt_opportunities x where x.id = p_opportunity_id and x.partner_id = v_pid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if o.stage not in ('qualificada', 'em_negociacao') then
    raise exception using errcode = 'PT422', message = 'opportunity_not_ready';
  end if;
  if not private.pt_agreement_valid(v_pid, 'contrato') then
    raise exception using errcode = 'PT422', message = 'contract_required';
  end if;
  if exists (select 1 from private.pt_proposals p
             where p.opportunity_id = o.id and p.status in ('rascunho', 'submetida')) then
    raise exception using errcode = 'PT409', message = 'proposal_exists';
  end if;
  v_ref := private.pt_next_reference('proposal');
  insert into private.pt_proposals (id, reference, opportunity_id, partner_id, currency, created_by)
  values (v_id, v_ref, o.id, v_pid, o.currency, v_uid);
  perform private.pt_add_event(v_pid, 'proposal', v_id, 'proposal_created', null, 'rascunho', null);
  perform private.write_audit('pt_proposal_created', 'pt_proposal', v_id::text, null,
                              pg_catalog.jsonb_build_object('reference', v_ref, 'opportunity_id', o.id));
  return v_id;
end
$fn$;

-- PP04: linha da proposta ao preço OFICIAL em vigor (o parceiro nunca indica preços).
-- Quantidade 0 remove a linha.
create function public.pt_set_proposal_line(
  p_proposal_id uuid, p_service_code text, p_quantity integer, p_expected_version integer)
  returns numeric
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid     uuid := private.pt_require_partner();
  v         private.pt_proposals;
  v_product text;
  v_service record;
  v_price   record;
begin
  select * into v from private.pt_proposals p where p.id = p_proposal_id and p.partner_id = v_pid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if v.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'proposal_not_editable';
  end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 100000 then
    raise exception using errcode = '22023', message = 'invalid_quantity';
  end if;
  select s.code, s.product into v_service from private.service_catalog s
  where s.code = p_service_code and s.active;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;
  select o.product into v_product from private.pt_opportunities o where o.id = v.opportunity_id;
  if v_service.product <> v_product then
    raise exception using errcode = 'PT422', message = 'service_product_mismatch';
  end if;

  if p_quantity = 0 then
    delete from private.pt_proposal_lines l where l.proposal_id = v.id and l.service_code = p_service_code;
    if not found then
      raise exception using errcode = 'PT409', message = 'no_change';
    end if;
  else
    select pl.id, pl.unit_price into v_price from private.pt_price_list pl
    where pl.service_code = p_service_code and pl.currency = v.currency and pl.status = 'publicado';
    if not found then
      raise exception using errcode = 'PT422', message = 'price_unavailable';
    end if;
    if exists (select 1 from private.pt_proposal_lines l where l.proposal_id = v.id and l.service_code = p_service_code) then
      update private.pt_proposal_lines
         set price_id = v_price.id, quantity = p_quantity, unit_price = v_price.unit_price,
             line_total = v_price.unit_price * p_quantity
       where proposal_id = v.id and service_code = p_service_code;
    else
      if (select count(*) from private.pt_proposal_lines l where l.proposal_id = v.id) >= 50 then
        raise exception using errcode = 'PT422', message = 'too_many_lines';
      end if;
      insert into private.pt_proposal_lines (proposal_id, partner_id, service_code, price_id, quantity, unit_price,
                                             line_total)
      values (v.id, v_pid, p_service_code, v_price.id, p_quantity, v_price.unit_price,
              v_price.unit_price * p_quantity);
    end if;
  end if;
  return private.pt_recalc_proposal(v.id);
end
$fn$;

-- PP04: submissão para aprovação central (preços ainda em vigor, contrato vigente).
create function public.pt_submit_proposal(p_id uuid, p_expected_version integer)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
  v     private.pt_proposals;
  o     private.pt_opportunities;
begin
  select * into v from private.pt_proposals p where p.id = p_id and p.partner_id = v_pid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if v.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'proposal_not_editable';
  end if;
  if not exists (select 1 from private.pt_proposal_lines l where l.proposal_id = v.id) then
    raise exception using errcode = 'PT422', message = 'proposal_empty';
  end if;
  if not private.pt_prices_current(v.id) then
    raise exception using errcode = 'PT422', message = 'price_outdated';
  end if;
  if not private.pt_agreement_valid(v_pid, 'contrato') then
    raise exception using errcode = 'PT422', message = 'contract_required';
  end if;
  select * into o from private.pt_opportunities x where x.id = v.opportunity_id for update;
  if o.stage not in ('qualificada', 'em_negociacao') then
    raise exception using errcode = 'PT422', message = 'opportunity_not_ready';
  end if;
  update private.pt_proposals
     set status = 'submetida', submitted_at = pg_catalog.now(), version = version + 1
   where id = v.id;
  perform private.pt_add_event(v_pid, 'proposal', v.id, 'proposal_submitted', 'rascunho', 'submetida', null);
  if o.stage = 'qualificada' then
    update private.pt_opportunities set stage = 'em_negociacao', version = version + 1 where id = o.id;
    perform private.pt_add_event(v_pid, 'opportunity', o.id, 'opportunity_stage', 'qualificada', 'em_negociacao', null);
  end if;
  perform private.write_audit('pt_proposal_submitted', 'pt_proposal', v.id::text, null,
                              pg_catalog.jsonb_build_object('total', v.total, 'currency', v.currency));
end
$fn$;

create function public.pt_cancel_proposal(p_id uuid, p_reason text, p_expected_version integer)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid    uuid := private.pt_require_partner();
  v        private.pt_proposals;
  v_reason text;
begin
  select * into v from private.pt_proposals p where p.id = p_id and p.partner_id = v_pid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if v.status not in ('rascunho', 'submetida') then
    raise exception using errcode = 'PT422', message = 'proposal_closed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  update private.pt_proposals
     set status = 'cancelada', cancelled_at = pg_catalog.now(), cancel_reason = v_reason, version = version + 1
   where id = v.id;
  perform private.pt_add_event(v_pid, 'proposal', v.id, 'proposal_cancelled', v.status, 'cancelada', v_reason);
  perform private.write_audit('pt_proposal_cancelled', 'pt_proposal', v.id::text,
                              pg_catalog.jsonb_build_object('status', v.status),
                              pg_catalog.jsonb_build_object('status', 'cancelada'));
end
$fn$;

-- Detalhe de uma proposta com linhas (parceiro activo titular ou pessoal comercial).
create function public.pt_proposal(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid        uuid := private.require_user();
  v            private.pt_proposals;
  o            private.pt_opportunities;
  v_owner      boolean;
  v_commercial boolean := private.pt_is_commercial();
begin
  select * into v from private.pt_proposals p where p.id = p_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into o from private.pt_opportunities x where x.id = v.opportunity_id;
  v_owner := private.pt_is_active_partner(v.partner_id);
  return pg_catalog.jsonb_build_object(
    'id', v.id, 'reference', v.reference, 'status', v.status, 'currency', v.currency, 'total', v.total,
    'version', v.version, 'created_at', v.created_at, 'submitted_at', v.submitted_at,
    'decided_at', v.decided_at, 'decision_reason', v.decision_reason, 'cancel_reason', v.cancel_reason,
    'prices_current', private.pt_prices_current(v.id),
    'opportunity', pg_catalog.jsonb_build_object('id', o.id, 'reference', o.reference, 'title', o.title,
                                                 'product', o.product, 'stage', o.stage),
    'company_name', (select p.company_name from private.pt_prospects p where p.id = o.prospect_id),
    'partner_name', case when v_commercial then
                      (select pt.display_name from private.pt_partners pt where pt.id = v.partner_id) end,
    'is_owner', v_owner,
    'can_edit', v_owner and v.status = 'rascunho',
    'can_submit', v_owner and v.status = 'rascunho',
    'can_cancel', v_owner and v.status in ('rascunho', 'submetida'),
    'can_decide', v_commercial and v.status = 'submetida' and v.created_by <> v_uid,
    'lines', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'service_code', l.service_code, 'service_name', s.name, 'unit', s.unit, 'quantity', l.quantity,
               'unit_price', l.unit_price, 'line_total', l.line_total,
               'price_current', pl.status = 'publicado') order by s.sort_order, l.service_code)
      from private.pt_proposal_lines l
      join private.service_catalog s on s.code = l.service_code
      join private.pt_price_list pl on pl.id = l.price_id
      where l.proposal_id = v.id), '[]'::jsonb));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 7. RPCs — pessoal comercial (admin ou commercial_admin; aal2)
-- -----------------------------------------------------------------------------
create function public.pt_admin_partners(p_status text default null)
  returns table (id uuid, display_name text, country text, sector text, status text, applied_at timestamptz,
                 decided_at timestamptz, nda_valid boolean, contract_valid boolean, prospects bigint,
                 open_opportunities bigint, pending_proposals bigint, open_conflicts bigint, version integer)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('pendente', 'activo', 'recusado', 'suspenso', 'cessado') then
    raise exception using errcode = '22023', message = 'status_not_supported';
  end if;
  return query
    select pt.id, pt.display_name, pt.country, pt.sector, pt.status, pt.applied_at, pt.decided_at,
           private.pt_agreement_valid(pt.id, 'nda'), private.pt_agreement_valid(pt.id, 'contrato'),
           (select count(*) from private.pt_prospects p where p.partner_id = pt.id and p.status = 'activo'),
           (select count(*) from private.pt_opportunities o
            where o.partner_id = pt.id and o.stage in ('identificada', 'qualificada', 'em_negociacao')),
           (select count(*) from private.pt_proposals p where p.partner_id = pt.id and p.status = 'submetida'),
           (select count(*) from private.pt_conflicts c
            where c.status = 'aberto'
              and (c.claimant_partner_id = pt.id
                   or exists (select 1 from private.pt_prospects p
                              where p.partner_id = pt.id and p.status = 'activo' and p.country = c.country
                                and (p.company_key = c.company_key
                                     or (c.claimed_tax_id is not null and p.tax_id = c.claimed_tax_id))))),
           pt.version
    from private.pt_partners pt
    where p_status is null or pt.status = p_status
    order by (pt.status = 'pendente') desc, pt.applied_at desc;
end
$fn$;

-- Ficha completa do parceiro e histórico (PP08: nada se apaga).
create function public.pt_admin_partner(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  v     private.pt_partners;
begin
  select * into v from private.pt_partners pt where pt.id = p_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return pg_catalog.jsonb_build_object(
    'id', v.id, 'display_name', v.display_name, 'country', v.country, 'sector', v.sector,
    'presentation', v.presentation, 'status', v.status, 'status_reason', v.status_reason,
    'applied_at', v.applied_at, 'decided_at', v.decided_at, 'ceased_at', v.ceased_at, 'version', v.version,
    'contact_name', (select p.full_name from public.profiles p where p.id = v.user_id),
    'profile_active', exists (select 1 from public.profiles p
                              where p.id = v.user_id and p.kind = 'cliente' and p.status = 'activo'),
    'partner_role_active', exists (select 1 from private.role_assignments a
                                   where a.user_id = v.user_id and a.role_code = 'partner' and a.revoked_at is null),
    'nda_valid', private.pt_agreement_valid(v.id, 'nda'),
    'contract_valid', private.pt_agreement_valid(v.id, 'contrato'),
    'agreements', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', a.id, 'kind', a.kind, 'version_label', a.version_label, 'reference', a.reference,
               'valid_from', a.valid_from, 'valid_until', a.valid_until, 'status', a.status,
               'registered_at', a.registered_at, 'registered_by_self', a.registered_by = v_uid,
               'signature_confirmed', a.signature_confirmed_at is not null, 'decided_at', a.decided_at,
               'decision_reason', a.decision_reason, 'revoke_reason', a.revoke_reason)
             order by a.registered_at desc)
      from private.pt_agreements a where a.partner_id = v.id), '[]'::jsonb),
    'prospects', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', p.id, 'company_name', p.company_name, 'country', p.country, 'tax_id', p.tax_id,
               'status', p.status, 'created_at', p.created_at, 'released_at', p.released_at)
             order by p.status, p.company_name)
      from private.pt_prospects p where p.partner_id = v.id), '[]'::jsonb),
    'opportunities', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', o.id, 'reference', o.reference, 'title', o.title, 'product', o.product,
               'stage', o.stage, 'currency', o.currency, 'estimated_value', o.estimated_value,
               'updated_at', o.updated_at) order by o.updated_at desc)
      from private.pt_opportunities o where o.partner_id = v.id), '[]'::jsonb),
    'proposals', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', p.id, 'reference', p.reference, 'status', p.status, 'total', p.total,
               'currency', p.currency, 'submitted_at', p.submitted_at, 'decided_at', p.decided_at)
             order by p.created_at desc)
      from private.pt_proposals p where p.partner_id = v.id), '[]'::jsonb),
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'entity', e.entity, 'kind', e.kind, 'from', e.from_status, 'to', e.to_status,
               'reason', e.reason, 'actor_role', e.actor_role, 'created_at', e.created_at) order by e.id desc)
      from (select * from private.pt_events x where x.partner_id = v.id order by x.id desc limit 200) e),
      '[]'::jsonb));
end
$fn$;

-- PP01: aprovação central (NDA vigente obrigatório) ou recusa (motivo obrigatório).
create function public.pt_admin_decide_partner(p_id uuid, p_approve boolean, p_reason text, p_expected_version integer)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v        private.pt_partners;
  v_reason text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  select * into v from private.pt_partners pt where pt.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if p_approve is null then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  if v.status <> 'pendente' then
    raise exception using errcode = 'PT422', message = 'partner_not_pending';
  end if;
  if v.user_id = v_uid then
    raise exception using errcode = '42501', message = 'self_action_forbidden';
  end if;
  v_reason := private.sd_reason(p_reason, not p_approve);
  if p_approve then
    if not exists (select 1 from public.profiles p where p.id = v.user_id and p.kind = 'cliente' and p.status = 'activo') then
      raise exception using errcode = 'PT422', message = 'partner_inactive';
    end if;
    if not private.pt_agreement_valid(v.id, 'nda') then
      raise exception using errcode = 'PT422', message = 'nda_required';
    end if;
    if not exists (select 1 from private.role_assignments a
                   where a.user_id = v.user_id and a.role_code = 'partner' and a.revoked_at is null) then
      insert into private.role_assignments (user_id, role_code, team_id, reason, granted_by)
      values (v.user_id, 'partner', null, 'Aprovação de parceiro (KG-B04)', v_uid);
    end if;
    update private.pt_partners
       set status = 'activo', status_reason = v_reason, decided_at = pg_catalog.now(), decided_by = v_uid,
           version = version + 1
     where id = v.id;
    perform private.pt_add_event(v.id, 'partner', v.id, 'partner_approved', 'pendente', 'activo', v_reason);
    perform private.write_audit('partner_approved', 'partner', v.id::text,
                                pg_catalog.jsonb_build_object('status', 'pendente'),
                                pg_catalog.jsonb_build_object('status', 'activo'));
  else
    update private.pt_partners
       set status = 'recusado', status_reason = v_reason, decided_at = pg_catalog.now(), decided_by = v_uid,
           version = version + 1
     where id = v.id;
    perform private.pt_add_event(v.id, 'partner', v.id, 'partner_refused', 'pendente', 'recusado', v_reason);
    perform private.write_audit('partner_refused', 'partner', v.id::text,
                                pg_catalog.jsonb_build_object('status', 'pendente'),
                                pg_catalog.jsonb_build_object('status', 'recusado'));
  end if;
end
$fn$;

-- PP01/PP08: suspensão, reactivação e cessação (motivo obrigatório; cessação é terminal).
create function public.pt_admin_set_partner_status(p_id uuid, p_to text, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid       uuid := private.pt_require_commercial();
  v           private.pt_partners;
  v_reason    text;
  v_cancelled integer := 0;
  v_released  integer := 0;
  v_voided    integer := 0;
  v_revoked   integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  select * into v from private.pt_partners pt where pt.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if p_to is null or p_to not in ('suspenso', 'activo', 'cessado') then
    raise exception using errcode = '22023', message = 'status_not_supported';
  end if;
  if v.user_id = v_uid then
    raise exception using errcode = '42501', message = 'self_action_forbidden';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  if not ((p_to = 'suspenso' and v.status = 'activo')
          or (p_to = 'activo' and v.status = 'suspenso')
          or (p_to = 'cessado' and v.status in ('activo', 'suspenso'))) then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;

  if p_to = 'activo' then
    if not exists (select 1 from public.profiles p where p.id = v.user_id and p.kind = 'cliente' and p.status = 'activo') then
      raise exception using errcode = 'PT422', message = 'partner_inactive';
    end if;
    if not private.pt_agreement_valid(v.id, 'nda') then
      raise exception using errcode = 'PT422', message = 'nda_required';
    end if;
    if not exists (select 1 from private.role_assignments a
                   where a.user_id = v.user_id and a.role_code = 'partner' and a.revoked_at is null) then
      insert into private.role_assignments (user_id, role_code, team_id, reason, granted_by)
      values (v.user_id, 'partner', null, 'Reactivação de parceiro (KG-B04)', v_uid);
    end if;
    update private.pt_partners set status = 'activo', status_reason = v_reason, version = version + 1 where id = v.id;
  elsif p_to = 'suspenso' then
    update private.pt_partners set status = 'suspenso', status_reason = v_reason, version = version + 1 where id = v.id;
  else
    -- PP08: cessação. Trabalho aberto cancelado, carteira libertada, conflitos anulados,
    -- contrato revogado, papel `partner` revogado. O histórico mantém-se integralmente.
    v_cancelled := private.pt_cancel_open_work(v.id, null, 'Cessação do parceiro');
    update private.pt_conflicts c
       set status = 'anulado', decided_by = v_uid, decided_at = pg_catalog.now(),
           decision_reason = 'Cessação do parceiro'
     where c.status = 'aberto'
       and (c.claimant_partner_id = v.id
            or exists (select 1 from private.pt_prospects p
                       where p.partner_id = v.id and p.status = 'activo' and p.country = c.country
                         and (p.company_key = c.company_key
                              or (c.claimed_tax_id is not null and p.tax_id = c.claimed_tax_id))));
    get diagnostics v_voided = row_count;
    update private.pt_prospects
       set status = 'libertado', released_at = pg_catalog.now(), version = version + 1
     where partner_id = v.id and status = 'activo';
    get diagnostics v_released = row_count;
    update private.pt_agreements
       set status = 'revogado', revoked_by = v_uid, revoked_at = pg_catalog.now(),
           revoke_reason = 'Cessação do parceiro'
     where partner_id = v.id and kind = 'contrato' and status = 'aprovado';
    update private.role_assignments
       set revoked_at = pg_catalog.now(), revoked_by = v_uid, revoke_reason = 'Cessação do parceiro (KG-B04)'
     where user_id = v.user_id and role_code = 'partner' and revoked_at is null;
    get diagnostics v_revoked = row_count;
    update private.pt_partners
       set status = 'cessado', status_reason = v_reason, ceased_at = pg_catalog.now(), ceased_by = v_uid,
           version = version + 1
     where id = v.id;
  end if;

  perform private.pt_add_event(v.id, 'partner', v.id,
    case p_to when 'activo' then 'partner_reactivated' when 'suspenso' then 'partner_suspended'
              else 'partner_ceased' end, v.status, p_to, v_reason);
  perform private.write_audit(
    case p_to when 'activo' then 'partner_reactivated' when 'suspenso' then 'partner_suspended'
              else 'partner_ceased' end,
    'partner', v.id::text, pg_catalog.jsonb_build_object('status', v.status),
    pg_catalog.jsonb_build_object('status', p_to, 'opportunities_cancelled', v_cancelled,
                                  'prospects_released', v_released, 'conflicts_voided', v_voided,
                                  'role_revoked', v_revoked));
  return pg_catalog.jsonb_build_object('status', p_to, 'opportunities_cancelled', v_cancelled,
                                       'prospects_released', v_released, 'conflicts_voided', v_voided,
                                       'role_revoked', v_revoked > 0);
end
$fn$;

-- PP02: registo de NDA/contrato (só metadados; nunca ficheiros).
create function public.pt_admin_register_agreement(
  p_partner_id uuid, p_kind text, p_version_label text, p_reference text, p_valid_from date, p_valid_until date)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.pt_require_commercial();
  v_label   text := pg_catalog.btrim(coalesce(p_version_label, ''));
  v_ref     text := pg_catalog.btrim(coalesce(p_reference, ''));
  v_status  text;
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  select pt.status into v_status from private.pt_partners pt where pt.id = p_partner_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_status not in ('pendente', 'activo', 'suspenso') then
    raise exception using errcode = 'PT422', message = 'partner_inactive';
  end if;
  if p_kind is null or p_kind not in ('nda', 'contrato') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if v_label !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$' then
    raise exception using errcode = '22023', message = 'invalid_version_label';
  end if;
  if pg_catalog.char_length(v_ref) not between 3 and 80 then
    raise exception using errcode = '22023', message = 'invalid_reference';
  end if;
  if p_valid_from is null or (p_valid_until is not null and p_valid_until < p_valid_from) then
    raise exception using errcode = '22023', message = 'invalid_dates';
  end if;
  if exists (select 1 from private.pt_agreements a
             where a.partner_id = p_partner_id and a.kind = p_kind and a.status = 'registado') then
    raise exception using errcode = 'PT409', message = 'agreement_pending';
  end if;
  insert into private.pt_agreements (id, partner_id, kind, version_label, reference, valid_from, valid_until,
                                     registered_by)
  values (v_id, p_partner_id, p_kind, v_label, v_ref, p_valid_from, p_valid_until, v_uid);
  perform private.pt_add_event(p_partner_id, 'agreement', v_id, 'agreement_registered', null, 'registado', null);
  perform private.write_audit('pt_agreement_registered', 'pt_agreement', v_id::text, null,
                              pg_catalog.jsonb_build_object('partner_id', p_partner_id, 'kind', p_kind));
  return v_id;
end
$fn$;

-- PP02: decisão sobre o acordo por OUTRA pessoa; aprovação exige confirmação expressa da assinatura.
create function public.pt_admin_decide_agreement(
  p_id uuid, p_approve boolean, p_signature_confirmed boolean, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v        private.pt_agreements;
  v_reason text;
begin
  select * into v from private.pt_agreements a where a.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_approve is null then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  if v.status <> 'registado' then
    raise exception using errcode = 'PT422', message = 'agreement_decided';
  end if;
  if v.registered_by = v_uid then
    raise exception using errcode = 'PT422', message = 'self_review_forbidden';
  end if;
  v_reason := private.sd_reason(p_reason, not p_approve);
  if p_approve then
    if p_signature_confirmed is distinct from true then
      raise exception using errcode = 'PT422', message = 'signature_not_confirmed';
    end if;
    if v.valid_until is not null and v.valid_until < current_date then
      raise exception using errcode = 'PT422', message = 'agreement_expired';
    end if;
    update private.pt_agreements
       set status = 'substituido'
     where partner_id = v.partner_id and kind = v.kind and status = 'aprovado';
    update private.pt_agreements
       set status = 'aprovado', decided_by = v_uid, decided_at = pg_catalog.now(), decision_reason = v_reason,
           signature_confirmed_by = v_uid, signature_confirmed_at = pg_catalog.now()
     where id = v.id;
  else
    update private.pt_agreements
       set status = 'recusado', decided_by = v_uid, decided_at = pg_catalog.now(), decision_reason = v_reason
     where id = v.id;
  end if;
  perform private.pt_add_event(v.partner_id, 'agreement', v.id,
    case when p_approve then 'agreement_approved' else 'agreement_refused' end, 'registado',
    case when p_approve then 'aprovado' else 'recusado' end, v_reason);
  perform private.write_audit(case when p_approve then 'pt_agreement_approved' else 'pt_agreement_refused' end,
                              'pt_agreement', v.id::text, null,
                              pg_catalog.jsonb_build_object('partner_id', v.partner_id, 'kind', v.kind));
end
$fn$;

create function public.pt_admin_revoke_agreement(p_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v        private.pt_agreements;
  v_reason text;
begin
  select * into v from private.pt_agreements a where a.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.status <> 'aprovado' then
    raise exception using errcode = 'PT422', message = 'agreement_not_approved';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  update private.pt_agreements
     set status = 'revogado', revoked_by = v_uid, revoked_at = pg_catalog.now(), revoke_reason = v_reason
   where id = v.id;
  perform private.pt_add_event(v.partner_id, 'agreement', v.id, 'agreement_revoked', 'aprovado', 'revogado', v_reason);
  perform private.write_audit('pt_agreement_revoked', 'pt_agreement', v.id::text, null,
                              pg_catalog.jsonb_build_object('partner_id', v.partner_id, 'kind', v.kind));
end
$fn$;

-- PP03: conflitos comerciais (detentor e requerente visíveis só ao pessoal comercial).
create function public.pt_admin_conflicts(p_only_open boolean default true)
  returns table (id uuid, status text, created_at timestamptz, decided_at timestamptz, prospect_id uuid,
                 company_name text, country text, tax_id text, holder_partner_id uuid, holder_name text,
                 claimant_partner_id uuid, claimant_name text, claimed_name text, claimed_tax_id text,
                 holder_open_opportunities bigint, decision_reason text)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return query
    select c.id, c.status, c.created_at, c.decided_at, p.id, p.company_name, c.country, p.tax_id,
           h.id, h.display_name, cl.id, cl.display_name, c.claimed_name, c.claimed_tax_id,
           (select count(*) from private.pt_opportunities o
            where o.prospect_id = p.id and o.partner_id = p.partner_id
              and o.stage in ('identificada', 'qualificada', 'em_negociacao')),
           c.decision_reason
    from private.pt_conflicts c
    join private.pt_partners cl on cl.id = c.claimant_partner_id
    left join lateral private.pt_conflict_target(c) p on true
    left join private.pt_partners h on h.id = p.partner_id
    where coalesce(p_only_open, true) is false or c.status = 'aberto'
    order by (c.status = 'aberto') desc, c.created_at;
end
$fn$;

-- PP03: resolução central do conflito: manter o detentor ou transferir para o requerente
-- (o trabalho aberto do anterior detentor sobre o prospecto é cancelado; nada se apaga).
create function public.pt_admin_resolve_conflict(p_id uuid, p_decision text, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid       uuid := private.pt_require_commercial();
  c           private.pt_conflicts;
  p           private.pt_prospects;
  v_reason    text;
  v_cancelled integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_prospect'));
  select * into c from private.pt_conflicts x where x.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if c.status <> 'aberto' then
    raise exception using errcode = 'PT422', message = 'conflict_decided';
  end if;
  if p_decision is null or p_decision not in ('mantido', 'transferido') then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  -- Prospecto detentor: o decidido antes (histórico) ou o activo que hoje corresponde à chave.
  select * into p from private.pt_conflict_target(c);
  if p.id is not null then
    perform 1 from private.pt_prospects x where x.id = p.id for update;
  end if;
  if p_decision = 'transferido' then
    if p.id is null or p.status <> 'activo' then
      raise exception using errcode = 'PT422', message = 'prospect_released';
    end if;
    if not exists (select 1 from private.pt_partners pt where pt.id = c.claimant_partner_id and pt.status = 'activo') then
      raise exception using errcode = 'PT422', message = 'partner_inactive';
    end if;
    v_cancelled := private.pt_cancel_open_work(p.partner_id, p.id, 'Carteira transferida por decisão comercial');
    update private.pt_prospects set partner_id = c.claimant_partner_id, version = version + 1 where id = p.id;
    perform private.pt_add_event(p.partner_id, 'prospect', p.id, 'prospect_transferred_out', 'activo', 'activo',
                                 v_reason);
    perform private.pt_add_event(c.claimant_partner_id, 'prospect', p.id, 'prospect_transferred_in', null,
                                 'activo', null);
  end if;
  update private.pt_conflicts
     set status = p_decision, prospect_id = p.id, decided_by = v_uid, decided_at = pg_catalog.now(),
         decision_reason = v_reason
   where id = c.id;
  perform private.pt_add_event(c.claimant_partner_id, 'conflict', c.id, 'conflict_resolved', 'aberto', p_decision,
                               null);
  perform private.write_audit('pt_conflict_resolved', 'pt_conflict', c.id::text, null,
                              pg_catalog.jsonb_build_object('decision', p_decision, 'prospect_id', p.id,
                                                            'opportunities_cancelled', v_cancelled));
end
$fn$;

create function public.pt_admin_prospects(p_status text default null)
  returns table (id uuid, company_name text, country text, tax_id text, status text, partner_id uuid,
                 partner_name text, partner_status text, created_at timestamptz, released_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('activo', 'libertado') then
    raise exception using errcode = '22023', message = 'status_not_supported';
  end if;
  return query
    select p.id, p.company_name, p.country, p.tax_id, p.status, pt.id, pt.display_name, pt.status,
           p.created_at, p.released_at
    from private.pt_prospects p
    join private.pt_partners pt on pt.id = p.partner_id
    where p_status is null or p.status = p_status
    order by p.status, p.company_name;
end
$fn$;

-- PP03: atribuição (ou reatribuição) central de um prospecto à carteira de um parceiro activo.
create function public.pt_admin_assign_prospect(p_prospect_id uuid, p_partner_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid       uuid := private.pt_require_commercial();
  p           private.pt_prospects;
  v_reason    text;
  v_cancelled integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_prospect'));
  select * into p from private.pt_prospects x where x.id = p_prospect_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not exists (select 1 from private.pt_partners pt where pt.id = p_partner_id and pt.status = 'activo') then
    raise exception using errcode = 'PT422', message = 'partner_inactive';
  end if;
  if p.status = 'activo' and p.partner_id = p_partner_id then
    raise exception using errcode = 'PT409', message = 'no_change';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  if p.status = 'activo' then
    v_cancelled := private.pt_cancel_open_work(p.partner_id, p.id, 'Carteira reatribuída por decisão comercial');
    perform private.pt_add_event(p.partner_id, 'prospect', p.id, 'prospect_transferred_out', 'activo', 'activo',
                                 v_reason);
  end if;
  begin
    update private.pt_prospects
       set partner_id = p_partner_id, status = 'activo', released_at = null, version = version + 1
     where id = p.id;
  exception when unique_violation then
    raise exception using errcode = 'PT409', message = 'prospect_taken';
  end;
  update private.pt_conflicts c
     set status = 'anulado', prospect_id = p.id, decided_by = v_uid, decided_at = pg_catalog.now(),
         decision_reason = 'Prospecto reatribuído por decisão comercial'
   where c.status = 'aberto' and c.country = p.country
     and (c.company_key = p.company_key or (c.claimed_tax_id is not null and c.claimed_tax_id = p.tax_id));
  perform private.pt_add_event(p_partner_id, 'prospect', p.id, 'prospect_assigned', p.status, 'activo', null);
  perform private.write_audit('pt_prospect_assigned', 'pt_prospect', p.id::text,
                              pg_catalog.jsonb_build_object('partner_id', p.partner_id, 'status', p.status),
                              pg_catalog.jsonb_build_object('partner_id', p_partner_id,
                                                            'opportunities_cancelled', v_cancelled));
end
$fn$;

create function public.pt_admin_proposals(p_status text default 'submetida')
  returns table (id uuid, reference text, status text, total numeric, currency text, submitted_at timestamptz,
                 decided_at timestamptz, version integer, opportunity_id uuid, opportunity_reference text,
                 title text, product text, company_name text, partner_id uuid, partner_name text)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('rascunho', 'submetida', 'aprovada', 'recusada', 'cancelada') then
    raise exception using errcode = '22023', message = 'status_not_supported';
  end if;
  return query
    select p.id, p.reference, p.status, p.total, p.currency, p.submitted_at, p.decided_at, p.version,
           o.id, o.reference, o.title, o.product, pr.company_name, pt.id, pt.display_name
    from private.pt_proposals p
    join private.pt_opportunities o on o.id = p.opportunity_id
    join private.pt_prospects pr on pr.id = o.prospect_id
    join private.pt_partners pt on pt.id = p.partner_id
    where p_status is null or p.status = p_status
    order by p.submitted_at nulls last, p.created_at;
end
$fn$;

-- PP04: aprovação central da proposta (preços em vigor, parceiro activo, contrato vigente).
create function public.pt_admin_decide_proposal(p_id uuid, p_approve boolean, p_reason text, p_expected_version integer)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v        private.pt_proposals;
  v_reason text;
begin
  select * into v from private.pt_proposals p where p.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if p_approve is null then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  if v.status <> 'submetida' then
    raise exception using errcode = 'PT422', message = 'proposal_not_submitted';
  end if;
  if v.created_by = v_uid then
    raise exception using errcode = 'PT422', message = 'self_review_forbidden';
  end if;
  v_reason := private.sd_reason(p_reason, not p_approve);
  if p_approve then
    if not exists (select 1 from private.pt_partners pt where pt.id = v.partner_id and pt.status = 'activo') then
      raise exception using errcode = 'PT422', message = 'partner_inactive';
    end if;
    if not private.pt_prices_current(v.id) then
      raise exception using errcode = 'PT422', message = 'price_outdated';
    end if;
    if not private.pt_agreement_valid(v.partner_id, 'contrato') then
      raise exception using errcode = 'PT422', message = 'contract_required';
    end if;
  end if;
  update private.pt_proposals
     set status = case when p_approve then 'aprovada' else 'recusada' end, decided_by = v_uid,
         decided_at = pg_catalog.now(), decision_reason = v_reason, version = version + 1
   where id = v.id;
  perform private.pt_add_event(v.partner_id, 'proposal', v.id,
    case when p_approve then 'proposal_approved' else 'proposal_refused' end, 'submetida',
    case when p_approve then 'aprovada' else 'recusada' end, v_reason);
  perform private.write_audit(case when p_approve then 'pt_proposal_approved' else 'pt_proposal_refused' end,
                              'pt_proposal', v.id::text, null,
                              pg_catalog.jsonb_build_object('total', v.total, 'currency', v.currency));
end
$fn$;

-- PP04: publicação de uma nova versão de preço oficial (a anterior fica «substituído»).
create function public.pt_admin_publish_price(p_service_code text, p_currency text, p_unit_price numeric)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.pt_require_commercial();
  v_cur_id  uuid;
  v_cur_val numeric;
  v_version integer;
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  if not exists (select 1 from private.service_catalog s where s.code = p_service_code and s.active) then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;
  if p_currency is null or p_currency not in ('AOA', 'BRL') then
    raise exception using errcode = '22023', message = 'invalid_currency';
  end if;
  if p_unit_price is null or p_unit_price <= 0 or p_unit_price > 999999999999.99
     or p_unit_price <> pg_catalog.round(p_unit_price, 2) then
    raise exception using errcode = '22023', message = 'invalid_price';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pt_price:' || p_service_code || ':' || p_currency));
  select pl.id, pl.unit_price into v_cur_id, v_cur_val from private.pt_price_list pl
  where pl.service_code = p_service_code and pl.currency = p_currency and pl.status = 'publicado'
  for update;
  if v_cur_id is not null then
    if v_cur_val = p_unit_price then
      raise exception using errcode = 'PT409', message = 'no_change';
    end if;
    update private.pt_price_list set status = 'substituido', superseded_at = pg_catalog.now() where id = v_cur_id;
  end if;
  select coalesce(max(pl.version), 0) + 1 into v_version from private.pt_price_list pl
  where pl.service_code = p_service_code and pl.currency = p_currency;
  insert into private.pt_price_list (id, service_code, currency, unit_price, version, published_by)
  values (v_id, p_service_code, p_currency, p_unit_price, v_version, v_uid);
  perform private.write_audit('pt_price_published', 'pt_price', v_id::text,
                              case when v_cur_id is not null
                                   then pg_catalog.jsonb_build_object('unit_price', v_cur_val) end,
                              pg_catalog.jsonb_build_object('service_code', p_service_code, 'currency', p_currency,
                                                            'unit_price', p_unit_price, 'version', v_version));
  return v_id;
end
$fn$;

-- -----------------------------------------------------------------------------
-- 8. R-G3-01 — desactivação/reactivação controlada de equipas (admin aal2)
-- -----------------------------------------------------------------------------
create function public.admin_set_team_active(p_team_id uuid, p_active boolean, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_user();
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
  v_active boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.admin_set'));
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select t.active into v_active from private.teams t where t.id = p_team_id for update;
  if not found or p_active is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if pg_catalog.char_length(v_reason) not between 3 and 300 then
    raise exception using errcode = '22023', message = 'invalid_reason';
  end if;
  if v_active = p_active then
    raise exception using errcode = 'PT409', message = 'no_change';
  end if;
  if not p_active then
    if exists (select 1 from private.team_members m where m.team_id = p_team_id and m.removed_at is null) then
      raise exception using errcode = 'PT422', message = 'team_has_members';
    end if;
    if exists (select 1 from private.role_assignments a where a.team_id = p_team_id and a.revoked_at is null) then
      raise exception using errcode = 'PT422', message = 'team_has_assignments';
    end if;
    if exists (select 1 from private.sd_services s where s.default_team_id = p_team_id) then
      raise exception using errcode = 'PT422', message = 'team_in_use';
    end if;
    if exists (select 1 from private.sd_tickets t
               where t.team_id = p_team_id and t.status not in ('resolvido', 'encerrado', 'cancelado')) then
      raise exception using errcode = 'PT422', message = 'team_has_open_tickets';
    end if;
  end if;
  update private.teams set active = p_active where id = p_team_id;
  insert into private.team_status_changes (team_id, active, reason, changed_by)
  values (p_team_id, p_active, v_reason, v_uid);
  perform private.write_audit(case when p_active then 'team_reactivated' else 'team_deactivated' end,
                              'team', p_team_id::text, pg_catalog.jsonb_build_object('active', v_active),
                              pg_catalog.jsonb_build_object('active', p_active));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 9. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'private.pt_require_partner()', 'private.pt_require_commercial()',
    'private.pt_add_event(uuid,text,uuid,text,text,text,text)', 'private.pt_agreement_valid(uuid,text)',
    'private.pt_cancel_open_work(uuid,uuid,text)', 'private.pt_recalc_proposal(uuid)',
    'private.pt_prices_current(uuid)', 'private.pt_conflict_target(private.pt_conflicts)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 10. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4–M6)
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
    where (n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active'))
       or (n.nspname = 'private' and p.proname in (
             'pt_require_partner', 'pt_require_commercial', 'pt_add_event', 'pt_agreement_valid',
             'pt_cancel_open_work', 'pt_recalc_proposal', 'pt_prices_current', 'pt_conflict_target'))
  loop
    execute format('alter function %s owner to portal_definer', f);
  end loop;
end
$owner$;
revoke create on schema public from portal_definer;
revoke create on schema private from portal_definer;

-- -----------------------------------------------------------------------------
-- 11. Auto-verificação
-- -----------------------------------------------------------------------------
do $selfcheck$
declare
  v_list text;
begin
  -- 11.1 RPCs: SECURITY DEFINER, dono portal_definer, search_path vazio, só authenticated
  select string_agg(p.oid::regprocedure::text, ', ') into v_list
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active')
    and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if v_list is not null then
    raise exception 'M7 auto-verificação: RPCs com dono/SECURITY DEFINER/search_path/EXECUTE inesperados: %', v_list;
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'pt\_%') <> 29 then
    raise exception 'M7 auto-verificação: número de RPCs pt_* diferente de 29';
  end if;

  -- 11.2 Auxiliares: dono portal_guard, SECURITY DEFINER, sem EXECUTE para a API
  select string_agg(p.oid::regprocedure::text, ', ') into v_list
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname in ('pt_is_commercial', 'pt_owns_partner', 'pt_is_active_partner', 'pt_is_partner',
                      'pt_can_view', 'pt_prospect_taken')
    and (pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_guard' or not p.prosecdef
         or has_function_privilege('authenticated', p.oid, 'EXECUTE')
         or not has_function_privilege('portal_definer', p.oid, 'EXECUTE'));
  if v_list is not null then
    raise exception 'M7 auto-verificação: auxiliares inesperados: %', v_list;
  end if;

  -- 11.3 Tabelas novas: RLS activa e nenhum privilégio para PUBLIC/anon/authenticated/service_role
  select string_agg(c.oid::regclass::text, ', ') into v_list
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r'
    and (c.relname like 'pt\_%' or c.relname = 'team_status_changes')
    and (not c.relrowsecurity
         or pg_catalog.has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or pg_catalog.has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'));
  if v_list is not null then
    raise exception 'M7 auto-verificação: tabelas privadas expostas ou sem RLS: %', v_list;
  end if;
  if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'pt\_%') <> 9 then
    raise exception 'M7 auto-verificação: número de tabelas pt_* diferente de 9';
  end if;

  -- 11.4 Nenhuma política nova para os papéis da API (superfície de tabelas inalterada)
  if (select count(*) from pg_catalog.pg_policies
      where schemaname in ('public', 'private')
        and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'M7 auto-verificação: políticas para papéis da API alteradas';
  end if;

  -- 11.5 Anexos bloqueados: nenhuma coluna de ficheiro/objecto nas tabelas novas
  if exists (select 1 from information_schema.columns
             where table_schema = 'private' and table_name like 'pt\_%'
               and column_name in ('object_key', 'storage_object_key', 'attachment_id', 'file_url',
                                   'file_name', 'document_url')) then
    raise exception 'M7 auto-verificação: anexos não podem existir antes da validação de segurança';
  end if;

  -- 11.6 CREATE temporário revogado
  if has_schema_privilege('portal_definer', 'public', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_guard', 'private', 'CREATE') then
    raise exception 'M7 auto-verificação: CREATE temporário não revogado';
  end if;
end
$selfcheck$;
