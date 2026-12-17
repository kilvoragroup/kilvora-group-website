-- =============================================================================
-- KILVORA GROUP — KILVORA PARTNER PORTAL — M8 / KG-B05: Parceiros avançado + R-G3-05
-- (documentacao/engenharia/kg-b05-partner-advanced.md)
--
-- Âmbito (Plano Director do Ecossistema v3.0, §05 PP05–PP07; R-G3-05 herdado do G3):
--   * R-G3-05 MFA TOTP OBRIGATÓRIO para parceiros: o acesso comercial do parceiro passa a exigir
--     `aal2` (private.pt_is_active_partner, usado por todas as RPCs pt_* de parceiro e pelas
--     políticas RLS). A candidatura, o estado do MFA e o pedido de recuperação continuam em aal1.
--     Recuperação controlada: pedido do parceiro → decisão do admin (aal2) → remoção física do
--     factor pela ferramenta operacional (API Admin do Auth, fora da base; confirma a ausência de
--     factores antes de concluir) → conclusão registada. A base não lê os factores do Auth (o
--     postgres alojado não pode conceder USAGE no esquema auth). Revogação: o admin abre
--     directamente uma reposição aprovada.
--   * PP05 comissões DEMONSTRATIVAS: regras versionadas por moeda (AOA e BRL independentes), com
--     linhas por produto, serviço e escalão (limiar do valor líquido elegível); estados por
--     apurar → apurada → aprovada | anulada; segregação preparação/aprovação. Sem pagamentos nem
--     reconhecimento de dívida; nenhum valor real é carregado por esta migração.
--   * PP06 biblioteca e formação: só LIGAÇÕES externas aprovadas (https; Storage bloqueado),
--     segmentação por produto e perfil (todos / com contrato vigente); cursos com avaliação básica
--     e conclusão registada (sem certificação oficial).
--   * PP07 demonstrações e suporte: pedidos e agendamento controlado só em ambientes SINTÉTICOS
--     autorizados pelo admin; suporte do parceiro pelo Service Desk G2 (sd_create_ticket da M6,
--     na organização do próprio parceiro), com ligação pb_support_links.
--
-- Princípios (iguais à M2–M7): tabelas só em `private`, sem privilégios nem políticas para os
-- papéis da API (as políticas desses papéis continuam 12); RPCs SECURITY DEFINER (dono
-- portal_definer, search_path ''); auxiliares portal_guard; auditoria sem dados pessoais nem
-- texto livre; histórico append-only em private.pt_events. Prefixo `pb_` (KG-B05).
--
-- Alterações a objectos existentes (aditivas no efeito):
--   * private.pt_is_active_partner: passa a exigir aal2 (corpo antigo = private.pb_is_entitled_partner);
--   * private.audit_log e private.pt_events: listas fechadas de entidades alargadas;
--   * gatilhos novos em private.pt_proposals (comissão por apurar na aprovação) e
--     private.pt_partners (cessação cancela demonstrações e recuperações abertas);
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261221120000_kg_b05_partner_advanced.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M8: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.pt_partners') is null
     or to_regprocedure('public.pt_apply(text,text,text,text)') is null
     or to_regprocedure('private.pt_is_active_partner(uuid)') is null
     or to_regprocedure('public.sd_create_ticket(uuid,text,text,text,text,text,text,text,uuid)') is null then
    raise exception 'M8: a M7 não está aplicada';
  end if;
  if to_regclass('private.pb_commissions') is not null
     or to_regprocedure('private.pb_is_entitled_partner(uuid)') is not null then
    raise exception 'M8: objectos da M8 já existem';
  end if;
end
$guard$;

alter table private.audit_log drop constraint audit_log_entity_type_valid;
alter table private.audit_log add constraint audit_log_entity_type_valid check (
  entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                  'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                  'capacity_request', 'document',
                  'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                  'sd_kb_article',
                  'partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                  'pt_proposal', 'pt_price',
                  'pb_mfa_recovery', 'pb_rule_set', 'pb_commission', 'pb_material', 'pb_demo_env',
                  'pb_demo', 'pb_support'));

alter table private.pt_events drop constraint pt_events_entity_valid;
alter table private.pt_events add constraint pt_events_entity_valid
  check (entity in ('partner', 'agreement', 'prospect', 'conflict', 'opportunity', 'proposal',
                    'mfa_recovery', 'commission', 'training', 'demo', 'support'));

-- -----------------------------------------------------------------------------
-- 1. Tabelas privadas (RLS activa, sem FORCE; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 1.1 R-G3-05: recuperação/revogação controlada do MFA do parceiro.
create table private.pb_mfa_recoveries (
  id               uuid primary key default gen_random_uuid(),
  partner_id       uuid not null references private.pt_partners (id) on delete restrict,
  user_id          uuid not null references public.profiles (id) on delete restrict,
  origin           text not null,
  reason           text not null,
  status           text not null default 'pedido',
  requested_by     uuid not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  decided_by       uuid references public.profiles (id) on delete restrict,
  decided_at       timestamptz,
  decision_reason  text,
  executed_by      uuid references public.profiles (id) on delete restrict,
  executed_at      timestamptz,
  constraint pb_mfa_origin_valid check (origin in ('pedido', 'revogacao')),
  constraint pb_mfa_status_valid check (status in ('pedido', 'aprovado', 'recusado', 'executado', 'cancelado')),
  constraint pb_mfa_reason_len check (char_length(reason) between 3 and 500),
  constraint pb_mfa_decision_len check (decision_reason is null or char_length(decision_reason) between 3 and 500),
  constraint pb_mfa_executed_consistent check ((status = 'executado') = (executed_at is not null))
);
create unique index pb_mfa_open_idx on private.pb_mfa_recoveries (partner_id) where status in ('pedido', 'aprovado');

-- 1.2 PP05: regras de comissão versionadas por moeda (AOA e BRL independentes).
create table private.pb_rule_sets (
  id               uuid primary key default gen_random_uuid(),
  currency         text not null,
  version          integer not null,
  status           text not null default 'rascunho',
  notes            text,
  prepared_by      uuid not null references public.profiles (id) on delete restrict,
  prepared_at      timestamptz not null default now(),
  approved_by      uuid references public.profiles (id) on delete restrict,
  approved_at      timestamptz,
  approval_reason  text,
  superseded_at    timestamptz,
  constraint pb_rule_sets_version_key unique (currency, version),
  constraint pb_rule_sets_currency_valid check (currency in ('AOA', 'BRL')),
  constraint pb_rule_sets_status_valid check (status in ('rascunho', 'aprovada', 'substituida')),
  constraint pb_rule_sets_notes_len check (notes is null or char_length(notes) between 3 and 500),
  constraint pb_rule_sets_approved_consistent check ((status = 'rascunho') = (approved_at is null))
);
create unique index pb_rule_sets_current_idx on private.pb_rule_sets (currency) where status = 'aprovada';
create unique index pb_rule_sets_draft_idx on private.pb_rule_sets (currency) where status = 'rascunho';

create table private.pb_rule_lines (
  id            uuid primary key default gen_random_uuid(),
  rule_set_id   uuid not null references private.pb_rule_sets (id) on delete restrict,
  product       text,
  service_code  text references private.service_catalog (code) on delete restrict,
  tier_min      numeric(16, 2) not null default 0,
  rate_pct      numeric(5, 2) not null,
  created_by    uuid not null references public.profiles (id) on delete restrict,
  created_at    timestamptz not null default now(),
  constraint pb_rule_lines_product_valid check (product is null or product in ('hcm', 'core', 'pos', 'websites', 'servicos')),
  constraint pb_rule_lines_scope check (product is null or service_code is null),
  constraint pb_rule_lines_tier check (tier_min >= 0 and tier_min <= 999999999999.99),
  constraint pb_rule_lines_rate check (rate_pct > 0 and rate_pct <= 100)
);
create unique index pb_rule_lines_key on private.pb_rule_lines
  (rule_set_id, coalesce(product, ''), coalesce(service_code, ''), tier_min);

-- 1.3 PP05: comissões demonstrativas (uma por proposta aprovada). Nunca é dívida reconhecida.
create table private.pb_commissions (
  id               uuid primary key default gen_random_uuid(),
  partner_id       uuid not null references private.pt_partners (id) on delete restrict,
  proposal_id      uuid not null unique references private.pt_proposals (id) on delete restrict,
  currency         text not null,
  net_eligible     numeric(18, 2) not null,
  status           text not null default 'por_apurar',
  rule_set_id      uuid references private.pb_rule_sets (id) on delete restrict,
  amount           numeric(18, 2),
  breakdown        jsonb,
  prepared_by      uuid references public.profiles (id) on delete restrict,
  prepared_at      timestamptz,
  approved_by      uuid references public.profiles (id) on delete restrict,
  approved_at      timestamptz,
  approval_reason  text,
  voided_by        uuid references public.profiles (id) on delete restrict,
  voided_at        timestamptz,
  void_reason      text,
  version          integer not null default 1,
  created_at       timestamptz not null default now(),
  constraint pb_commissions_currency_valid check (currency in ('AOA', 'BRL')),
  constraint pb_commissions_net_valid check (net_eligible >= 0),
  constraint pb_commissions_status_valid check (status in ('por_apurar', 'apurada', 'aprovada', 'anulada')),
  constraint pb_commissions_calc_consistent check (
    status not in ('apurada', 'aprovada') or (amount is not null and rule_set_id is not null and prepared_by is not null)),
  constraint pb_commissions_approved_consistent check (status <> 'aprovada' or approved_at is not null),
  constraint pb_commissions_void_consistent check ((status = 'anulada') = (voided_at is not null))
);
create index pb_commissions_partner_idx on private.pb_commissions (partner_id, created_at desc);

-- 1.4 PP06: biblioteca e formação (ligações externas aprovadas; sem Storage).
create table private.pb_materials (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null,
  title           text not null,
  summary         text not null,
  url             text not null,
  products        text[] not null default '{}',
  audience        text not null default 'todos',
  pass_pct        integer,
  status          text not null default 'rascunho',
  prepared_by     uuid not null references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now(),
  approved_by     uuid references public.profiles (id) on delete restrict,
  approved_at     timestamptz,
  retired_by      uuid references public.profiles (id) on delete restrict,
  retired_at      timestamptz,
  retire_reason   text,
  version         integer not null default 1,
  constraint pb_materials_kind_valid check (kind in ('material', 'curso')),
  constraint pb_materials_title_len check (char_length(title) between 3 and 160),
  constraint pb_materials_summary_len check (char_length(summary) between 3 and 1000),
  constraint pb_materials_url_safe check (
    char_length(url) <= 500
    and url ~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^[:space:]<>"]*)?$'
    and url !~* '/storage/v1/'),
  constraint pb_materials_products_valid check (products <@ array['hcm', 'core', 'pos', 'websites', 'servicos']::text[]),
  constraint pb_materials_audience_valid check (audience in ('todos', 'com_contrato')),
  constraint pb_materials_pass_pct check (
    (kind = 'curso' and pass_pct between 1 and 100) or (kind = 'material' and pass_pct is null)),
  constraint pb_materials_status_valid check (status in ('rascunho', 'aprovado', 'retirado')),
  constraint pb_materials_retired_consistent check ((status = 'retirado') = (retired_at is not null))
);

create table private.pb_quiz_questions (
  id             uuid primary key default gen_random_uuid(),
  material_id    uuid not null references private.pb_materials (id) on delete restrict,
  position       integer not null,
  prompt         text not null,
  options        text[] not null,
  correct_index  integer not null,
  created_by     uuid not null references public.profiles (id) on delete restrict,
  created_at     timestamptz not null default now(),
  constraint pb_quiz_position_key unique (material_id, position),
  constraint pb_quiz_position_range check (position between 1 and 50),
  constraint pb_quiz_prompt_len check (char_length(prompt) between 3 and 500),
  constraint pb_quiz_options_count check (cardinality(options) between 2 and 6),
  constraint pb_quiz_correct_range check (correct_index >= 0 and correct_index < cardinality(options))
);

create table private.pb_training (
  partner_id    uuid not null references private.pt_partners (id) on delete restrict,
  material_id   uuid not null references private.pb_materials (id) on delete restrict,
  status        text not null default 'em_curso',
  started_at    timestamptz not null default now(),
  attempts      integer not null default 0,
  last_score    integer,
  best_score    integer,
  completed_at  timestamptz,
  primary key (partner_id, material_id),
  constraint pb_training_status_valid check (status in ('em_curso', 'concluido')),
  constraint pb_training_scores check (
    (last_score is null or last_score between 0 and 100) and (best_score is null or best_score between 0 and 100)),
  constraint pb_training_completed_consistent check ((status = 'concluido') = (completed_at is not null))
);

-- 1.5 PP07: ambientes de demonstração SINTÉTICOS autorizados e pedidos de demonstração.
create table private.pb_demo_envs (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  name           text not null,
  product        text not null,
  url            text not null,
  synthetic      boolean not null default true,
  active         boolean not null default true,
  authorized_by  uuid not null references public.profiles (id) on delete restrict,
  authorized_at  timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint pb_demo_envs_code_format check (code ~ '^[a-z][a-z0-9_-]{2,39}$'),
  constraint pb_demo_envs_name_len check (char_length(name) between 3 and 120),
  constraint pb_demo_envs_product_valid check (product in ('hcm', 'core', 'pos', 'websites', 'servicos')),
  constraint pb_demo_envs_url_safe check (
    char_length(url) <= 500
    and url ~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^[:space:]<>"]*)?$'
    and url !~* '/storage/v1/'),
  constraint pb_demo_envs_synthetic_only check (synthetic)
);

create table private.pb_demos (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references private.pt_partners (id) on delete restrict,
  opportunity_id  uuid references private.pt_opportunities (id) on delete restrict,
  product         text not null,
  preferred_at    timestamptz not null,
  notes           text,
  status          text not null default 'pedido',
  env_id          uuid references private.pb_demo_envs (id) on delete restrict,
  scheduled_at    timestamptz,
  decided_by      uuid references public.profiles (id) on delete restrict,
  decided_at      timestamptz,
  reason          text,
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  constraint pb_demos_product_valid check (product in ('hcm', 'core', 'pos', 'websites', 'servicos')),
  constraint pb_demos_status_valid check (status in ('pedido', 'agendado', 'recusado', 'cancelado', 'realizado')),
  constraint pb_demos_notes_len check (notes is null or char_length(notes) between 3 and 500),
  constraint pb_demos_reason_len check (reason is null or char_length(reason) between 3 and 500),
  constraint pb_demos_scheduled_consistent check (
    status not in ('agendado', 'realizado') or (env_id is not null and scheduled_at is not null))
);
create index pb_demos_partner_idx on private.pb_demos (partner_id, created_at desc);

-- 1.6 PP07: pedidos de suporte do parceiro no Service Desk G2 (organização do próprio parceiro).
create table private.pb_support_links (
  ticket_id   uuid primary key references private.sd_tickets (id) on delete restrict,
  partner_id  uuid not null references private.pt_partners (id) on delete restrict,
  created_at  timestamptz not null default now()
);
create index pb_support_partner_idx on private.pb_support_links (partner_id, created_at desc);

do $rls$
declare
  t text;
begin
  foreach t in array array['pb_mfa_recoveries', 'pb_rule_sets', 'pb_rule_lines', 'pb_commissions',
                           'pb_materials', 'pb_quiz_questions', 'pb_training', 'pb_demo_envs', 'pb_demos',
                           'pb_support_links']
  loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$rls$;

-- -----------------------------------------------------------------------------
-- 2. Auxiliares de autorização (SECURITY DEFINER, dono portal_guard)
-- -----------------------------------------------------------------------------
grant create on schema private to portal_guard;
set role portal_guard;

-- Parceiro ACTIVO sem a exigência de aal2 (corpo da M7): titular, estado activo e papel partner.
create function private.pb_is_entitled_partner(p_partner_id uuid)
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

-- R-G3-05: o acesso comercial do parceiro passa a exigir aal2 (mesma assinatura e dono da M7).
create or replace function private.pt_is_active_partner(p_partner_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.pb_is_entitled_partner(p_partner_id) and coalesce(private.jwt_aal() = 'aal2', false);
$fn$;

revoke all on function private.pb_is_entitled_partner(uuid) from public, anon, authenticated, service_role;
grant execute on function private.pb_is_entitled_partner(uuid) to portal_definer;

reset role;
revoke create on schema private from portal_guard;

-- -----------------------------------------------------------------------------
-- 3. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------
grant select on private.pb_mfa_recoveries to portal_definer;
grant insert (id, partner_id, user_id, origin, reason, status, requested_by, decided_by, decided_at, decision_reason)
  on private.pb_mfa_recoveries to portal_definer;
grant update (status, decided_by, decided_at, decision_reason, executed_by, executed_at)
  on private.pb_mfa_recoveries to portal_definer;
create policy portal_definer_select on private.pb_mfa_recoveries
  as permissive for select to portal_definer
  using (private.is_admin() or private.pt_is_commercial() or private.pt_owns_partner(partner_id));
create policy portal_definer_insert on private.pb_mfa_recoveries
  as permissive for insert to portal_definer
  with check (requested_by = private.jwt_sub()
              and ((origin = 'pedido' and status = 'pedido' and private.pt_owns_partner(partner_id))
                   or (origin = 'revogacao' and private.is_admin())));
create policy portal_definer_update on private.pb_mfa_recoveries
  as permissive for update to portal_definer
  using (private.is_admin() or private.pt_is_commercial())
  with check (private.is_admin() or private.pt_is_commercial());

grant select on private.pb_rule_sets to portal_definer;
grant insert (id, currency, version, notes, prepared_by) on private.pb_rule_sets to portal_definer;
grant update (status, approved_by, approved_at, approval_reason, superseded_at) on private.pb_rule_sets to portal_definer;
create policy portal_definer_select on private.pb_rule_sets
  as permissive for select to portal_definer
  using (private.pt_is_commercial()
         -- Confidencialidade comercial: o parceiro só lê regras aprovadas, com aal2 e contrato válido.
         or (status = 'aprovada'
             and exists (select 1 from private.pt_partners pt
                         where pt.user_id = private.jwt_sub()
                           and private.pt_is_active_partner(pt.id)
                           and private.pt_agreement_valid(pt.id, 'contrato'))));
create policy portal_definer_insert on private.pb_rule_sets
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and prepared_by = private.jwt_sub());
create policy portal_definer_update on private.pb_rule_sets
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select, delete on private.pb_rule_lines to portal_definer;
grant insert (id, rule_set_id, product, service_code, tier_min, rate_pct, created_by) on private.pb_rule_lines to portal_definer;
create policy portal_definer_select on private.pb_rule_lines
  as permissive for select to portal_definer
  using (private.pt_is_commercial()
         -- Parceiro: só linhas de conjuntos que a política de pb_rule_sets lhe deixa ver.
         or exists (select 1 from private.pb_rule_sets s where s.id = rule_set_id));
create policy portal_definer_insert on private.pb_rule_lines
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and created_by = private.jwt_sub()
              and exists (select 1 from private.pb_rule_sets s where s.id = rule_set_id and s.status = 'rascunho'));
create policy portal_definer_delete on private.pb_rule_lines
  as permissive for delete to portal_definer
  using (private.pt_is_commercial()
         and exists (select 1 from private.pb_rule_sets s where s.id = rule_set_id and s.status = 'rascunho'));

grant select on private.pb_commissions to portal_definer;
grant insert (id, partner_id, proposal_id, currency, net_eligible) on private.pb_commissions to portal_definer;
grant update (status, rule_set_id, amount, breakdown, prepared_by, prepared_at, approved_by, approved_at,
              approval_reason, voided_by, voided_at, void_reason, version)
  on private.pb_commissions to portal_definer;
create policy portal_definer_select on private.pb_commissions
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pb_commissions
  as permissive for insert to portal_definer with check (private.pt_is_commercial());
create policy portal_definer_update on private.pb_commissions
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.pb_materials to portal_definer;
grant insert (id, kind, title, summary, url, products, audience, pass_pct, prepared_by) on private.pb_materials to portal_definer;
grant update (status, approved_by, approved_at, retired_by, retired_at, retire_reason, version)
  on private.pb_materials to portal_definer;
create policy portal_definer_select on private.pb_materials
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or (status = 'aprovado' and private.pt_is_partner()));
create policy portal_definer_insert on private.pb_materials
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and prepared_by = private.jwt_sub());
create policy portal_definer_update on private.pb_materials
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.pb_quiz_questions to portal_definer;
grant insert (id, material_id, position, prompt, options, correct_index, created_by) on private.pb_quiz_questions to portal_definer;
create policy portal_definer_select on private.pb_quiz_questions
  as permissive for select to portal_definer
  using (private.pt_is_commercial()
         or (private.pt_is_partner()
             and exists (select 1 from private.pb_materials m where m.id = material_id and m.status = 'aprovado')));
create policy portal_definer_insert on private.pb_quiz_questions
  as permissive for insert to portal_definer
  with check (private.pt_is_commercial() and created_by = private.jwt_sub()
              and exists (select 1 from private.pb_materials m where m.id = material_id and m.status = 'rascunho'));

grant select on private.pb_training to portal_definer;
grant insert (partner_id, material_id) on private.pb_training to portal_definer;
grant update (status, attempts, last_score, best_score, completed_at) on private.pb_training to portal_definer;
create policy portal_definer_select on private.pb_training
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pb_training
  as permissive for insert to portal_definer with check (private.pt_is_active_partner(partner_id));
create policy portal_definer_update on private.pb_training
  as permissive for update to portal_definer
  using (private.pt_is_active_partner(partner_id)) with check (private.pt_is_active_partner(partner_id));

grant select on private.pb_demo_envs to portal_definer;
grant insert (id, code, name, product, url, active, authorized_by) on private.pb_demo_envs to portal_definer;
grant update (name, product, url, active, authorized_by, authorized_at, updated_at) on private.pb_demo_envs to portal_definer;
create policy portal_definer_select on private.pb_demo_envs
  as permissive for select to portal_definer using (private.pt_is_commercial() or private.pt_is_partner());
create policy portal_definer_insert on private.pb_demo_envs
  as permissive for insert to portal_definer
  with check (private.is_admin() and authorized_by = private.jwt_sub());
create policy portal_definer_update on private.pb_demo_envs
  as permissive for update to portal_definer
  using (private.is_admin()) with check (private.is_admin() and authorized_by = private.jwt_sub());

grant select on private.pb_demos to portal_definer;
grant insert (id, partner_id, opportunity_id, product, preferred_at, notes) on private.pb_demos to portal_definer;
grant update (status, env_id, scheduled_at, decided_by, decided_at, reason, version) on private.pb_demos to portal_definer;
create policy portal_definer_select on private.pb_demos
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pb_demos
  as permissive for insert to portal_definer with check (private.pt_is_active_partner(partner_id));
create policy portal_definer_update on private.pb_demos
  as permissive for update to portal_definer
  using (private.pt_can_view(partner_id)) with check (private.pt_can_view(partner_id));

grant select on private.pb_support_links to portal_definer;
grant insert (ticket_id, partner_id) on private.pb_support_links to portal_definer;
create policy portal_definer_select on private.pb_support_links
  as permissive for select to portal_definer using (private.pt_can_view(partner_id));
create policy portal_definer_insert on private.pb_support_links
  as permissive for insert to portal_definer with check (private.pt_is_active_partner(partner_id));

-- -----------------------------------------------------------------------------
-- 4. Funções internas e gatilhos (SECURITY INVOKER)
-- -----------------------------------------------------------------------------

-- Admin com aal2; senão PT404 neutro.
create function private.pb_require_admin()
  returns uuid
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return v_uid;
end
$fn$;

-- Motivo obrigatório (3–500, sem espaços nas pontas).
create function private.pb_reason(p_reason text)
  returns text
  language plpgsql
  immutable
  security invoker
  set search_path = ''
as $fn$
declare
  v text := pg_catalog.btrim(coalesce(p_reason, ''));
begin
  if pg_catalog.char_length(v) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'reason_length';
  end if;
  return v;
end
$fn$;

-- Cálculo demonstrativo: por linha da proposta, a regra mais específica (serviço > produto >
-- geral) com o maior escalão (tier_min) ≤ valor líquido elegível. Linhas sem regra: taxa 0.
create function private.pb_commission_compute(p_commission_id uuid)
  returns jsonb
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  c        private.pb_commissions;
  v_set    uuid;
  v_lines  jsonb := '[]'::jsonb;
  v_total  numeric(18, 2) := 0;
  l        record;
  r        record;
  v_amount numeric(18, 2);
begin
  select * into c from private.pb_commissions where id = p_commission_id;
  select s.id into v_set from private.pb_rule_sets s where s.currency = c.currency and s.status = 'aprovada';
  if v_set is null then
    raise exception using errcode = 'PT422', message = 'no_rule_set';
  end if;
  for l in
    select pl.service_code, sc.product, pl.line_total
    from private.pt_proposal_lines pl join private.service_catalog sc on sc.code = pl.service_code
    where pl.proposal_id = c.proposal_id
    order by pl.service_code
  loop
    select rl.id, rl.rate_pct into r
    from private.pb_rule_lines rl
    where rl.rule_set_id = v_set
      and rl.tier_min <= c.net_eligible
      and (rl.service_code = l.service_code
           or (rl.service_code is null and rl.product = l.product)
           or (rl.service_code is null and rl.product is null))
    order by (rl.service_code is not null) desc, (rl.product is not null) desc, rl.tier_min desc
    limit 1;
    v_amount := case when r.id is null then 0 else pg_catalog.round(l.line_total * r.rate_pct / 100, 2) end;
    v_total := v_total + v_amount;
    v_lines := v_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'service_code', l.service_code, 'product', l.product, 'line_total', l.line_total,
      'rule_line_id', r.id, 'rate_pct', coalesce(r.rate_pct, 0), 'amount', v_amount));
    r := null;
  end loop;
  return pg_catalog.jsonb_build_object('rule_set_id', v_set, 'amount', v_total, 'lines', v_lines);
end
$fn$;

-- Proposta aprovada → comissão «por apurar» (executado no contexto da RPC comercial da M7).
create function private.pb_on_proposal_approved()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if new.status = 'aprovada' and old.status is distinct from 'aprovada' then
    insert into private.pb_commissions (partner_id, proposal_id, currency, net_eligible)
    values (new.partner_id, new.id, new.currency, new.total)
    on conflict (proposal_id) do nothing;
  end if;
  return null;
end
$fn$;
create trigger pb_on_proposal_approved after update of status on private.pt_proposals
  for each row execute function private.pb_on_proposal_approved();

-- Cessação (PP08) → cancela demonstrações e recuperações de MFA abertas; comissões preservadas.
create function private.pb_on_partner_ceased()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if new.status = 'cessado' and old.status is distinct from 'cessado' then
    update private.pb_demos
       set status = 'cancelado', reason = 'Cessação da parceria', decided_by = private.jwt_sub(),
           decided_at = pg_catalog.now(), version = version + 1
     where partner_id = new.id and status in ('pedido', 'agendado');
    update private.pb_mfa_recoveries
       set status = 'cancelado', decided_by = coalesce(decided_by, private.jwt_sub()),
           decided_at = coalesce(decided_at, pg_catalog.now()),
           decision_reason = coalesce(decision_reason, 'Cessação da parceria')
     where partner_id = new.id and status in ('pedido', 'aprovado');
  end if;
  return null;
end
$fn$;
create trigger pb_on_partner_ceased after update of status on private.pt_partners
  for each row execute function private.pb_on_partner_ceased();

-- -----------------------------------------------------------------------------
-- 5. RPCs — parceiro
-- -----------------------------------------------------------------------------

-- Estado do MFA do parceiro (aal1 permitido: orienta a inscrição/verificação e a recuperação).
create function public.pb_mfa_status()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  v_pid uuid;
  v_rec record;
begin
  select pt.id into v_pid from private.pt_partners pt where pt.user_id = v_uid;
  if v_pid is not null then
    select r.id, r.status, r.origin, r.created_at into v_rec
    from private.pb_mfa_recoveries r where r.partner_id = v_pid and r.status in ('pedido', 'aprovado');
  end if;
  return pg_catalog.jsonb_build_object(
    'entitled', v_pid is not null and private.pb_is_entitled_partner(v_pid),
    'aal2', coalesce(private.jwt_aal() = 'aal2', false),
    'recovery', case when v_rec.id is not null then pg_catalog.jsonb_build_object(
      'id', v_rec.id, 'status', v_rec.status, 'origin', v_rec.origin, 'created_at', v_rec.created_at) end);
end
$fn$;

-- Pedido de recuperação do MFA (dispositivo perdido): aal1, parceiro activo com factor verificado.
create function public.pb_request_mfa_recovery(p_reason text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_reason text := private.pb_reason(p_reason);
  v_pid    uuid;
  v_id     uuid := pg_catalog.gen_random_uuid();
begin
  select pt.id into v_pid from private.pt_partners pt where pt.user_id = v_uid;
  if v_pid is null or not private.pb_is_entitled_partner(v_pid) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if exists (select 1 from private.pb_mfa_recoveries r where r.partner_id = v_pid and r.status in ('pedido', 'aprovado')) then
    raise exception using errcode = 'PT409', message = 'already_open';
  end if;
  insert into private.pb_mfa_recoveries (id, partner_id, user_id, origin, reason, status, requested_by)
  values (v_id, v_pid, v_uid, 'pedido', v_reason, 'pedido', v_uid);
  perform private.pt_add_event(v_pid, 'mfa_recovery', v_id, 'mfa_recovery_requested', null, 'pedido', null);
  perform private.write_audit('pb_mfa_recovery_requested', 'pb_mfa_recovery', v_id::text, null,
                              pg_catalog.jsonb_build_object('origin', 'pedido'));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'pedido');
end
$fn$;

-- PP05: comissões próprias (demonstrativas). Valores só depois de apuradas.
create function public.pb_my_commissions()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', c.id, 'proposal_reference', p.reference, 'currency', c.currency,
             'net_eligible', c.net_eligible, 'status', c.status,
             'amount', case when c.status in ('apurada', 'aprovada') then c.amount end,
             'created_at', c.created_at, 'approved_at', c.approved_at,
             'void_reason', case when c.status = 'anulada' then c.void_reason end)
           order by c.created_at desc)
    from private.pb_commissions c join private.pt_proposals p on p.id = c.proposal_id
    where c.partner_id = v_pid), '[]'::jsonb);
end
$fn$;

-- Confidencialidade comercial (adenda KG-B05): as condições de comissão (regras aprovadas em vigor)
-- só são visíveis ao parceiro aprovado, com MFA (aal2, via pt_require_partner) e contrato válido.
-- Nunca expostas a anónimos, clientes, catálogo público ou parceiros sem contrato.
create function public.pb_my_commission_terms()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  if not private.pt_agreement_valid(v_pid, 'contrato') then
    raise exception using errcode = 'PT422', message = 'contract_required';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'currency', s.currency, 'version', s.version, 'approved_at', s.approved_at,
             'lines', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                   'product', l.product, 'service_code', l.service_code,
                                   'tier_min', l.tier_min, 'rate_pct', l.rate_pct)
                                 order by l.service_code nulls last, l.product nulls last, l.tier_min)
                                from private.pb_rule_lines l where l.rule_set_id = s.id), '[]'::jsonb))
           order by s.currency)
    from private.pb_rule_sets s
    where s.status = 'aprovada'), '[]'::jsonb);
end
$fn$;

-- PP06: biblioteca visível (aprovada; perfil e produto) com o progresso próprio.
create function public.pb_my_library(p_product text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid      uuid := private.pt_require_partner();
  v_contract boolean;
begin
  if p_product is not null and p_product not in ('hcm', 'core', 'pos', 'websites', 'servicos') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  v_contract := private.pt_agreement_valid(v_pid, 'contrato');
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', m.id, 'kind', m.kind, 'title', m.title, 'summary', m.summary, 'url', m.url,
             'products', m.products, 'audience', m.audience, 'pass_pct', m.pass_pct,
             'questions', (select count(*) from private.pb_quiz_questions q where q.material_id = m.id),
             'progress', (select pg_catalog.jsonb_build_object('status', t.status, 'attempts', t.attempts,
                                                             'best_score', t.best_score, 'completed_at', t.completed_at)
                          from private.pb_training t where t.partner_id = v_pid and t.material_id = m.id))
           order by m.kind, m.title)
    from private.pb_materials m
    where m.status = 'aprovado'
      and (m.audience = 'todos' or v_contract)
      and (p_product is null or cardinality(m.products) = 0 or p_product = any (m.products))), '[]'::jsonb);
end
$fn$;

-- Curso visível ao parceiro (perguntas sem a resposta correcta).
create function private.pb_visible_course(p_pid uuid, p_material_id uuid)
  returns private.pb_materials
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  m private.pb_materials;
begin
  select * into m from private.pb_materials where id = p_material_id and status = 'aprovado' and kind = 'curso';
  if m.id is null or (m.audience = 'com_contrato' and not private.pt_agreement_valid(p_pid, 'contrato')) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return m;
end
$fn$;

create function public.pb_training(p_material_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
  m     private.pb_materials := private.pb_visible_course(v_pid, p_material_id);
begin
  return pg_catalog.jsonb_build_object(
    'id', m.id, 'title', m.title, 'summary', m.summary, 'url', m.url, 'pass_pct', m.pass_pct,
    'questions', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                             'position', q.position, 'prompt', q.prompt, 'options', q.options) order by q.position)
                           from private.pb_quiz_questions q where q.material_id = m.id), '[]'::jsonb),
    'progress', (select pg_catalog.jsonb_build_object('status', t.status, 'attempts', t.attempts,
                                                    'last_score', t.last_score, 'best_score', t.best_score,
                                                    'started_at', t.started_at, 'completed_at', t.completed_at)
                 from private.pb_training t where t.partner_id = v_pid and t.material_id = m.id));
end
$fn$;

create function public.pb_training_start(p_material_id uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
  m     private.pb_materials := private.pb_visible_course(v_pid, p_material_id);
begin
  insert into private.pb_training (partner_id, material_id) values (v_pid, m.id)
  on conflict (partner_id, material_id) do nothing;
  if found then
    perform private.pt_add_event(v_pid, 'training', m.id, 'training_started', null, 'em_curso', null);
  end if;
  return pg_catalog.jsonb_build_object('status', (select t.status from private.pb_training t
                                                  where t.partner_id = v_pid and t.material_id = m.id));
end
$fn$;

-- Avaliação básica: pontuação = respostas certas / perguntas; conclusão quando ≥ pass_pct.
create function public.pb_training_submit(p_material_id uuid, p_answers integer[])
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid     uuid := private.pt_require_partner();
  m         private.pb_materials := private.pb_visible_course(v_pid, p_material_id);
  v_total   integer;
  v_right   integer;
  v_score   integer;
  v_passed  boolean;
  t         private.pb_training;
begin
  select count(*) into v_total from private.pb_quiz_questions q where q.material_id = m.id;
  if v_total = 0 or p_answers is null or cardinality(p_answers) <> v_total then
    raise exception using errcode = '22023', message = 'invalid_answers';
  end if;
  select count(*) into v_right
  from private.pb_quiz_questions q
  where q.material_id = m.id
    and p_answers[q.position] = q.correct_index;
  v_score := (v_right * 100) / v_total;
  v_passed := v_score >= m.pass_pct;
  insert into private.pb_training (partner_id, material_id) values (v_pid, m.id)
  on conflict (partner_id, material_id) do nothing;
  select * into t from private.pb_training where partner_id = v_pid and material_id = m.id for update;
  update private.pb_training
     set attempts = attempts + 1, last_score = v_score, best_score = greatest(coalesce(best_score, 0), v_score),
         status = case when v_passed or status = 'concluido' then 'concluido' else 'em_curso' end,
         completed_at = case when completed_at is null and v_passed then pg_catalog.now() else completed_at end
   where partner_id = v_pid and material_id = m.id;
  if v_passed and t.status <> 'concluido' then
    perform private.pt_add_event(v_pid, 'training', m.id, 'training_completed', 'em_curso', 'concluido', null);
  end if;
  return pg_catalog.jsonb_build_object('score', v_score, 'passed', v_passed, 'pass_pct', m.pass_pct);
end
$fn$;

-- PP07: pedido de demonstração (produto; oportunidade própria e aberta, opcional).
create function public.pb_request_demo(p_product text, p_opportunity_id uuid, p_preferred_at timestamptz, p_notes text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid   uuid := private.pt_require_partner();
  v_notes text := nullif(pg_catalog.btrim(coalesce(p_notes, '')), '');
  v_id    uuid := pg_catalog.gen_random_uuid();
  o       record;
begin
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites', 'servicos') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if p_preferred_at is null or p_preferred_at <= pg_catalog.now() or p_preferred_at > pg_catalog.now() + interval '365 days' then
    raise exception using errcode = '22023', message = 'invalid_date';
  end if;
  if v_notes is not null and pg_catalog.char_length(v_notes) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'invalid_notes';
  end if;
  if p_opportunity_id is not null then
    select op.id, op.product, op.stage into o from private.pt_opportunities op
    where op.id = p_opportunity_id and op.partner_id = v_pid;
    if o.id is null then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    if o.stage not in ('identificada', 'qualificada', 'em_negociacao') or o.product <> p_product then
      raise exception using errcode = 'PT422', message = 'opportunity_not_eligible';
    end if;
  end if;
  if (select count(*) from private.pb_demos d where d.partner_id = v_pid and d.status in ('pedido', 'agendado')) >= 10 then
    raise exception using errcode = 'PT429', message = 'too_many_open_demos';
  end if;
  insert into private.pb_demos (id, partner_id, opportunity_id, product, preferred_at, notes)
  values (v_id, v_pid, p_opportunity_id, p_product, p_preferred_at, v_notes);
  perform private.pt_add_event(v_pid, 'demo', v_id, 'demo_requested', null, 'pedido', null);
  perform private.write_audit('pb_demo_requested', 'pb_demo', v_id::text, null,
                              pg_catalog.jsonb_build_object('product', p_product));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'pedido');
end
$fn$;

create function public.pb_my_demos()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', d.id, 'product', d.product, 'preferred_at', d.preferred_at, 'notes', d.notes,
             'status', d.status, 'scheduled_at', d.scheduled_at, 'reason', d.reason, 'version', d.version,
             'opportunity_reference', (select o.reference from private.pt_opportunities o where o.id = d.opportunity_id),
             'environment', case when d.status = 'agendado' then
               (select pg_catalog.jsonb_build_object('name', e.name, 'url', e.url)
                from private.pb_demo_envs e where e.id = d.env_id) end,
             'created_at', d.created_at)
           order by d.created_at desc)
    from private.pb_demos d where d.partner_id = v_pid), '[]'::jsonb);
end
$fn$;

create function public.pb_cancel_demo(p_id uuid, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid    uuid := private.pt_require_partner();
  v_reason text := private.pb_reason(p_reason);
  d        private.pb_demos;
begin
  select * into d from private.pb_demos where id = p_id and partner_id = v_pid for update;
  if d.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if d.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if d.status not in ('pedido', 'agendado') then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  update private.pb_demos set status = 'cancelado', reason = v_reason, version = version + 1 where id = d.id;
  perform private.pt_add_event(v_pid, 'demo', d.id, 'demo_cancelled', d.status, 'cancelado', v_reason);
  return pg_catalog.jsonb_build_object('id', d.id, 'status', 'cancelado');
end
$fn$;

-- PP07: suporte do parceiro no Service Desk G2, na organização de que é titular.
create function public.pb_open_support(
  p_service_code text, p_kind text, p_category text, p_subject text, p_description text,
  p_impact text, p_urgency text, p_idempotency_key uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_pid     uuid := private.pt_require_partner();
  v_account uuid;
  v_result  jsonb;
  v_ticket  uuid;
begin
  select am.account_id into v_account
  from public.account_members am
  where am.user_id = private.jwt_sub() and am.member_role = 'titular' and am.revoked_at is null
  order by am.created_at
  limit 1;
  if v_account is null then
    raise exception using errcode = 'PT422', message = 'no_account';
  end if;
  v_result := public.sd_create_ticket(v_account, p_service_code, p_kind, p_category, p_subject, p_description,
                                      p_impact, p_urgency, p_idempotency_key);
  v_ticket := (v_result ->> 'id')::uuid;
  insert into private.pb_support_links (ticket_id, partner_id) values (v_ticket, v_pid)
  on conflict (ticket_id) do nothing;
  if found then
    perform private.pt_add_event(v_pid, 'support', v_ticket, 'support_opened', null, null, null);
  end if;
  return v_result;
end
$fn$;

create function public.pb_my_support()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_pid uuid := private.pt_require_partner();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', t.id, 'reference', t.reference, 'subject', t.subject, 'status', t.status,
             'service_code', t.service_code, 'created_at', t.created_at)
           order by l.created_at desc)
    from private.pb_support_links l join private.sd_tickets t on t.id = l.ticket_id
    where l.partner_id = v_pid), '[]'::jsonb);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 6. RPCs — admin: recuperação e revogação do MFA de parceiros (R-G3-05)
-- -----------------------------------------------------------------------------
create function public.pb_admin_mfa_recoveries(p_only_open boolean)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pb_require_admin();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', r.id, 'partner_id', r.partner_id, 'partner_name', pt.display_name, 'origin', r.origin,
             'reason', r.reason, 'status', r.status, 'created_at', r.created_at, 'decided_at', r.decided_at,
             'decision_reason', r.decision_reason, 'executed_at', r.executed_at)
           order by r.created_at desc)
    from private.pb_mfa_recoveries r join private.pt_partners pt on pt.id = r.partner_id
    where not coalesce(p_only_open, true) or r.status in ('pedido', 'aprovado')), '[]'::jsonb);
end
$fn$;

create function public.pb_admin_decide_mfa_recovery(p_id uuid, p_approve boolean, p_reason text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pb_require_admin();
  v_reason text := private.pb_reason(p_reason);
  r        private.pb_mfa_recoveries;
  v_to     text := case when p_approve then 'aprovado' else 'recusado' end;
begin
  if p_approve is null then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  select * into r from private.pb_mfa_recoveries where id = p_id for update;
  if r.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if r.status <> 'pedido' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if r.user_id = v_uid then
    raise exception using errcode = 'PT422', message = 'segregation_required';
  end if;
  update private.pb_mfa_recoveries
     set status = v_to, decided_by = v_uid, decided_at = pg_catalog.now(), decision_reason = v_reason
   where id = r.id;
  perform private.pt_add_event(r.partner_id, 'mfa_recovery', r.id, 'mfa_recovery_decided', 'pedido', v_to, v_reason);
  perform private.write_audit('pb_mfa_recovery_decided', 'pb_mfa_recovery', r.id::text,
                              pg_catalog.jsonb_build_object('status', 'pedido'),
                              pg_catalog.jsonb_build_object('status', v_to));
  return pg_catalog.jsonb_build_object('id', r.id, 'status', v_to);
end
$fn$;

-- Revogação: o admin abre directamente uma reposição aprovada (p. ex. dispositivo comprometido).
create function public.pb_admin_revoke_partner_mfa(p_partner_id uuid, p_reason text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pb_require_admin();
  v_reason text := private.pb_reason(p_reason);
  pt       private.pt_partners;
  v_id     uuid := pg_catalog.gen_random_uuid();
begin
  select * into pt from private.pt_partners where id = p_partner_id;
  if pt.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if exists (select 1 from private.pb_mfa_recoveries r where r.partner_id = pt.id and r.status in ('pedido', 'aprovado')) then
    raise exception using errcode = 'PT409', message = 'already_open';
  end if;
  insert into private.pb_mfa_recoveries (id, partner_id, user_id, origin, reason, status, requested_by,
                                         decided_by, decided_at, decision_reason)
  values (v_id, pt.id, pt.user_id, 'revogacao', v_reason, 'aprovado', v_uid, v_uid, pg_catalog.now(), v_reason);
  perform private.pt_add_event(pt.id, 'mfa_recovery', v_id, 'mfa_revoked', null, 'aprovado', v_reason);
  perform private.write_audit('pb_mfa_revoked', 'pb_mfa_recovery', v_id::text, null,
                              pg_catalog.jsonb_build_object('origin', 'revogacao'));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'aprovado');
end
$fn$;

-- Bilhete para a ferramenta operacional: só reposições aprovadas e por executar.
create function public.pb_admin_mfa_recovery_ticket(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pb_require_admin();
  r     private.pb_mfa_recoveries;
begin
  select * into r from private.pb_mfa_recoveries where id = p_id;
  if r.id is null or r.status <> 'aprovado' then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return pg_catalog.jsonb_build_object('id', r.id, 'user_id', r.user_id);
end
$fn$;

-- Conclusão: chamada pela ferramenta operacional DEPOIS de confirmar, pela API Admin do Auth,
-- que o utilizador já não tem factores TOTP.
create function public.pb_admin_complete_mfa_recovery(p_id uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pb_require_admin();
  r     private.pb_mfa_recoveries;
begin
  select * into r from private.pb_mfa_recoveries where id = p_id for update;
  if r.id is null or r.status <> 'aprovado' then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  update private.pb_mfa_recoveries set status = 'executado', executed_by = v_uid, executed_at = pg_catalog.now()
   where id = r.id;
  perform private.pt_add_event(r.partner_id, 'mfa_recovery', r.id, 'mfa_recovery_executed', 'aprovado', 'executado', null);
  perform private.write_audit('pb_mfa_recovery_executed', 'pb_mfa_recovery', r.id::text,
                              pg_catalog.jsonb_build_object('status', 'aprovado'),
                              pg_catalog.jsonb_build_object('status', 'executado'));
  return pg_catalog.jsonb_build_object('id', r.id, 'status', 'executado');
end
$fn$;

-- -----------------------------------------------------------------------------
-- 7. RPCs — comercial: regras e comissões (PP05)
-- -----------------------------------------------------------------------------
create function public.pb_admin_rule_sets(p_currency text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', s.id, 'currency', s.currency, 'version', s.version, 'status', s.status, 'notes', s.notes,
             'prepared_by_self', s.prepared_by = v_uid, 'prepared_at', s.prepared_at, 'approved_at', s.approved_at,
             'approval_reason', s.approval_reason,
             'lines', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                   'id', l.id, 'product', l.product, 'service_code', l.service_code,
                                   'tier_min', l.tier_min, 'rate_pct', l.rate_pct)
                                 order by l.service_code nulls last, l.product nulls last, l.tier_min)
                                from private.pb_rule_lines l where l.rule_set_id = s.id), '[]'::jsonb))
           order by s.currency, s.version desc)
    from private.pb_rule_sets s
    where p_currency is null or s.currency = p_currency), '[]'::jsonb);
end
$fn$;

create function public.pb_admin_rule_set_create(p_currency text, p_notes text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.pt_require_commercial();
  v_notes   text := nullif(pg_catalog.btrim(coalesce(p_notes, '')), '');
  v_version integer;
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  if p_currency is null or p_currency not in ('AOA', 'BRL') then
    raise exception using errcode = '22023', message = 'invalid_currency';
  end if;
  if v_notes is not null and pg_catalog.char_length(v_notes) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'invalid_notes';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pb_rules:' || p_currency));
  if exists (select 1 from private.pb_rule_sets s where s.currency = p_currency and s.status = 'rascunho') then
    raise exception using errcode = 'PT409', message = 'draft_exists';
  end if;
  select coalesce(max(s.version), 0) + 1 into v_version from private.pb_rule_sets s where s.currency = p_currency;
  insert into private.pb_rule_sets (id, currency, version, notes, prepared_by)
  values (v_id, p_currency, v_version, v_notes, v_uid);
  perform private.write_audit('pb_rule_set_created', 'pb_rule_set', v_id::text, null,
                              pg_catalog.jsonb_build_object('currency', p_currency, 'version', v_version));
  return pg_catalog.jsonb_build_object('id', v_id, 'version', v_version);
end
$fn$;

create function public.pb_admin_rule_line_add(
  p_rule_set_id uuid, p_product text, p_service_code text, p_tier_min numeric, p_rate_pct numeric)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  s     private.pb_rule_sets;
  v_id  uuid := pg_catalog.gen_random_uuid();
begin
  select * into s from private.pb_rule_sets where id = p_rule_set_id for update;
  if s.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if s.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'rule_set_locked';
  end if;
  if p_product is not null and p_product not in ('hcm', 'core', 'pos', 'websites', 'servicos') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if p_service_code is not null and not exists (select 1 from private.service_catalog c where c.code = p_service_code) then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;
  if p_product is not null and p_service_code is not null then
    raise exception using errcode = '22023', message = 'invalid_scope';
  end if;
  if p_tier_min is null or p_tier_min < 0 or p_tier_min > 999999999999.99 or p_tier_min <> pg_catalog.round(p_tier_min, 2) then
    raise exception using errcode = '22023', message = 'invalid_tier_min';
  end if;
  if p_rate_pct is null or p_rate_pct <= 0 or p_rate_pct > 100 or p_rate_pct <> pg_catalog.round(p_rate_pct, 2) then
    raise exception using errcode = '22023', message = 'invalid_rate';
  end if;
  insert into private.pb_rule_lines (id, rule_set_id, product, service_code, tier_min, rate_pct, created_by)
  values (v_id, s.id, p_product, p_service_code, p_tier_min, p_rate_pct, v_uid);
  -- Confidencialidade comercial: alterações das regras auditadas (audit_log só legível por admin).
  perform private.write_audit('pb_rule_line_added', 'pb_rule_set', s.id::text, null,
                              pg_catalog.jsonb_build_object('line_id', v_id, 'product', p_product,
                                                            'service_code', p_service_code, 'tier_min', p_tier_min,
                                                            'rate_pct', p_rate_pct));
  return pg_catalog.jsonb_build_object('id', v_id);
exception when unique_violation then
  raise exception using errcode = 'PT409', message = 'duplicate_rule';
end
$fn$;

create function public.pb_admin_rule_line_remove(p_line_id uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  v_set uuid;
begin
  select l.rule_set_id into v_set from private.pb_rule_lines l where l.id = p_line_id;
  if v_set is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not exists (select 1 from private.pb_rule_sets s where s.id = v_set and s.status = 'rascunho') then
    raise exception using errcode = 'PT422', message = 'rule_set_locked';
  end if;
  delete from private.pb_rule_lines where id = p_line_id;
  perform private.write_audit('pb_rule_line_removed', 'pb_rule_set', v_set::text, null,
                              pg_catalog.jsonb_build_object('line_id', p_line_id));
  return pg_catalog.jsonb_build_object('id', p_line_id, 'removed', true);
end
$fn$;

-- Aprovação (segregação): quem preparou o conjunto ou acrescentou linhas não aprova.
create function public.pb_admin_rule_set_approve(p_rule_set_id uuid, p_reason text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v_reason text := private.pb_reason(p_reason);
  s        private.pb_rule_sets;
  v_prev   uuid;
begin
  select * into s from private.pb_rule_sets where id = p_rule_set_id for update;
  if s.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if s.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if s.prepared_by = v_uid or exists (select 1 from private.pb_rule_lines l where l.rule_set_id = s.id and l.created_by = v_uid) then
    raise exception using errcode = 'PT422', message = 'segregation_required';
  end if;
  if not exists (select 1 from private.pb_rule_lines l where l.rule_set_id = s.id) then
    raise exception using errcode = 'PT422', message = 'rule_set_empty';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.pb_rules:' || s.currency));
  update private.pb_rule_sets set status = 'substituida', superseded_at = pg_catalog.now()
   where currency = s.currency and status = 'aprovada'
  returning id into v_prev;
  update private.pb_rule_sets
     set status = 'aprovada', approved_by = v_uid, approved_at = pg_catalog.now(), approval_reason = v_reason
   where id = s.id;
  perform private.write_audit('pb_rule_set_approved', 'pb_rule_set', s.id::text,
                              case when v_prev is not null then pg_catalog.jsonb_build_object('superseded', v_prev) end,
                              pg_catalog.jsonb_build_object('currency', s.currency, 'version', s.version));
  return pg_catalog.jsonb_build_object('id', s.id, 'status', 'aprovada');
end
$fn$;

create function public.pb_admin_commissions(p_status text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('por_apurar', 'apurada', 'aprovada', 'anulada') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', c.id, 'partner_id', c.partner_id, 'partner_name', pt.display_name,
             'proposal_id', c.proposal_id, 'proposal_reference', p.reference, 'currency', c.currency,
             'net_eligible', c.net_eligible, 'status', c.status, 'amount', c.amount, 'breakdown', c.breakdown,
             'rule_set_version', (select s.version from private.pb_rule_sets s where s.id = c.rule_set_id),
             'prepared_by_self', c.prepared_by = v_uid, 'prepared_at', c.prepared_at,
             'approved_at', c.approved_at, 'approval_reason', c.approval_reason,
             'void_reason', c.void_reason, 'version', c.version, 'created_at', c.created_at)
           order by c.created_at desc)
    from private.pb_commissions c
    join private.pt_partners pt on pt.id = c.partner_id
    join private.pt_proposals p on p.id = c.proposal_id
    where p_status is null or c.status = p_status), '[]'::jsonb);
end
$fn$;

create function public.pb_admin_commission_calculate(p_id uuid, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.pt_require_commercial();
  c      private.pb_commissions;
  v_calc jsonb;
begin
  select * into c from private.pb_commissions where id = p_id for update;
  if c.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if c.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if c.status <> 'por_apurar' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  v_calc := private.pb_commission_compute(c.id);
  update private.pb_commissions
     set status = 'apurada', rule_set_id = (v_calc ->> 'rule_set_id')::uuid, amount = (v_calc ->> 'amount')::numeric,
         breakdown = v_calc -> 'lines', prepared_by = v_uid, prepared_at = pg_catalog.now(), version = version + 1
   where id = c.id;
  perform private.pt_add_event(c.partner_id, 'commission', c.id, 'commission_calculated', 'por_apurar', 'apurada', null);
  perform private.write_audit('pb_commission_calculated', 'pb_commission', c.id::text,
                              pg_catalog.jsonb_build_object('status', 'por_apurar'),
                              pg_catalog.jsonb_build_object('status', 'apurada', 'amount', v_calc -> 'amount',
                                                            'currency', c.currency));
  return pg_catalog.jsonb_build_object('id', c.id, 'status', 'apurada', 'amount', v_calc -> 'amount');
end
$fn$;

create function public.pb_admin_commission_approve(p_id uuid, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v_reason text := private.pb_reason(p_reason);
  c        private.pb_commissions;
begin
  select * into c from private.pb_commissions where id = p_id for update;
  if c.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if c.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if c.status <> 'apurada' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if c.prepared_by = v_uid then
    raise exception using errcode = 'PT422', message = 'segregation_required';
  end if;
  update private.pb_commissions
     set status = 'aprovada', approved_by = v_uid, approved_at = pg_catalog.now(), approval_reason = v_reason,
         version = version + 1
   where id = c.id;
  perform private.pt_add_event(c.partner_id, 'commission', c.id, 'commission_approved', 'apurada', 'aprovada', v_reason);
  perform private.write_audit('pb_commission_approved', 'pb_commission', c.id::text,
                              pg_catalog.jsonb_build_object('status', 'apurada'),
                              pg_catalog.jsonb_build_object('status', 'aprovada'));
  return pg_catalog.jsonb_build_object('id', c.id, 'status', 'aprovada');
end
$fn$;

create function public.pb_admin_commission_void(p_id uuid, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v_reason text := private.pb_reason(p_reason);
  c        private.pb_commissions;
begin
  select * into c from private.pb_commissions where id = p_id for update;
  if c.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if c.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if c.status = 'anulada' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  update private.pb_commissions
     set status = 'anulada', voided_by = v_uid, voided_at = pg_catalog.now(), void_reason = v_reason,
         version = version + 1
   where id = c.id;
  perform private.pt_add_event(c.partner_id, 'commission', c.id, 'commission_voided', c.status, 'anulada', v_reason);
  perform private.write_audit('pb_commission_voided', 'pb_commission', c.id::text,
                              pg_catalog.jsonb_build_object('status', c.status),
                              pg_catalog.jsonb_build_object('status', 'anulada'));
  return pg_catalog.jsonb_build_object('id', c.id, 'status', 'anulada');
end
$fn$;

-- -----------------------------------------------------------------------------
-- 8. RPCs — comercial: biblioteca e formação (PP06)
-- -----------------------------------------------------------------------------
create function public.pb_admin_materials()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', m.id, 'kind', m.kind, 'title', m.title, 'summary', m.summary, 'url', m.url,
             'products', m.products, 'audience', m.audience, 'pass_pct', m.pass_pct, 'status', m.status,
             'prepared_by_self', m.prepared_by = v_uid, 'created_at', m.created_at, 'approved_at', m.approved_at,
             'retire_reason', m.retire_reason, 'version', m.version,
             'completions', (select count(*) from private.pb_training t where t.material_id = m.id and t.status = 'concluido'),
             'questions', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                       'id', q.id, 'position', q.position, 'prompt', q.prompt, 'options', q.options,
                                       'correct_index', q.correct_index) order by q.position)
                                    from private.pb_quiz_questions q where q.material_id = m.id), '[]'::jsonb))
           order by m.status, m.kind, m.title)
    from private.pb_materials m), '[]'::jsonb);
end
$fn$;

create function public.pb_admin_material_create(
  p_kind text, p_title text, p_summary text, p_url text, p_products text[], p_audience text, p_pass_pct integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.pt_require_commercial();
  v_title   text := pg_catalog.btrim(coalesce(p_title, ''));
  v_summary text := pg_catalog.btrim(coalesce(p_summary, ''));
  v_url     text := pg_catalog.btrim(coalesce(p_url, ''));
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  if p_kind is null or p_kind not in ('material', 'curso') then
    raise exception using errcode = '22023', message = 'invalid_material_kind';
  end if;
  if pg_catalog.char_length(v_title) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if pg_catalog.char_length(v_summary) not between 3 and 1000 then
    raise exception using errcode = '22023', message = 'invalid_summary';
  end if;
  if pg_catalog.char_length(v_url) > 500 or v_url !~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^[:space:]<>"]*)?$'
     or v_url ~* '/storage/v1/' then
    raise exception using errcode = '22023', message = 'invalid_url';
  end if;
  if p_products is null or not (p_products <@ array['hcm', 'core', 'pos', 'websites', 'servicos']::text[]) then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if p_audience is null or p_audience not in ('todos', 'com_contrato') then
    raise exception using errcode = '22023', message = 'invalid_audience';
  end if;
  if (p_kind = 'curso' and (p_pass_pct is null or p_pass_pct not between 1 and 100))
     or (p_kind = 'material' and p_pass_pct is not null) then
    raise exception using errcode = '22023', message = 'invalid_pass_pct';
  end if;
  insert into private.pb_materials (id, kind, title, summary, url, products, audience, pass_pct, prepared_by)
  values (v_id, p_kind, v_title, v_summary, v_url, (select coalesce(array_agg(distinct x order by x), '{}')
                                                     from unnest(p_products) x), p_audience, p_pass_pct, v_uid);
  perform private.write_audit('pb_material_created', 'pb_material', v_id::text, null,
                              pg_catalog.jsonb_build_object('kind', p_kind, 'audience', p_audience));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'rascunho');
end
$fn$;

create function public.pb_admin_quiz_add(p_material_id uuid, p_prompt text, p_options text[], p_correct_index integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.pt_require_commercial();
  v_prompt  text := pg_catalog.btrim(coalesce(p_prompt, ''));
  m         private.pb_materials;
  v_options text[];
  v_pos     integer;
  v_id      uuid := pg_catalog.gen_random_uuid();
begin
  select * into m from private.pb_materials where id = p_material_id for update;
  if m.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if m.kind <> 'curso' or m.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'material_locked';
  end if;
  if pg_catalog.char_length(v_prompt) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'invalid_prompt';
  end if;
  select array_agg(pg_catalog.btrim(o) order by ord) into v_options
  from unnest(p_options) with ordinality as x(o, ord);
  if v_options is null or cardinality(v_options) not between 2 and 6
     or exists (select 1 from unnest(v_options) o where pg_catalog.char_length(o) not between 1 and 200) then
    raise exception using errcode = '22023', message = 'invalid_options';
  end if;
  if p_correct_index is null or p_correct_index < 0 or p_correct_index >= cardinality(v_options) then
    raise exception using errcode = '22023', message = 'invalid_correct_index';
  end if;
  select coalesce(max(q.position), 0) + 1 into v_pos from private.pb_quiz_questions q where q.material_id = m.id;
  insert into private.pb_quiz_questions (id, material_id, position, prompt, options, correct_index, created_by)
  values (v_id, m.id, v_pos, v_prompt, v_options, p_correct_index, v_uid);
  return pg_catalog.jsonb_build_object('id', v_id, 'position', v_pos);
end
$fn$;

-- Aprovação (segregação): quem preparou o material ou escreveu perguntas não aprova.
create function public.pb_admin_material_approve(p_id uuid, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  m     private.pb_materials;
begin
  select * into m from private.pb_materials where id = p_id for update;
  if m.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if m.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if m.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if m.prepared_by = v_uid
     or exists (select 1 from private.pb_quiz_questions q where q.material_id = m.id and q.created_by = v_uid) then
    raise exception using errcode = 'PT422', message = 'segregation_required';
  end if;
  if m.kind = 'curso' and not exists (select 1 from private.pb_quiz_questions q where q.material_id = m.id) then
    raise exception using errcode = 'PT422', message = 'course_without_questions';
  end if;
  update private.pb_materials
     set status = 'aprovado', approved_by = v_uid, approved_at = pg_catalog.now(), version = version + 1
   where id = m.id;
  perform private.write_audit('pb_material_approved', 'pb_material', m.id::text,
                              pg_catalog.jsonb_build_object('status', 'rascunho'),
                              pg_catalog.jsonb_build_object('status', 'aprovado'));
  return pg_catalog.jsonb_build_object('id', m.id, 'status', 'aprovado');
end
$fn$;

create function public.pb_admin_material_retire(p_id uuid, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v_reason text := private.pb_reason(p_reason);
  m        private.pb_materials;
begin
  select * into m from private.pb_materials where id = p_id for update;
  if m.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if m.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if m.status = 'retirado' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  update private.pb_materials
     set status = 'retirado', retired_by = v_uid, retired_at = pg_catalog.now(), retire_reason = v_reason,
         version = version + 1
   where id = m.id;
  perform private.write_audit('pb_material_retired', 'pb_material', m.id::text,
                              pg_catalog.jsonb_build_object('status', m.status),
                              pg_catalog.jsonb_build_object('status', 'retirado'));
  return pg_catalog.jsonb_build_object('id', m.id, 'status', 'retirado');
end
$fn$;

-- -----------------------------------------------------------------------------
-- 9. RPCs — demonstrações (PP07): ambientes (admin) e pedidos (comercial)
-- -----------------------------------------------------------------------------
create function public.pb_admin_demo_envs()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', e.id, 'code', e.code, 'name', e.name, 'product', e.product, 'url', e.url,
             'synthetic', e.synthetic, 'active', e.active, 'authorized_at', e.authorized_at)
           order by e.product, e.code)
    from private.pb_demo_envs e), '[]'::jsonb);
end
$fn$;

-- Só o admin autoriza ambientes, e só sintéticos (a tabela recusa synthetic = false).
create function public.pb_admin_demo_env_upsert(p_code text, p_name text, p_product text, p_url text, p_active boolean)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.pb_require_admin();
  v_code text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_code, '')));
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_url  text := pg_catalog.btrim(coalesce(p_url, ''));
  v_id   uuid;
begin
  if v_code !~ '^[a-z][a-z0-9_-]{2,39}$' then
    raise exception using errcode = '22023', message = 'invalid_env_code';
  end if;
  if pg_catalog.char_length(v_name) not between 3 and 120 then
    raise exception using errcode = '22023', message = 'invalid_env_name';
  end if;
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites', 'servicos') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if pg_catalog.char_length(v_url) > 500 or v_url !~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^[:space:]<>"]*)?$'
     or v_url ~* '/storage/v1/' then
    raise exception using errcode = '22023', message = 'invalid_url';
  end if;
  insert into private.pb_demo_envs (code, name, product, url, active, authorized_by)
  values (v_code, v_name, p_product, v_url, coalesce(p_active, true), v_uid)
  on conflict (code) do update
    set name = excluded.name, product = excluded.product, url = excluded.url, active = excluded.active,
        authorized_by = excluded.authorized_by, authorized_at = pg_catalog.now(), updated_at = pg_catalog.now()
  returning id into v_id;
  perform private.write_audit('pb_demo_env_authorized', 'pb_demo_env', v_id::text, null,
                              pg_catalog.jsonb_build_object('product', p_product, 'active', coalesce(p_active, true)));
  return pg_catalog.jsonb_build_object('id', v_id);
end
$fn$;

create function public.pb_admin_demos(p_status text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('pedido', 'agendado', 'recusado', 'cancelado', 'realizado') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', d.id, 'partner_id', d.partner_id, 'partner_name', pt.display_name, 'product', d.product,
             'preferred_at', d.preferred_at, 'notes', d.notes, 'status', d.status, 'scheduled_at', d.scheduled_at,
             'environment', (select e.name from private.pb_demo_envs e where e.id = d.env_id),
             'opportunity_reference', (select o.reference from private.pt_opportunities o where o.id = d.opportunity_id),
             'reason', d.reason, 'version', d.version, 'created_at', d.created_at)
           order by d.preferred_at)
    from private.pb_demos d join private.pt_partners pt on pt.id = d.partner_id
    where p_status is null or d.status = p_status), '[]'::jsonb);
end
$fn$;

create function public.pb_admin_schedule_demo(p_id uuid, p_env_id uuid, p_scheduled_at timestamptz, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     private.pb_demos;
  e     private.pb_demo_envs;
begin
  select * into d from private.pb_demos where id = p_id for update;
  if d.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if d.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if d.status not in ('pedido', 'agendado') then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  select * into e from private.pb_demo_envs where id = p_env_id;
  if e.id is null or not e.active or not e.synthetic or e.product <> d.product then
    raise exception using errcode = 'PT422', message = 'environment_not_eligible';
  end if;
  if p_scheduled_at is null or p_scheduled_at <= pg_catalog.now() or p_scheduled_at > pg_catalog.now() + interval '365 days' then
    raise exception using errcode = '22023', message = 'invalid_date';
  end if;
  update private.pb_demos
     set status = 'agendado', env_id = e.id, scheduled_at = p_scheduled_at, decided_by = v_uid,
         decided_at = pg_catalog.now(), version = version + 1
   where id = d.id;
  perform private.pt_add_event(d.partner_id, 'demo', d.id, 'demo_scheduled', d.status, 'agendado', null);
  perform private.write_audit('pb_demo_scheduled', 'pb_demo', d.id::text,
                              pg_catalog.jsonb_build_object('status', d.status),
                              pg_catalog.jsonb_build_object('status', 'agendado'));
  return pg_catalog.jsonb_build_object('id', d.id, 'status', 'agendado');
end
$fn$;

create function public.pb_admin_refuse_demo(p_id uuid, p_reason text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  v_reason text := private.pb_reason(p_reason);
  d        private.pb_demos;
begin
  select * into d from private.pb_demos where id = p_id for update;
  if d.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if d.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if d.status not in ('pedido', 'agendado') then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  update private.pb_demos
     set status = 'recusado', reason = v_reason, decided_by = v_uid, decided_at = pg_catalog.now(), version = version + 1
   where id = d.id;
  perform private.pt_add_event(d.partner_id, 'demo', d.id, 'demo_refused', d.status, 'recusado', v_reason);
  return pg_catalog.jsonb_build_object('id', d.id, 'status', 'recusado');
end
$fn$;

create function public.pb_admin_complete_demo(p_id uuid, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     private.pb_demos;
begin
  select * into d from private.pb_demos where id = p_id for update;
  if d.id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if d.version <> coalesce(p_expected_version, -1) then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if d.status <> 'agendado' then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  update private.pb_demos set status = 'realizado', version = version + 1 where id = d.id;
  perform private.pt_add_event(d.partner_id, 'demo', d.id, 'demo_completed', 'agendado', 'realizado', null);
  return pg_catalog.jsonb_build_object('id', d.id, 'status', 'realizado');
end
$fn$;

-- -----------------------------------------------------------------------------
-- 10. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'pb\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('pb_require_admin', 'pb_reason', 'pb_commission_compute', 'pb_visible_course',
                        'pb_on_proposal_approved', 'pb_on_partner_ceased')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 11. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4–M7)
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
    where (n.nspname = 'public' and p.proname like 'pb\_%')
       or (n.nspname = 'private' and p.proname in ('pb_require_admin', 'pb_reason', 'pb_commission_compute',
                                                   'pb_visible_course'))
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
do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'pb\_%'
               and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
                    or not coalesce(p.proconfig @> array['search_path=""'], false)
                    or has_function_privilege('anon', p.oid, 'EXECUTE')
                    or has_function_privilege('service_role', p.oid, 'EXECUTE')
                    or not has_function_privilege('authenticated', p.oid, 'EXECUTE')))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
                where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'pb\_%'
                  and (not c.relrowsecurity or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')))
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M8: auto-verificação falhou';
  end if;
end
$verify$;
