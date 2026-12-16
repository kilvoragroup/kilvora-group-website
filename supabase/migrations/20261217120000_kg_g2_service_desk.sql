-- =============================================================================
-- KILVORA GROUP — KILVORA SERVICE DESK — M6 / KG-G2: G2-A (núcleo) + G2-B (SLA e gestão)
-- (documentacao/engenharia/kg-g2-service-desk.md)
--
-- Decisões aplicadas (DP-G2-01..15; Plano Director Service Desk v2.0, RF01–15 e RF19):
--   * Domínio de suporte INDEPENDENTE dos pedidos comerciais (D-1 da M5): tabelas próprias
--     private.sd_*; public.tickets e as suas RPCs não mudam.
--   * Reutiliza a fundação G1: organizações e associações (G1.R: o membro vê só os seus pedidos,
--     salvo autorização do titular), equipas (filas por produto), papéis granulares sd_n1..sd_n4,
--     sd_manager e sd_admin, MFA aal2 obrigatório para pessoal, auditoria imutável.
--   * Níveis N1–N4 = responsabilidades no fluxo, nunca acesso técnico (KSD-D14).
--   * SLA versionado (política fixada na abertura), calendários IANA AO/BR com feriados, tempo
--     útil em UTC; primeira resposta humana pública encerra o relógio; resolução é métrica
--     separada; pausa só se a política o permitir; violações nunca se apagam.
--   * Anexos BLOQUEADOS (sem tabela, sem Storage, sem parâmetro) até validação de segurança.
--   * Notificações só na caixa interna (sem e-mail); base de conhecimento com revisão.
--
-- Princípios (iguais à M2–M5):
--   * Tabelas novas só no esquema `private`, sem privilégios para os papéis da API e sem
--     políticas para eles (continuam 12). Nenhuma tabela nova na PostgREST/GraphQL.
--   * Leituras e escritas só por RPCs SECURITY DEFINER (dono portal_definer, search_path '').
--   * Auxiliares de autorização boolean, SECURITY DEFINER, dono portal_guard.
--   * Políticas RLS para portal_definer como defesa em profundidade.
--   * Auditoria imutável em private.audit_log (sem dados pessoais nem textos livres).
--   * Alterações a objectos existentes (aditivas no efeito):
--       - private.audit_log: lista de entity_type alargada;
--       - private.role_assignments e private.team_members: +1 política de leitura para
--         portal_definer cada (destinatários internos de notificações e elegibilidade);
--       - private.teams, private.team_members, private.sd_tickets: leitura de colunas mínimas por
--         portal_guard (auxiliares de autorização).
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261217120000_kg_g2_service_desk.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M6: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.account_invitations') is null
     or to_regprocedure('private.has_role(text)') is null then
    raise exception 'M6: a M5 não está aplicada';
  end if;
  if to_regclass('private.sd_tickets') is not null
     or to_regprocedure('public.sd_create_ticket(uuid,text,text,text,text,text,text,text,uuid)') is not null then
    raise exception 'M6: objectos da M6 já existem';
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
                  'sd_kb_article'));

-- -----------------------------------------------------------------------------
-- 1. Tabelas privadas (RLS activa, sem FORCE; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 1.1 Calendários contratuais (IANA) e feriados
create table private.sd_calendars (
  code        text primary key,
  name        text not null,
  timezone    text not null,
  work_start  time not null,
  work_end    time not null,
  work_days   smallint[] not null,
  constraint sd_calendars_code_format check (code ~ '^[a-z][a-z0-9_]{2,39}$'),
  constraint sd_calendars_name_len check (char_length(name) between 3 and 80),
  constraint sd_calendars_tz_len check (char_length(timezone) between 3 and 64),
  constraint sd_calendars_hours check (work_end > work_start),
  constraint sd_calendars_days check (cardinality(work_days) between 1 and 7
                                       and work_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])
);
comment on table private.sd_calendars is
  'M6: calendários de horário útil (IANA). Um dia útil = work_end - work_start.';

create table private.sd_calendar_holidays (
  calendar_code  text not null references private.sd_calendars (code) on delete restrict,
  day            date not null,
  name           text not null,
  created_by     uuid references public.profiles (id) on delete restrict,
  created_at     timestamptz not null default now(),
  -- Remoção lógica (nunca DELETE: invariante F2 da M4 e histórico dos prazos já calculados).
  active         boolean not null default true,
  removed_by     uuid references public.profiles (id) on delete restrict,
  removed_at     timestamptz,
  primary key (calendar_code, day),
  constraint sd_calendar_holidays_name_len check (char_length(name) between 3 and 80),
  constraint sd_calendar_holidays_removal_consistent check (
    (active and removed_at is null and removed_by is null) or (not active and removed_at is not null))
);

-- 1.2 Políticas SLA versionadas (imutáveis; nova versão = nova linha)
create table private.sd_sla_policies (
  id                      uuid primary key default gen_random_uuid(),
  tier                    text not null,
  version                 integer not null,
  pause_on_customer_wait  boolean not null default false,
  note                    text,
  published_by            uuid references public.profiles (id) on delete restrict,
  published_at            timestamptz not null default now(),
  constraint sd_sla_policies_tier_valid check (tier in ('standard', 'priority', 'premium')),
  constraint sd_sla_policies_version_pos check (version >= 1),
  constraint sd_sla_policies_note_len check (note is null or char_length(note) <= 500),
  constraint sd_sla_policies_tier_version_key unique (tier, version)
);
comment on table private.sd_sla_policies is
  'M6: políticas SLA por nível contratual, versionadas. A versão fica fixada no pedido ao abrir.';

create table private.sd_sla_targets (
  policy_id               uuid not null references private.sd_sla_policies (id) on delete restrict,
  priority                text not null,
  first_response_amount   integer not null,
  first_response_unit     text not null,
  resolution_amount       integer,
  resolution_unit         text,
  primary key (policy_id, priority),
  constraint sd_sla_targets_priority_valid check (priority in ('P1', 'P2', 'P3', 'P4')),
  constraint sd_sla_targets_fr_range check (first_response_amount between 1 and 1000),
  constraint sd_sla_targets_fr_unit check (first_response_unit in ('horas_uteis', 'dias_uteis')),
  constraint sd_sla_targets_res_consistent check ((resolution_amount is null) = (resolution_unit is null)),
  constraint sd_sla_targets_res_range check (resolution_amount is null or resolution_amount between 1 and 1000),
  constraint sd_sla_targets_res_unit check (resolution_unit is null or resolution_unit in ('horas_uteis', 'dias_uteis'))
);

-- 1.3 Catálogo de suporte (RF02) e configuração SLA por organização
create table private.sd_services (
  code             text primary key,
  product          text not null,
  name             text not null,
  description      text not null,
  default_team_id  uuid references private.teams (id) on delete restrict,
  active           boolean not null default true,
  sort_order       integer not null default 100,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint sd_services_code_format check (code ~ '^[a-z][a-z0-9_]{2,39}$'),
  constraint sd_services_product_valid check (product in ('hcm', 'core', 'pos', 'websites')),
  constraint sd_services_name_len check (char_length(name) between 3 and 120),
  constraint sd_services_description_len check (char_length(description) between 3 and 500)
);

create table private.sd_account_support (
  account_id     uuid primary key references public.accounts (id) on delete restrict,
  tier           text not null,
  calendar_code  text not null references private.sd_calendars (code) on delete restrict,
  set_by         uuid not null references public.profiles (id) on delete restrict,
  set_at         timestamptz not null default now(),
  constraint sd_account_support_tier_valid check (tier in ('standard', 'priority', 'premium'))
);
comment on table private.sd_account_support is
  'M6: nível contratual e calendário do suporte por organização (sem linha: standard + calendário do país).';

-- 1.4 Pedidos de suporte (RF03–RF07, RF09)
create sequence private.sd_ticket_reference_seq as bigint minvalue 1 no cycle;

create table private.sd_tickets (
  id                       uuid primary key default gen_random_uuid(),
  reference                text not null,
  account_id               uuid not null references public.accounts (id) on delete restrict,
  requester_id             uuid not null references public.profiles (id) on delete restrict,
  service_code             text not null references private.sd_services (code) on delete restrict,
  product                  text not null,
  kind                     text not null,
  category                 text,
  subject                  text not null,
  description              text not null,
  impact                   text not null,
  urgency                  text not null,
  priority                 text not null,
  priority_validated       boolean not null default false,
  status                   text not null default 'aberto',
  team_id                  uuid references private.teams (id) on delete restrict,
  assignee_id              uuid references public.profiles (id) on delete restrict,
  support_level            smallint not null default 1,
  parent_ticket_id         uuid references private.sd_tickets (id) on delete restrict,
  tier                     text not null,
  calendar_code            text not null references private.sd_calendars (code) on delete restrict,
  sla_policy_id            uuid not null references private.sd_sla_policies (id) on delete restrict,
  first_response_due_at    timestamptz not null,
  first_responded_at       timestamptz,
  first_response_breached  boolean not null default false,
  cycle                    smallint not null default 1,
  cycle_started_at         timestamptz not null default now(),
  resolution_due_at        timestamptz,
  resolution_breached      boolean not null default false,
  paused_at                timestamptz,
  resolution_summary       text,
  resolved_at              timestamptz,
  closed_at                timestamptz,
  cancelled_at             timestamptz,
  cancel_reason            text,
  version                  integer not null default 1,
  idempotency_key          uuid not null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint sd_tickets_reference_key unique (reference),
  constraint sd_tickets_idempotency_key unique (requester_id, idempotency_key),
  constraint sd_tickets_reference_format check (reference ~ '^SD-[0-9]{4}-[0-9]{6,}$'),
  constraint sd_tickets_product_valid check (product in ('hcm', 'core', 'pos', 'websites')),
  constraint sd_tickets_kind_valid check (kind in ('incidente', 'solicitacao')),
  constraint sd_tickets_category_valid check (
    (kind = 'incidente' and category is null)
    or (kind = 'solicitacao' and category in ('licenca', 'formacao', 'configuracao', 'website', 'melhoria'))),
  constraint sd_tickets_subject_len check (char_length(subject) between 3 and 160),
  constraint sd_tickets_description_len check (char_length(description) between 10 and 5000),
  constraint sd_tickets_impact_valid check (impact in ('alto', 'medio', 'baixo')),
  constraint sd_tickets_urgency_valid check (urgency in ('alta', 'media', 'baixa')),
  constraint sd_tickets_priority_valid check (priority in ('P1', 'P2', 'P3', 'P4')),
  constraint sd_tickets_status_valid check (status in ('aberto', 'triagem', 'atribuido', 'em_tratamento',
                                                       'em_espera', 'resolvido', 'encerrado', 'cancelado')),
  constraint sd_tickets_level_range check (support_level between 1 and 4),
  constraint sd_tickets_not_own_parent check (parent_ticket_id is null or parent_ticket_id <> id),
  constraint sd_tickets_tier_valid check (tier in ('standard', 'priority', 'premium')),
  constraint sd_tickets_cycle_pos check (cycle >= 1),
  -- RF09: o encerramento/resolução exige solução registada.
  constraint sd_tickets_solution_required check (status not in ('resolvido', 'encerrado') or resolution_summary is not null),
  constraint sd_tickets_solution_len check (resolution_summary is null or char_length(resolution_summary) between 10 and 5000),
  constraint sd_tickets_cancel_consistent check ((status = 'cancelado') = (cancelled_at is not null)
                                                 and (cancelled_at is null) = (cancel_reason is null)),
  constraint sd_tickets_cancel_reason_len check (cancel_reason is null or char_length(cancel_reason) between 3 and 1000),
  constraint sd_tickets_assigned_has_assignee check (status not in ('atribuido', 'em_tratamento') or assignee_id is not null),
  constraint sd_tickets_pause_only_waiting check (paused_at is null or status = 'em_espera'),
  constraint sd_tickets_version_pos check (version >= 1)
);
create index sd_tickets_account_idx on private.sd_tickets (account_id);
create index sd_tickets_team_idx on private.sd_tickets (team_id);
create index sd_tickets_assignee_idx on private.sd_tickets (assignee_id);
create index sd_tickets_status_idx on private.sd_tickets (status);
create index sd_tickets_parent_idx on private.sd_tickets (parent_ticket_id);
comment on table private.sd_tickets is
  'M6: pedidos de suporte (incidentes e solicitações). Independentes de public.tickets (comerciais).';

-- 1.5 Conversação (RF06): respostas públicas e notas internas em estruturas segregadas
create table private.sd_messages (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references private.sd_tickets (id) on delete restrict,
  author_id   uuid not null references public.profiles (id) on delete restrict,
  from_staff  boolean not null,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint sd_messages_body_len check (char_length(body) between 1 and 5000)
);
create index sd_messages_ticket_idx on private.sd_messages (ticket_id);

create table private.sd_internal_notes (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references private.sd_tickets (id) on delete restrict,
  author_id   uuid not null references public.profiles (id) on delete restrict,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint sd_internal_notes_body_len check (char_length(body) between 1 and 5000)
);
create index sd_internal_notes_ticket_idx on private.sd_internal_notes (ticket_id);

-- 1.6 Histórico (RF19): append-only, actor, motivo e correlação
create table private.sd_events (
  id           bigint generated always as identity primary key,
  ticket_id    uuid not null references private.sd_tickets (id) on delete restrict,
  actor_id     uuid references public.profiles (id) on delete restrict,
  event_type   text not null,
  from_status  text,
  to_status    text,
  detail       jsonb not null default '{}'::jsonb,
  visibility   text not null,
  created_at   timestamptz not null default now(),
  constraint sd_events_type_valid check (event_type in (
    'created', 'triaged', 'priority_changed', 'assigned', 'transferred', 'escalated', 'status_changed',
    'waiting', 'resumed', 'resolved', 'closed', 'reopened', 'cancelled', 'message_added', 'note_added',
    'first_response', 'sla_alert', 'sla_breached', 'linked', 'survey_submitted')),
  constraint sd_events_visibility_valid check (visibility in ('cliente', 'interno')),
  constraint sd_events_detail_object check (jsonb_typeof(detail) = 'object'),
  constraint sd_events_note_internal check (event_type <> 'note_added' or visibility = 'interno'),
  constraint sd_events_reopen_reason check (event_type <> 'reopened' or detail ? 'reason')
);
create index sd_events_ticket_idx on private.sd_events (ticket_id);

-- 1.7 Alertas SLA (RF11): deduplicados por pedido, métrica, limiar e ciclo
create table private.sd_sla_alerts (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references private.sd_tickets (id) on delete restrict,
  metric      text not null,
  threshold   smallint not null,
  cycle       smallint not null,
  created_at  timestamptz not null default now(),
  constraint sd_sla_alerts_metric_valid check (metric in ('primeira_resposta', 'resolucao')),
  constraint sd_sla_alerts_threshold_valid check (threshold in (80, 100)),
  constraint sd_sla_alerts_dedupe_key unique (ticket_id, metric, threshold, cycle)
);

-- 1.8 Notificações internas (RF15): caixa no portal; deduplicação por destinatário
create table private.sd_notifications (
  id            bigint generated always as identity primary key,
  recipient_id  uuid not null references public.profiles (id) on delete restrict,
  ticket_id     uuid references private.sd_tickets (id) on delete restrict,
  kind          text not null,
  dedupe_key    text not null,
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  constraint sd_notifications_kind_valid check (kind in (
    'novo', 'mensagem_cliente', 'atribuido', 'escalonado', 'sla_80', 'sla_100', 'resposta',
    'aguarda_cliente', 'resolvido', 'reaberto', 'cancelado', 'kb_revisao', 'kb_decisao')),
  constraint sd_notifications_dedupe_len check (char_length(dedupe_key) between 3 and 200),
  constraint sd_notifications_dedupe_key unique (recipient_id, dedupe_key)
);
create index sd_notifications_recipient_idx on private.sd_notifications (recipient_id, created_at desc);

-- 1.9 Satisfação (RF14): uma avaliação por ciclo de resolução
create table private.sd_surveys (
  id             uuid primary key default gen_random_uuid(),
  ticket_id      uuid not null references private.sd_tickets (id) on delete restrict,
  cycle          smallint not null,
  respondent_id  uuid not null references public.profiles (id) on delete restrict,
  rating         smallint not null,
  comment        text,
  created_at     timestamptz not null default now(),
  constraint sd_surveys_rating_range check (rating between 1 and 5),
  constraint sd_surveys_comment_len check (comment is null or char_length(comment) <= 1000),
  constraint sd_surveys_one_per_cycle unique (ticket_id, cycle)
);

-- 1.10 Base de conhecimento (RF13): rascunho → revisão → publicação; visibilidade
create table private.sd_kb_articles (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null,
  title         text not null,
  body          text not null,
  product       text not null,
  visibility    text not null,
  status        text not null default 'rascunho',
  author_id     uuid not null references public.profiles (id) on delete restrict,
  reviewer_id   uuid references public.profiles (id) on delete restrict,
  review_note   text,
  published_at  timestamptz,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint sd_kb_articles_slug_key unique (slug),
  constraint sd_kb_articles_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  constraint sd_kb_articles_title_len check (char_length(title) between 3 and 160),
  constraint sd_kb_articles_body_len check (char_length(body) between 20 and 20000),
  constraint sd_kb_articles_product_valid check (product in ('hcm', 'core', 'pos', 'websites', 'geral')),
  constraint sd_kb_articles_visibility_valid check (visibility in ('publico', 'interno')),
  constraint sd_kb_articles_status_valid check (status in ('rascunho', 'em_revisao', 'publicado', 'arquivado')),
  constraint sd_kb_articles_review_note_len check (review_note is null or char_length(review_note) <= 1000),
  -- Publicação só com revisor distinto do autor (segregação de funções).
  constraint sd_kb_articles_published_reviewed check (
    status <> 'publicado' or (reviewer_id is not null and published_at is not null and reviewer_id <> author_id)),
  constraint sd_kb_articles_version_pos check (version >= 1)
);

-- 1.11 Imutabilidade (append-only) e protecção de colunas
do $immutable$
declare
  t text;
begin
  foreach t in array array['sd_messages', 'sd_internal_notes', 'sd_events', 'sd_sla_alerts', 'sd_surveys',
                           'sd_sla_policies', 'sd_sla_targets'] loop
    execute format('create trigger %I before update or delete on private.%I
                      for each row execute function private.reject_mutation()', t || '_immutable', t);
    execute format('create trigger %I before truncate on private.%I
                      for each statement execute function private.reject_mutation()', t || '_no_truncate', t);
  end loop;
end
$immutable$;

-- Colunas de identidade/âmbito nunca mudam; violações SLA e primeira resposta nunca se apagam.
create function private.sd_protect_ticket()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if new.id <> old.id or new.reference <> old.reference or new.account_id <> old.account_id
     or new.requester_id <> old.requester_id or new.idempotency_key <> old.idempotency_key
     or new.created_at <> old.created_at or new.kind <> old.kind or new.service_code <> old.service_code
     or new.product <> old.product or new.sla_policy_id <> old.sla_policy_id or new.tier <> old.tier
     or new.calendar_code <> old.calendar_code then
    raise exception using errcode = '42501', message = 'sd_ticket_immutable_column';
  end if;
  if old.first_response_breached and not new.first_response_breached then
    raise exception using errcode = '42501', message = 'sd_sla_breach_preserved';
  end if;
  if old.resolution_breached and not new.resolution_breached and new.cycle = old.cycle then
    raise exception using errcode = '42501', message = 'sd_sla_breach_preserved';
  end if;
  if old.first_responded_at is not null and new.first_responded_at is distinct from old.first_responded_at then
    raise exception using errcode = '42501', message = 'sd_first_response_preserved';
  end if;
  if new.cycle < old.cycle then
    raise exception using errcode = '42501', message = 'sd_cycle_preserved';
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end
$fn$;
revoke all on function private.sd_protect_ticket() from public, anon, authenticated, service_role;
create trigger sd_tickets_protect before update on private.sd_tickets
  for each row execute function private.sd_protect_ticket();
create trigger sd_tickets_no_delete before delete on private.sd_tickets
  for each row execute function private.reject_mutation();
create trigger sd_tickets_no_truncate before truncate on private.sd_tickets
  for each statement execute function private.reject_mutation();
create trigger sd_services_set_updated_at before update on private.sd_services
  for each row execute function private.set_updated_at();
create trigger sd_kb_articles_set_updated_at before update on private.sd_kb_articles
  for each row execute function private.set_updated_at();

-- RLS e privilégios: nada para PUBLIC e para os papéis da API.
do $rls$
declare
  t text;
begin
  foreach t in array array['sd_calendars', 'sd_calendar_holidays', 'sd_sla_policies', 'sd_sla_targets',
                           'sd_services', 'sd_account_support', 'sd_tickets', 'sd_messages',
                           'sd_internal_notes', 'sd_events', 'sd_sla_alerts', 'sd_notifications',
                           'sd_surveys', 'sd_kb_articles'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$rls$;
revoke all on sequence private.sd_ticket_reference_seq from public, anon, authenticated, service_role;
revoke all on sequence private.sd_messages_id_seq from public, anon, authenticated, service_role;
revoke all on sequence private.sd_internal_notes_id_seq from public, anon, authenticated, service_role;
revoke all on sequence private.sd_events_id_seq from public, anon, authenticated, service_role;
revoke all on sequence private.sd_sla_alerts_id_seq from public, anon, authenticated, service_role;
revoke all on sequence private.sd_notifications_id_seq from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Dados de referência (indicativos; validar antes de piloto — KSD-D15)
-- -----------------------------------------------------------------------------
insert into private.sd_calendars (code, name, timezone, work_start, work_end, work_days) values
  ('ao_luanda', 'Angola — Luanda (seg.–sex., 08h–17h)', 'Africa/Luanda', '08:00', '17:00', array[1, 2, 3, 4, 5]),
  ('br_sao_paulo', 'Brasil — São Paulo (seg.–sex., 09h–18h)', 'America/Sao_Paulo', '09:00', '18:00', array[1, 2, 3, 4, 5]);

-- Feriados nacionais 2026–2027 (indicativos; o calendário contratual pode acrescentar ou retirar).
insert into private.sd_calendar_holidays (calendar_code, day, name) values
  ('ao_luanda', '2026-01-01', 'Dia do Ano Novo'), ('ao_luanda', '2026-02-04', 'Dia do Início da Luta Armada'),
  ('ao_luanda', '2026-02-17', 'Carnaval'), ('ao_luanda', '2026-03-08', 'Dia Internacional da Mulher'),
  ('ao_luanda', '2026-03-23', 'Dia da Libertação da África Austral'), ('ao_luanda', '2026-04-03', 'Sexta-feira Santa'),
  ('ao_luanda', '2026-04-04', 'Dia da Paz'), ('ao_luanda', '2026-05-01', 'Dia do Trabalhador'),
  ('ao_luanda', '2026-09-17', 'Dia do Fundador da Nação e do Herói Nacional'), ('ao_luanda', '2026-11-02', 'Dia dos Finados'),
  ('ao_luanda', '2026-11-11', 'Dia da Independência'), ('ao_luanda', '2026-12-25', 'Dia de Natal e da Família'),
  ('ao_luanda', '2027-01-01', 'Dia do Ano Novo'), ('ao_luanda', '2027-02-04', 'Dia do Início da Luta Armada'),
  ('ao_luanda', '2027-02-09', 'Carnaval'), ('ao_luanda', '2027-03-08', 'Dia Internacional da Mulher'),
  ('ao_luanda', '2027-03-23', 'Dia da Libertação da África Austral'), ('ao_luanda', '2027-03-26', 'Sexta-feira Santa'),
  ('ao_luanda', '2027-04-04', 'Dia da Paz'), ('ao_luanda', '2027-05-01', 'Dia do Trabalhador'),
  ('ao_luanda', '2027-09-17', 'Dia do Fundador da Nação e do Herói Nacional'), ('ao_luanda', '2027-11-02', 'Dia dos Finados'),
  ('ao_luanda', '2027-11-11', 'Dia da Independência'), ('ao_luanda', '2027-12-25', 'Dia de Natal e da Família'),
  ('br_sao_paulo', '2026-01-01', 'Confraternização Universal'), ('br_sao_paulo', '2026-04-03', 'Paixão de Cristo'),
  ('br_sao_paulo', '2026-04-21', 'Tiradentes'), ('br_sao_paulo', '2026-05-01', 'Dia do Trabalho'),
  ('br_sao_paulo', '2026-09-07', 'Independência do Brasil'), ('br_sao_paulo', '2026-10-12', 'Nossa Senhora Aparecida'),
  ('br_sao_paulo', '2026-11-02', 'Finados'), ('br_sao_paulo', '2026-11-15', 'Proclamação da República'),
  ('br_sao_paulo', '2026-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'), ('br_sao_paulo', '2026-12-25', 'Natal'),
  ('br_sao_paulo', '2027-01-01', 'Confraternização Universal'), ('br_sao_paulo', '2027-03-26', 'Paixão de Cristo'),
  ('br_sao_paulo', '2027-04-21', 'Tiradentes'), ('br_sao_paulo', '2027-05-01', 'Dia do Trabalho'),
  ('br_sao_paulo', '2027-09-07', 'Independência do Brasil'), ('br_sao_paulo', '2027-10-12', 'Nossa Senhora Aparecida'),
  ('br_sao_paulo', '2027-11-02', 'Finados'), ('br_sao_paulo', '2027-11-15', 'Proclamação da República'),
  ('br_sao_paulo', '2027-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'), ('br_sao_paulo', '2027-12-25', 'Natal');

-- Política v1 (metas de primeira resposta do Plano Director §08; indicativas, não homologadas).
do $sla$
declare
  v_tier text;
  v_id   uuid;
begin
  foreach v_tier in array array['standard', 'priority', 'premium'] loop
    insert into private.sd_sla_policies (tier, version, note)
    values (v_tier, 1, 'Metas indicativas do Plano Director Service Desk v2.0 (§08); não homologadas.')
    returning id into v_id;
    insert into private.sd_sla_targets (policy_id, priority, first_response_amount, first_response_unit)
    select v_id, x.p, x.a, x.u
    from (values
      ('standard', 'P1', 8, 'horas_uteis'), ('standard', 'P2', 1, 'dias_uteis'),
      ('standard', 'P3', 2, 'dias_uteis'), ('standard', 'P4', 3, 'dias_uteis'),
      ('priority', 'P1', 4, 'horas_uteis'), ('priority', 'P2', 8, 'horas_uteis'),
      ('priority', 'P3', 1, 'dias_uteis'), ('priority', 'P4', 2, 'dias_uteis'),
      ('premium', 'P1', 2, 'horas_uteis'), ('premium', 'P2', 4, 'horas_uteis'),
      ('premium', 'P3', 8, 'horas_uteis'), ('premium', 'P4', 1, 'dias_uteis')) x(t, p, a, u)
    where x.t = v_tier;
  end loop;
end
$sla$;

insert into private.sd_services (code, product, name, description, sort_order) values
  ('hcm_suporte', 'hcm', 'Kilvora HCM — Suporte', 'Incidentes e solicitações do Kilvora HCM.', 10),
  ('core_suporte', 'core', 'Kilvora Core — Suporte', 'Incidentes e solicitações do Kilvora Core.', 20),
  ('pos_suporte', 'pos', 'Kilvora POS — Suporte', 'Incidentes e solicitações do Kilvora POS.', 30),
  ('websites_suporte', 'websites', 'Websites — Suporte e manutenção', 'Incidentes e alterações de websites.', 40);

-- -----------------------------------------------------------------------------
-- 3. Utilitários temporais e de prioridade (SECURITY INVOKER, dono postgres)
-- -----------------------------------------------------------------------------

-- Prioridade = impacto × urgência (Plano Director §08).
create function private.sd_priority(p_impact text, p_urgency text)
  returns text
  language sql
  immutable
  security invoker
  set search_path = ''
as $fn$
  select case
    when p_impact = 'alto' and p_urgency = 'alta' then 'P1'
    when (p_impact = 'alto' and p_urgency = 'media') or (p_impact = 'medio' and p_urgency = 'alta') then 'P2'
    when (p_impact = 'alto' and p_urgency = 'baixa') or (p_impact = 'medio' and p_urgency = 'media')
         or (p_impact = 'baixo' and p_urgency = 'alta') then 'P3'
    when p_impact in ('medio', 'baixo') and p_urgency in ('media', 'baixa') then 'P4'
  end;
$fn$;

-- Meta em minutos úteis: horas × 60, ou dias × duração do dia útil do calendário.
create function private.sd_target_minutes(p_amount integer, p_unit text, p_calendar text)
  returns integer
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_day integer;
begin
  if p_amount is null or p_unit is null then
    return null;
  end if;
  if p_unit = 'horas_uteis' then
    return p_amount * 60;
  end if;
  select (extract(epoch from (c.work_end - c.work_start)) / 60)::integer into v_day
  from private.sd_calendars c where c.code = p_calendar;
  if v_day is null then
    raise exception using errcode = '22023', message = 'invalid_calendar';
  end if;
  return p_amount * v_day;
end
$fn$;

-- Soma minutos úteis a um instante (UTC), no fuso, horário, dias úteis e feriados do calendário.
create function private.sd_add_business_minutes(p_start timestamptz, p_minutes integer, p_calendar text)
  returns timestamptz
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  c       record;
  v_local timestamp;
  v_day   date;
  v_from  time;
  v_left  interval;
  v_avail interval;
  i       integer := 0;
begin
  select k.timezone, k.work_start, k.work_end, k.work_days into c
  from private.sd_calendars k where k.code = p_calendar;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_calendar';
  end if;
  if p_start is null or p_minutes is null then
    return null;
  end if;
  if p_minutes <= 0 then
    return p_start;
  end if;
  v_left := pg_catalog.make_interval(mins => p_minutes);
  v_local := p_start at time zone c.timezone;
  v_day := v_local::date;
  v_from := v_local::time;
  loop
    i := i + 1;
    if i > 3700 then
      raise exception using errcode = '22023', message = 'calendar_without_business_time';
    end if;
    if extract(isodow from v_day)::smallint = any (c.work_days)
       and not exists (select 1 from private.sd_calendar_holidays h
                       where h.calendar_code = p_calendar and h.day = v_day and h.active) then
      if v_from < c.work_start then
        v_from := c.work_start;
      end if;
      if v_from < c.work_end then
        v_avail := c.work_end - v_from;
        if v_left <= v_avail then
          return ((v_day + v_from) + v_left) at time zone c.timezone;
        end if;
        v_left := v_left - v_avail;
      end if;
    end if;
    v_day := v_day + 1;
    v_from := time '00:00';
  end loop;
end
$fn$;

-- Minutos úteis entre dois instantes (0 se o intervalo for vazio ou invertido).
create function private.sd_business_minutes_between(p_from timestamptz, p_to timestamptz, p_calendar text)
  returns integer
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  c        record;
  v_from_l timestamp;
  v_to_l   timestamp;
  v_day    date;
  v_s      timestamp;
  v_e      timestamp;
  v_total  interval := interval '0';
  i        integer := 0;
begin
  select k.timezone, k.work_start, k.work_end, k.work_days into c
  from private.sd_calendars k where k.code = p_calendar;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_calendar';
  end if;
  if p_from is null or p_to is null or p_to <= p_from then
    return 0;
  end if;
  v_from_l := p_from at time zone c.timezone;
  v_to_l := p_to at time zone c.timezone;
  v_day := v_from_l::date;
  while v_day <= v_to_l::date loop
    i := i + 1;
    exit when i > 3700;
    if extract(isodow from v_day)::smallint = any (c.work_days)
       and not exists (select 1 from private.sd_calendar_holidays h
                       where h.calendar_code = p_calendar and h.day = v_day and h.active) then
      v_s := greatest(v_day + c.work_start, v_from_l);
      v_e := least(v_day + c.work_end, v_to_l);
      if v_e > v_s then
        v_total := v_total + (v_e - v_s);
      end if;
    end if;
    v_day := v_day + 1;
  end loop;
  return floor(extract(epoch from v_total) / 60)::integer;
end
$fn$;

-- Política actual de um nível contratual (última versão).
create function private.sd_current_policy(p_tier text)
  returns uuid
  language sql
  stable
  security invoker
  set search_path = ''
as $fn$
  select p.id from private.sd_sla_policies p where p.tier = p_tier order by p.version desc limit 1;
$fn$;

-- Prazo de uma métrica (primeira_resposta | resolucao) da política, a partir de um instante.
create function private.sd_due(p_policy uuid, p_priority text, p_metric text, p_from timestamptz, p_calendar text)
  returns timestamptz
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v record;
begin
  select t.first_response_amount, t.first_response_unit, t.resolution_amount, t.resolution_unit into v
  from private.sd_sla_targets t where t.policy_id = p_policy and t.priority = p_priority;
  if not found then
    return null;
  end if;
  if p_metric = 'primeira_resposta' then
    return private.sd_add_business_minutes(
      p_from, private.sd_target_minutes(v.first_response_amount, v.first_response_unit, p_calendar), p_calendar);
  end if;
  return private.sd_add_business_minutes(
    p_from, private.sd_target_minutes(v.resolution_amount, v.resolution_unit, p_calendar), p_calendar);
end
$fn$;

create function private.sd_next_reference()
  returns text
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  return 'SD-' || pg_catalog.to_char(pg_catalog.now(), 'YYYY') || '-'
      || pg_catalog.lpad(pg_catalog.nextval('private.sd_ticket_reference_seq')::text, 6, '0');
end
$fn$;

do $utils$
declare
  f regprocedure;
begin
  foreach f in array array[
    'private.sd_priority(text,text)', 'private.sd_target_minutes(integer,text,text)',
    'private.sd_add_business_minutes(timestamptz,integer,text)',
    'private.sd_business_minutes_between(timestamptz,timestamptz,text)',
    'private.sd_current_policy(text)', 'private.sd_due(uuid,text,text,timestamptz,text)',
    'private.sd_next_reference()']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to portal_definer', f);
  end loop;
end
$utils$;

-- -----------------------------------------------------------------------------
-- 4. Auxiliares de autorização (boolean, SECURITY DEFINER, dono portal_guard)
-- -----------------------------------------------------------------------------
grant select (id, account_id, requester_id, team_id, assignee_id, support_level) on private.sd_tickets to portal_guard;
grant select (team_id, user_id, removed_at) on private.team_members to portal_guard;
grant select (id, active) on private.teams to portal_guard;
create policy portal_guard_read on private.sd_tickets as permissive for select to portal_guard using (true);
create policy portal_guard_read on private.team_members as permissive for select to portal_guard using (true);
create policy portal_guard_read on private.teams as permissive for select to portal_guard using (true);

grant create on schema private to portal_guard;
set role portal_guard;

-- Agente de suporte: staff aal2 activo com papel de suporte (ou admin).
create function private.sd_is_agent()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.is_staff()
     and (private.is_admin()
          or exists (
            select 1
            from private.role_assignments a
            join private.role_catalog c on c.code = a.role_code
            where a.user_id = private.jwt_sub()
              and a.revoked_at is null
              and c.active
              and a.role_code in ('sd_n1', 'sd_n2', 'sd_n3', 'sd_n4', 'sd_manager', 'sd_admin')));
$fn$;

-- Gestão do suporte: filas, escalonamento, relatórios (sd_manager, sd_admin ou admin).
create function private.sd_is_manager()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.is_admin() or private.has_role('sd_manager') or private.has_role('sd_admin');
$fn$;

-- Configuração do suporte: catálogo, SLA, calendários (sd_admin ou admin).
create function private.sd_is_config_admin()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.is_admin() or private.has_role('sd_admin');
$fn$;

-- Nível efectivo ≥ p_level (gestão conta como todos os níveis).
create function private.sd_has_level(p_level integer)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.sd_is_manager()
      or (private.is_staff()
          and exists (
            select 1
            from private.role_assignments a
            join private.role_catalog c on c.code = a.role_code
            where a.user_id = private.jwt_sub()
              and a.revoked_at is null
              and c.active
              and a.role_code = any (array(select 'sd_n' || g
                                          from pg_catalog.generate_series(greatest(coalesce(p_level, 1), 1), 4) g))));
$fn$;

create function private.sd_in_team(p_team_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select p_team_id is not null
     and exists (
       select 1
       from private.team_members m
       join private.teams t on t.id = m.team_id
       where m.team_id = p_team_id
         and m.user_id = private.jwt_sub()
         and m.removed_at is null
         and t.active);
$fn$;

-- Visibilidade de um pedido de suporte: cliente (regra G1.R) ou agente no âmbito (gestão, atribuído,
-- equipa do pedido, ou pedido ainda sem equipa — fila de triagem).
create function private.sd_can_view(p_ticket_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1 from private.sd_tickets t
    where t.id = p_ticket_id
      and (private.can_view_account_ticket(t.account_id, t.requester_id)
           or (private.sd_is_agent()
               and (private.sd_is_manager()
                    or t.assignee_id = private.jwt_sub()
                    or t.team_id is null
                    or private.sd_in_team(t.team_id)))));
$fn$;

-- Pode tratar o pedido: gestão, o próprio atribuído, ou agente da equipa com nível suficiente.
create function private.sd_can_work(p_ticket_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1 from private.sd_tickets t
    where t.id = p_ticket_id
      and private.sd_is_agent()
      and (private.sd_is_manager()
           or t.assignee_id = private.jwt_sub()
           or ((t.team_id is null or private.sd_in_team(t.team_id))
               and private.sd_has_level(t.support_level))));
$fn$;

-- Elegibilidade de OUTRO utilizador para atribuição: staff interno activo com papel base activo,
-- papel de suporte com nível ≥ p_level (ou gestão/admin) e, se houver equipa, membro activo dela.
create function private.sd_is_eligible(p_user_id uuid, p_team_id uuid, p_level integer)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select p_user_id is not null
     and exists (select 1 from public.profiles p
                 where p.id = p_user_id and p.kind = 'interno' and p.status = 'activo')
     and exists (select 1 from public.user_roles r
                 where r.user_id = p_user_id and r.revoked_at is null and r.role in ('operador', 'admin'))
     and (exists (select 1 from public.user_roles r
                  where r.user_id = p_user_id and r.revoked_at is null and r.role = 'admin')
          or exists (
            select 1
            from private.role_assignments a
            join private.role_catalog c on c.code = a.role_code
            where a.user_id = p_user_id
              and a.revoked_at is null
              and c.active
              and (a.role_code in ('sd_manager', 'sd_admin')
                   or a.role_code = any (array(select 'sd_n' || g
                                              from pg_catalog.generate_series(greatest(coalesce(p_level, 1), 1), 4) g)))))
     and (p_team_id is null
          or exists (select 1 from private.team_members m
                     where m.team_id = p_team_id and m.user_id = p_user_id and m.removed_at is null));
$fn$;

revoke all on function private.sd_is_agent() from public, anon, authenticated, service_role;
revoke all on function private.sd_is_manager() from public, anon, authenticated, service_role;
revoke all on function private.sd_is_config_admin() from public, anon, authenticated, service_role;
revoke all on function private.sd_has_level(integer) from public, anon, authenticated, service_role;
revoke all on function private.sd_in_team(uuid) from public, anon, authenticated, service_role;
revoke all on function private.sd_can_view(uuid) from public, anon, authenticated, service_role;
revoke all on function private.sd_can_work(uuid) from public, anon, authenticated, service_role;
revoke all on function private.sd_is_eligible(uuid, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function private.sd_is_agent() to portal_definer;
grant execute on function private.sd_is_manager() to portal_definer;
grant execute on function private.sd_is_config_admin() to portal_definer;
grant execute on function private.sd_has_level(integer) to portal_definer;
grant execute on function private.sd_in_team(uuid) to portal_definer;
grant execute on function private.sd_can_view(uuid) to portal_definer;
grant execute on function private.sd_can_work(uuid) to portal_definer;
grant execute on function private.sd_is_eligible(uuid, uuid, integer) to portal_definer;

reset role;
revoke create on schema private from portal_guard;

-- -----------------------------------------------------------------------------
-- 5. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------
grant usage on sequence private.sd_ticket_reference_seq to portal_definer;

grant select on private.sd_calendars to portal_definer;
create policy portal_definer_select on private.sd_calendars as permissive for select to portal_definer using (true);

grant select on private.sd_calendar_holidays to portal_definer;
grant insert (calendar_code, day, name, created_by) on private.sd_calendar_holidays to portal_definer;
grant update (name, active, removed_by, removed_at) on private.sd_calendar_holidays to portal_definer;
create policy portal_definer_select on private.sd_calendar_holidays
  as permissive for select to portal_definer using (true);
create policy portal_definer_insert on private.sd_calendar_holidays
  as permissive for insert to portal_definer
  with check (private.sd_is_config_admin() and created_by = private.jwt_sub());
create policy portal_definer_update on private.sd_calendar_holidays
  as permissive for update to portal_definer
  using (private.sd_is_config_admin() and day > current_date)
  with check (private.sd_is_config_admin() and day > current_date);

grant select on private.sd_sla_policies to portal_definer;
grant insert (tier, version, pause_on_customer_wait, note, published_by) on private.sd_sla_policies to portal_definer;
create policy portal_definer_select on private.sd_sla_policies as permissive for select to portal_definer using (true);
create policy portal_definer_insert on private.sd_sla_policies
  as permissive for insert to portal_definer
  with check (private.sd_is_config_admin() and published_by = private.jwt_sub());

grant select on private.sd_sla_targets to portal_definer;
grant insert (policy_id, priority, first_response_amount, first_response_unit, resolution_amount, resolution_unit)
  on private.sd_sla_targets to portal_definer;
create policy portal_definer_select on private.sd_sla_targets as permissive for select to portal_definer using (true);
create policy portal_definer_insert on private.sd_sla_targets
  as permissive for insert to portal_definer with check (private.sd_is_config_admin());

grant select on private.sd_services to portal_definer;
grant insert (code, product, name, description, default_team_id, active, sort_order) on private.sd_services to portal_definer;
grant update (product, name, description, default_team_id, active, sort_order) on private.sd_services to portal_definer;
create policy portal_definer_select on private.sd_services as permissive for select to portal_definer using (true);
create policy portal_definer_insert on private.sd_services
  as permissive for insert to portal_definer with check (private.sd_is_config_admin());
create policy portal_definer_update on private.sd_services
  as permissive for update to portal_definer
  using (private.sd_is_config_admin()) with check (private.sd_is_config_admin());

grant select on private.sd_account_support to portal_definer;
grant insert (account_id, tier, calendar_code, set_by) on private.sd_account_support to portal_definer;
grant update (tier, calendar_code, set_by, set_at) on private.sd_account_support to portal_definer;
create policy portal_definer_select on private.sd_account_support
  as permissive for select to portal_definer
  using (private.sd_is_agent() or private.is_account_member(account_id));
create policy portal_definer_insert on private.sd_account_support
  as permissive for insert to portal_definer
  with check (private.sd_is_config_admin() and set_by = private.jwt_sub());
create policy portal_definer_update on private.sd_account_support
  as permissive for update to portal_definer
  using (private.sd_is_config_admin()) with check (private.sd_is_config_admin() and set_by = private.jwt_sub());

grant select on private.sd_tickets to portal_definer;
grant insert (id, reference, account_id, requester_id, service_code, product, kind, category, subject, description,
              impact, urgency, priority, priority_validated, status, team_id, tier, calendar_code, sla_policy_id,
              first_response_due_at, cycle_started_at, resolution_due_at, idempotency_key)
  on private.sd_tickets to portal_definer;
grant update (impact, urgency, priority, priority_validated, status, team_id, assignee_id, support_level,
              parent_ticket_id, first_response_due_at, first_responded_at, first_response_breached, cycle,
              cycle_started_at, resolution_due_at, resolution_breached, paused_at, resolution_summary,
              resolved_at, closed_at, cancelled_at, cancel_reason, version)
  on private.sd_tickets to portal_definer;
create policy portal_definer_select on private.sd_tickets
  as permissive for select to portal_definer using (private.sd_can_view(id));
create policy portal_definer_insert on private.sd_tickets
  as permissive for insert to portal_definer
  with check (requester_id = private.jwt_sub() and private.is_account_member(account_id));
create policy portal_definer_update on private.sd_tickets
  as permissive for update to portal_definer
  using (private.sd_can_view(id)) with check (private.sd_can_view(id));

grant select on private.sd_messages to portal_definer;
grant insert (ticket_id, author_id, from_staff, body) on private.sd_messages to portal_definer;
create policy portal_definer_select on private.sd_messages
  as permissive for select to portal_definer using (private.sd_can_view(ticket_id));
create policy portal_definer_insert on private.sd_messages
  as permissive for insert to portal_definer
  with check (author_id = private.jwt_sub() and private.sd_can_view(ticket_id)
              and from_staff = private.sd_is_agent());

grant select on private.sd_internal_notes to portal_definer;
grant insert (ticket_id, author_id, body) on private.sd_internal_notes to portal_definer;
create policy portal_definer_select on private.sd_internal_notes
  as permissive for select to portal_definer
  using (private.sd_is_agent() and private.sd_can_view(ticket_id));
create policy portal_definer_insert on private.sd_internal_notes
  as permissive for insert to portal_definer
  with check (author_id = private.jwt_sub() and private.sd_is_agent() and private.sd_can_view(ticket_id));

grant select on private.sd_events to portal_definer;
grant insert (ticket_id, actor_id, event_type, from_status, to_status, detail, visibility) on private.sd_events to portal_definer;
create policy portal_definer_select on private.sd_events
  as permissive for select to portal_definer
  using (private.sd_can_view(ticket_id)
         and (visibility = 'cliente' or private.sd_is_agent() or actor_id = private.jwt_sub()));
create policy portal_definer_insert on private.sd_events
  as permissive for insert to portal_definer
  with check (private.sd_can_view(ticket_id) and (actor_id is null or actor_id = private.jwt_sub()));

grant select on private.sd_sla_alerts to portal_definer;
grant insert (ticket_id, metric, threshold, cycle) on private.sd_sla_alerts to portal_definer;
create policy portal_definer_select on private.sd_sla_alerts
  as permissive for select to portal_definer using (private.sd_is_agent());
create policy portal_definer_insert on private.sd_sla_alerts
  as permissive for insert to portal_definer with check (private.sd_is_manager());

grant select on private.sd_notifications to portal_definer;
grant insert (recipient_id, ticket_id, kind, dedupe_key) on private.sd_notifications to portal_definer;
grant update (read_at) on private.sd_notifications to portal_definer;
create policy portal_definer_select on private.sd_notifications
  as permissive for select to portal_definer using (recipient_id = private.jwt_sub());
create policy portal_definer_insert on private.sd_notifications
  as permissive for insert to portal_definer
  with check (recipient_id <> private.jwt_sub()
              and ((ticket_id is null and private.sd_is_agent())
                   or (ticket_id is not null and private.sd_can_view(ticket_id))));
create policy portal_definer_update on private.sd_notifications
  as permissive for update to portal_definer
  using (recipient_id = private.jwt_sub()) with check (recipient_id = private.jwt_sub());

grant select on private.sd_surveys to portal_definer;
grant insert (ticket_id, cycle, respondent_id, rating, comment) on private.sd_surveys to portal_definer;
create policy portal_definer_select on private.sd_surveys
  as permissive for select to portal_definer using (private.sd_can_view(ticket_id));
create policy portal_definer_insert on private.sd_surveys
  as permissive for insert to portal_definer
  with check (respondent_id = private.jwt_sub() and private.sd_can_view(ticket_id));

grant select on private.sd_kb_articles to portal_definer;
grant insert (slug, title, body, product, visibility, status, author_id) on private.sd_kb_articles to portal_definer;
grant update (slug, title, body, product, visibility, status, reviewer_id, review_note, published_at, version)
  on private.sd_kb_articles to portal_definer;
create policy portal_definer_select on private.sd_kb_articles
  as permissive for select to portal_definer
  using ((status = 'publicado' and (visibility = 'publico' or private.sd_is_agent()))
         or (private.sd_is_agent()
             and (author_id = private.jwt_sub() or private.sd_is_manager()
                  or (status = 'em_revisao' and private.sd_has_level(2)))));
create policy portal_definer_insert on private.sd_kb_articles
  as permissive for insert to portal_definer
  with check (private.sd_is_agent() and author_id = private.jwt_sub() and status = 'rascunho');
create policy portal_definer_update on private.sd_kb_articles
  as permissive for update to portal_definer
  using (private.sd_is_agent()) with check (private.sd_is_agent());

-- Agentes lêem os papéis de SUPORTE (elegibilidade e destinatários de notificações).
-- Quem pode ver um pedido (incluindo o cliente) resolve, só dentro das RPCs, os destinatários
-- internos das notificações: gestores de suporte e membros activos da equipa do pedido.
-- Nenhuma RPC devolve estes dados ao cliente.
create policy portal_definer_select_sd on private.role_assignments
  as permissive for select to portal_definer
  using (role_code in ('sd_n1', 'sd_n2', 'sd_n3', 'sd_n4', 'sd_manager', 'sd_admin')
         and (private.sd_is_agent() or (role_code = 'sd_manager' and private.jwt_sub() is not null)));
create policy portal_definer_select_sd on private.team_members
  as permissive for select to portal_definer
  using (removed_at is null
         and exists (select 1 from private.sd_tickets t
                     where t.team_id = team_members.team_id and private.sd_can_view(t.id)));

-- -----------------------------------------------------------------------------
-- 6. Funções internas (SECURITY INVOKER; dono final portal_definer; sem EXECUTE para a API)
-- -----------------------------------------------------------------------------
create function private.sd_require_agent()
  returns uuid
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if not private.sd_is_agent() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return v_uid;
end
$fn$;

-- Bloqueia o pedido (visível a quem chama) e verifica a versão optimista, se indicada.
create function private.sd_lock_ticket(p_ticket_id uuid, p_expected_version integer)
  returns private.sd_tickets
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v private.sd_tickets;
begin
  if p_ticket_id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into v from private.sd_tickets t where t.id = p_ticket_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and v.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  return v;
end
$fn$;

create function private.sd_add_event(
  p_ticket_id uuid, p_type text, p_from text, p_to text, p_detail jsonb, p_visibility text)
  returns bigint
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_id bigint;
begin
  insert into private.sd_events (ticket_id, actor_id, event_type, from_status, to_status, detail, visibility)
  values (p_ticket_id, private.jwt_sub(), p_type, p_from, p_to, coalesce(p_detail, '{}'::jsonb), p_visibility)
  returning id into v_id;
  return v_id;
end
$fn$;

-- Motivo: obrigatório (PT422 reason_required) ou opcional; 3..1000 caracteres.
create function private.sd_reason(p_reason text, p_required boolean)
  returns text
  language plpgsql
  immutable
  security invoker
  set search_path = ''
as $fn$
declare
  v text := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
begin
  if v is null then
    if p_required then
      raise exception using errcode = 'PT422', message = 'reason_required';
    end if;
    return null;
  end if;
  if pg_catalog.char_length(v) not between 3 and 1000 then
    raise exception using errcode = '22023', message = 'invalid_reason';
  end if;
  return v;
end
$fn$;

create function private.sd_notify(p_recipient uuid, p_ticket_id uuid, p_kind text, p_dedupe text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  if p_recipient is null or p_recipient = private.jwt_sub() then
    return;
  end if;
  -- Deduplicação pela chave única (sem ON CONFLICT: quem notifica não lê a caixa alheia).
  begin
    insert into private.sd_notifications (recipient_id, ticket_id, kind, dedupe_key)
    values (p_recipient, p_ticket_id, p_kind, p_dedupe);
  exception when unique_violation then
    null;
  end;
end
$fn$;

-- Gestores de suporte activos (sd_manager) — escalonamentos, alertas, revisões.
create function private.sd_notify_managers(p_ticket_id uuid, p_kind text, p_dedupe text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  r record;
begin
  for r in
    select distinct a.user_id
    from private.role_assignments a
    where a.role_code = 'sd_manager' and a.revoked_at is null
      and private.sd_is_eligible(a.user_id, null, 1)
  loop
    perform private.sd_notify(r.user_id, p_ticket_id, p_kind, p_dedupe);
  end loop;
end
$fn$;

-- Pessoal responsável pelo pedido: o atribuído; sem atribuído, a equipa; sem equipa, a gestão.
create function private.sd_notify_staff(p_ticket private.sd_tickets, p_kind text, p_dedupe text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  r record;
begin
  if p_ticket.assignee_id is not null then
    perform private.sd_notify(p_ticket.assignee_id, p_ticket.id, p_kind, p_dedupe);
  elsif p_ticket.team_id is not null then
    for r in
      select m.user_id from private.team_members m
      where m.team_id = p_ticket.team_id and m.removed_at is null
        and private.sd_is_eligible(m.user_id, p_ticket.team_id, 1)
    loop
      perform private.sd_notify(r.user_id, p_ticket.id, p_kind, p_dedupe);
    end loop;
  else
    perform private.sd_notify_managers(p_ticket.id, p_kind, p_dedupe);
  end if;
end
$fn$;

-- Prazo de resolução depois de uma pausa autorizada: acrescenta o tempo útil pausado.
create function private.sd_resumed_due(p_ticket private.sd_tickets)
  returns timestamptz
  language plpgsql
  stable
  security invoker
  set search_path = ''
as $fn$
begin
  if p_ticket.paused_at is null or p_ticket.resolution_due_at is null then
    return p_ticket.resolution_due_at;
  end if;
  return private.sd_add_business_minutes(
    p_ticket.resolution_due_at,
    private.sd_business_minutes_between(p_ticket.paused_at, pg_catalog.now(), p_ticket.calendar_code),
    p_ticket.calendar_code);
end
$fn$;

-- Primeira resposta humana pública (agente): fecha o relógio e regista a violação se tardia.
create function private.sd_record_first_response(p_ticket private.sd_tickets)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_now  timestamptz := pg_catalog.now();
  v_late boolean;
begin
  if p_ticket.first_responded_at is not null then
    return;
  end if;
  v_late := v_now > p_ticket.first_response_due_at;
  update private.sd_tickets
     set first_responded_at = v_now,
         first_response_breached = first_response_breached or v_late
   where id = p_ticket.id;
  perform private.sd_add_event(p_ticket.id, 'first_response', null, null,
    pg_catalog.jsonb_build_object('late', v_late,
      'business_minutes', private.sd_business_minutes_between(p_ticket.created_at, v_now, p_ticket.calendar_code)),
    'interno');
  if v_late and not p_ticket.first_response_breached then
    perform private.sd_add_event(p_ticket.id, 'sla_breached', null, null,
      pg_catalog.jsonb_build_object('metric', 'primeira_resposta', 'cycle', p_ticket.cycle), 'interno');
  end if;
end
$fn$;

-- Reabertura (cliente ou pessoal): novo ciclo rastreável; a primeira resposta não é reescrita.
create function private.sd_do_reopen(p_ticket private.sd_tickets, p_reason text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_now    timestamptz := pg_catalog.now();
  v_to     text := case when p_ticket.assignee_id is not null then 'em_tratamento' else 'triagem' end;
  v_due    timestamptz;
  v_event  bigint;
begin
  v_due := private.sd_due(p_ticket.sla_policy_id, p_ticket.priority, 'resolucao', v_now, p_ticket.calendar_code);
  update private.sd_tickets
     set status = v_to, cycle = cycle + 1, cycle_started_at = v_now, resolution_due_at = v_due,
         resolution_breached = false, paused_at = null, resolved_at = null, closed_at = null,
         resolution_summary = null, version = version + 1
   where id = p_ticket.id;
  v_event := private.sd_add_event(p_ticket.id, 'reopened', p_ticket.status, v_to,
    pg_catalog.jsonb_build_object('reason', p_reason, 'cycle', p_ticket.cycle + 1,
                                  'previous_solution', p_ticket.resolution_summary), 'cliente');
  perform private.sd_notify_staff(p_ticket, 'reaberto', 'reaberto:' || p_ticket.id || ':' || (p_ticket.cycle + 1));
  perform private.sd_notify(p_ticket.requester_id, p_ticket.id, 'reaberto',
                            'reaberto:' || p_ticket.id || ':' || (p_ticket.cycle + 1));
  perform private.write_audit('sd_ticket_reopened', 'sd_ticket', p_ticket.id::text, null,
    pg_catalog.jsonb_build_object('reference', p_ticket.reference, 'cycle', p_ticket.cycle + 1, 'event_id', v_event));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 7. RPCs — cliente (portal de suporte)
--    Erros: PT404 not_found_or_forbidden · PT409 conflito · PT422 regra · PT429 limite ·
--           42501 autenticação · 22023 validação
-- -----------------------------------------------------------------------------
create function public.sd_service_catalog()
  returns table (code text, product text, name text, description text)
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
    select s.code, s.product, s.name, s.description
    from private.sd_services s where s.active order by s.sort_order, s.code;
end
$fn$;

create function public.sd_create_ticket(
  p_account_id uuid, p_service_code text, p_kind text, p_category text, p_subject text,
  p_description text, p_impact text, p_urgency text, p_idempotency_key uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid       uuid := private.require_client();
  v_subject   text := pg_catalog.btrim(coalesce(p_subject, ''));
  v_desc      text := pg_catalog.btrim(coalesce(p_description, ''));
  v_category  text := nullif(pg_catalog.btrim(coalesce(p_category, '')), '');
  v_now       timestamptz := pg_catalog.now();
  v_id        uuid := pg_catalog.gen_random_uuid();
  v_existing  record;
  v_service   record;
  v_account   record;
  v_tier      text;
  v_calendar  text;
  v_policy    uuid;
  v_priority  text;
  v_ref       text;
  v_ticket    private.sd_tickets;
begin
  if p_account_id is null or not private.is_account_member(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select a.id, a.country, a.status into v_account from public.accounts a where a.id = p_account_id;
  if not found or v_account.status <> 'activa' then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_idempotency_key';
  end if;

  -- Serialização por autor: idempotência e limites sem corridas.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.sd_create:' || v_uid::text));
  select t.id, t.reference, t.priority, t.first_response_due_at into v_existing
  from private.sd_tickets t where t.requester_id = v_uid and t.idempotency_key = p_idempotency_key;
  if found then
    return pg_catalog.jsonb_build_object('id', v_existing.id, 'reference', v_existing.reference,
                                         'priority', v_existing.priority, 'created', false);
  end if;

  select s.code, s.product, s.default_team_id, s.active into v_service
  from private.sd_services s where s.code = p_service_code;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;
  if not v_service.active then
    raise exception using errcode = 'PT422', message = 'service_inactive';
  end if;
  if p_kind is null or p_kind not in ('incidente', 'solicitacao') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if (p_kind = 'incidente' and v_category is not null)
     or (p_kind = 'solicitacao'
         and (v_category is null or v_category not in ('licenca', 'formacao', 'configuracao', 'website', 'melhoria'))) then
    raise exception using errcode = '22023', message = 'invalid_category';
  end if;
  if pg_catalog.char_length(v_subject) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_subject';
  end if;
  if pg_catalog.char_length(v_desc) not between 10 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;
  if p_impact is null or p_impact not in ('alto', 'medio', 'baixo') then
    raise exception using errcode = '22023', message = 'invalid_impact';
  end if;
  if p_urgency is null or p_urgency not in ('alta', 'media', 'baixa') then
    raise exception using errcode = '22023', message = 'invalid_urgency';
  end if;
  if (select count(*) from private.sd_tickets t
      where t.requester_id = v_uid and t.created_at > v_now - interval '1 hour') >= 5 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  if (select count(*) from private.sd_tickets t
      where t.requester_id = v_uid and t.status not in ('resolvido', 'encerrado', 'cancelado')) >= 20 then
    raise exception using errcode = 'PT429', message = 'too_many_open_tickets';
  end if;

  select s.tier, s.calendar_code into v_tier, v_calendar
  from private.sd_account_support s where s.account_id = p_account_id;
  if v_tier is null then
    v_tier := 'standard';
    v_calendar := case when v_account.country = 'BR' then 'br_sao_paulo' else 'ao_luanda' end;
  end if;
  v_policy := private.sd_current_policy(v_tier);
  if v_policy is null then
    raise exception using errcode = 'PT422', message = 'sla_policy_missing';
  end if;
  v_priority := private.sd_priority(p_impact, p_urgency);
  v_ref := private.sd_next_reference();

  insert into private.sd_tickets (
    id, reference, account_id, requester_id, service_code, product, kind, category, subject, description,
    impact, urgency, priority, priority_validated, status, team_id, tier, calendar_code, sla_policy_id,
    first_response_due_at, cycle_started_at, resolution_due_at, idempotency_key)
  values (
    v_id, v_ref, p_account_id, v_uid, v_service.code, v_service.product, p_kind, v_category, v_subject, v_desc,
    p_impact, p_urgency, v_priority, v_priority <> 'P1', 'aberto', v_service.default_team_id, v_tier, v_calendar,
    v_policy, private.sd_due(v_policy, v_priority, 'primeira_resposta', v_now, v_calendar), v_now,
    private.sd_due(v_policy, v_priority, 'resolucao', v_now, v_calendar), p_idempotency_key);
  -- Sem RETURNING: a política de leitura (sd_can_view) só vê a linha depois da instrução.
  select * into v_ticket from private.sd_tickets t where t.id = v_id;

  perform private.sd_add_event(v_id, 'created', null, 'aberto',
    pg_catalog.jsonb_build_object('priority', v_priority, 'kind', p_kind), 'cliente');
  perform private.sd_notify_staff(v_ticket, 'novo', 'novo:' || v_id);
  perform private.write_audit('sd_ticket_created', 'sd_ticket', v_id::text, null,
    pg_catalog.jsonb_build_object('reference', v_ref, 'kind', p_kind, 'priority', v_priority,
                                  'service_code', v_service.code, 'account_id', p_account_id, 'tier', v_tier));
  return pg_catalog.jsonb_build_object('id', v_id, 'reference', v_ref, 'priority', v_priority, 'created', true);
end
$fn$;

create function public.sd_my_tickets(p_account_id uuid)
  returns table (id uuid, reference text, subject text, kind text, product text, service_name text,
                 priority text, status text, created_at timestamptz, updated_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_client();
begin
  if p_account_id is null or not private.is_account_member(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select t.id, t.reference, t.subject, t.kind, t.product, s.name, t.priority, t.status, t.created_at, t.updated_at
    from private.sd_tickets t
    join private.sd_services s on s.code = t.service_code
    where t.account_id = p_account_id
      and private.can_view_account_ticket(t.account_id, t.requester_id)
    order by t.updated_at desc, t.id
    limit 100;
end
$fn$;

-- Detalhe para o CLIENTE: nunca equipa, responsável, nível, versão, notas ou indicadores internos.
create function public.sd_client_ticket(p_ticket_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.require_client();
  v       record;
  v_can   boolean;
  v_rated boolean;
begin
  select t.*, s.name as service_name into v
  from private.sd_tickets t join private.sd_services s on s.code = t.service_code
  where t.id = p_ticket_id and private.can_view_account_ticket(t.account_id, t.requester_id);
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  v_can := v.requester_id = v_uid or private.is_account_owner(v.account_id);
  v_rated := exists (select 1 from private.sd_surveys s where s.ticket_id = v.id and s.cycle = v.cycle);
  return pg_catalog.jsonb_build_object(
    'id', v.id, 'reference', v.reference, 'account_id', v.account_id, 'subject', v.subject,
    'description', v.description, 'kind', v.kind, 'category', v.category, 'product', v.product,
    'service_name', v.service_name, 'impact', v.impact, 'urgency', v.urgency, 'priority', v.priority,
    'status', v.status, 'created_at', v.created_at, 'updated_at', v.updated_at,
    'first_response_due_at', v.first_response_due_at, 'first_responded_at', v.first_responded_at,
    'resolved_at', v.resolved_at, 'closed_at', v.closed_at, 'cancelled_at', v.cancelled_at,
    'resolution_summary', v.resolution_summary, 'cycle', v.cycle,
    'is_requester', v.requester_id = v_uid,
    'can_reply', v.status not in ('encerrado', 'cancelado'),
    'can_cancel', v_can and v.status in ('aberto', 'triagem', 'atribuido', 'em_tratamento', 'em_espera'),
    'can_confirm', v_can and v.status = 'resolvido',
    'can_reopen', v_can and (v.status = 'resolvido'
                             or (v.status = 'encerrado' and v.resolved_at > pg_catalog.now() - interval '14 days')),
    'can_rate', v.requester_id = v_uid and v.status in ('resolvido', 'encerrado') and not v_rated,
    'rated', v_rated);
end
$fn$;

-- Mensagens públicas (cliente e agente). Ao cliente não se revela a identidade do agente.
create function public.sd_public_messages(p_ticket_id uuid)
  returns table (id bigint, from_staff boolean, is_own boolean, author_name text, body text, created_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.require_user();
  v_agent boolean := private.sd_is_agent();
begin
  if not private.sd_can_view(p_ticket_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select m.id, m.from_staff, m.author_id = v_uid,
           case when v_agent or not m.from_staff then p.full_name end,
           m.body, m.created_at
    from private.sd_messages m
    left join public.profiles p on p.id = m.author_id
    where m.ticket_id = p_ticket_id
    order by m.created_at, m.id;
end
$fn$;

create function public.sd_client_events(p_ticket_id uuid)
  returns table (event_type text, to_status text, created_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.require_client();
begin
  if not exists (select 1 from private.sd_tickets t
                 where t.id = p_ticket_id and private.can_view_account_ticket(t.account_id, t.requester_id)) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select e.event_type, e.to_status, e.created_at
    from private.sd_events e
    where e.ticket_id = p_ticket_id and e.visibility = 'cliente' and e.event_type <> 'message_added'
    order by e.created_at, e.id;
end
$fn$;

create function public.sd_client_reply(p_ticket_id uuid, p_body text)
  returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.require_client();
  v_body text := pg_catalog.btrim(coalesce(p_body, ''));
  t      private.sd_tickets;
  v_id   bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.can_view_account_ticket(t.account_id, t.requester_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status in ('encerrado', 'cancelado') then
    raise exception using errcode = 'PT409', message = 'ticket_closed';
  end if;
  if pg_catalog.char_length(v_body) not between 1 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  insert into private.sd_messages (ticket_id, author_id, from_staff, body)
  values (t.id, v_uid, false, v_body) returning id into v_id;
  perform private.sd_add_event(t.id, 'message_added', null, null, pg_catalog.jsonb_build_object('message_id', v_id), 'cliente');
  -- Resposta do cliente a um pedido em espera retoma o tratamento.
  if t.status = 'em_espera' then
    update private.sd_tickets
       set status = 'em_tratamento', resolution_due_at = private.sd_resumed_due(t), paused_at = null,
           version = version + 1
     where id = t.id;
    perform private.sd_add_event(t.id, 'resumed', 'em_espera', 'em_tratamento',
      pg_catalog.jsonb_build_object('by', 'cliente'), 'cliente');
  end if;
  perform private.sd_notify_staff(t, 'mensagem_cliente', 'msg:' || v_id);
  return v_id;
end
$fn$;

create function public.sd_client_cancel(p_ticket_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  t        private.sd_tickets;
  v_reason text;
  v_event  bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.can_view_account_ticket(t.account_id, t.requester_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not (t.requester_id = v_uid or private.is_account_owner(t.account_id))
     or t.status not in ('aberto', 'triagem', 'atribuido', 'em_tratamento', 'em_espera') then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  update private.sd_tickets
     set status = 'cancelado', cancelled_at = pg_catalog.now(), cancel_reason = v_reason, paused_at = null,
         version = version + 1
   where id = t.id;
  v_event := private.sd_add_event(t.id, 'cancelled', t.status, 'cancelado',
    pg_catalog.jsonb_build_object('reason', v_reason, 'by', 'cliente'), 'cliente');
  perform private.sd_notify_staff(t, 'cancelado', 'cancelado:' || t.id);
  perform private.write_audit('sd_ticket_cancelled', 'sd_ticket', t.id::text, null,
    pg_catalog.jsonb_build_object('reference', t.reference, 'by', 'cliente', 'event_id', v_event));
end
$fn$;

create function public.sd_client_confirm(p_ticket_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  t     private.sd_tickets;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.can_view_account_ticket(t.account_id, t.requester_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not (t.requester_id = v_uid or private.is_account_owner(t.account_id)) or t.status <> 'resolvido' then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  update private.sd_tickets set status = 'encerrado', closed_at = pg_catalog.now(), version = version + 1
   where id = t.id;
  perform private.sd_add_event(t.id, 'closed', 'resolvido', 'encerrado',
    pg_catalog.jsonb_build_object('by', 'cliente'), 'cliente');
end
$fn$;

create function public.sd_client_reopen(p_ticket_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  t        private.sd_tickets;
  v_reason text;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.can_view_account_ticket(t.account_id, t.requester_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not (t.requester_id = v_uid or private.is_account_owner(t.account_id)) then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  if not (t.status = 'resolvido'
          or (t.status = 'encerrado' and t.resolved_at > pg_catalog.now() - interval '14 days')) then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  perform private.sd_do_reopen(t, v_reason);
end
$fn$;

create function public.sd_submit_survey(p_ticket_id uuid, p_rating integer, p_comment text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_comment text := nullif(pg_catalog.btrim(coalesce(p_comment, '')), '');
  t         private.sd_tickets;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if t.requester_id <> v_uid or not private.can_view_account_ticket(t.account_id, t.requester_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status not in ('resolvido', 'encerrado') then
    raise exception using errcode = 'PT422', message = 'survey_not_eligible';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception using errcode = '22023', message = 'invalid_rating';
  end if;
  if v_comment is not null and pg_catalog.char_length(v_comment) > 1000 then
    raise exception using errcode = '22023', message = 'invalid_comment';
  end if;
  if exists (select 1 from private.sd_surveys s where s.ticket_id = t.id and s.cycle = t.cycle) then
    raise exception using errcode = 'PT409', message = 'already_rated';
  end if;
  insert into private.sd_surveys (ticket_id, cycle, respondent_id, rating, comment)
  values (t.id, t.cycle, v_uid, p_rating, v_comment);
  perform private.sd_add_event(t.id, 'survey_submitted', null, null,
    pg_catalog.jsonb_build_object('rating', p_rating, 'cycle', t.cycle), 'interno');
end
$fn$;

-- -----------------------------------------------------------------------------
-- 8. RPCs — notificações internas (cliente e pessoal)
-- -----------------------------------------------------------------------------
create function public.sd_my_notifications(p_limit integer default 30)
  returns table (id bigint, kind text, ticket_id uuid, reference text, created_at timestamptz, unread boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.require_user();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  return query
    select n.id, n.kind, n.ticket_id, t.reference, n.created_at, n.read_at is null
    from private.sd_notifications n
    left join private.sd_tickets t on t.id = n.ticket_id
    where n.recipient_id = v_uid
      -- Revogação efectiva: notificações de pedidos que deixaram de ser visíveis não aparecem.
      and (n.ticket_id is null or private.sd_can_view(n.ticket_id))
    order by n.created_at desc, n.id desc
    limit v_limit;
end
$fn$;

create function public.sd_mark_notifications_read(p_id bigint default null)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
  v_n   integer;
begin
  update private.sd_notifications
     set read_at = pg_catalog.now()
   where recipient_id = v_uid and read_at is null and (p_id is null or id = p_id);
  get diagnostics v_n = row_count;
  return v_n;
end
$fn$;

-- -----------------------------------------------------------------------------
-- 9. RPCs — base de conhecimento (RF13)
-- -----------------------------------------------------------------------------
create function public.sd_kb_search(p_query text default null, p_product text default null)
  returns table (slug text, title text, product text, visibility text, excerpt text, published_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.require_user();
  v_agent boolean := private.sd_is_agent();
  v_q     text := pg_catalog.left(pg_catalog.btrim(coalesce(p_query, '')), 100);
  v_like  text;
begin
  if not v_agent and not exists (select 1 from public.profiles p
                                 where p.id = v_uid and p.kind = 'cliente' and p.status = 'activo') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  v_like := '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select a.slug, a.title, a.product, a.visibility, pg_catalog.left(a.body, 240), a.published_at
    from private.sd_kb_articles a
    where a.status = 'publicado'
      and (a.visibility = 'publico' or v_agent)
      and (p_product is null or a.product = p_product or a.product = 'geral')
      and (v_q = '' or a.title ilike v_like or a.body ilike v_like)
    order by a.published_at desc, a.slug
    limit 50;
end
$fn$;

create function public.sd_kb_article(p_slug text)
  returns table (slug text, title text, body text, product text, visibility text, published_at timestamptz,
                 version integer)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.require_user();
  v_agent boolean := private.sd_is_agent();
begin
  if not v_agent and not exists (select 1 from public.profiles p
                                 where p.id = v_uid and p.kind = 'cliente' and p.status = 'activo') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select a.slug, a.title, a.body, a.product, a.visibility, a.published_at, a.version
    from private.sd_kb_articles a
    where a.slug = p_slug and a.status = 'publicado' and (a.visibility = 'publico' or v_agent);
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
end
$fn$;

create function public.sd_kb_staff_list()
  returns table (id uuid, slug text, title text, body text, product text, visibility text, status text,
                 author_name text, is_author boolean, review_note text, version integer, updated_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  return query
    select a.id, a.slug, a.title, a.body, a.product, a.visibility, a.status, p.full_name, a.author_id = v_uid,
           a.review_note, a.version, a.updated_at
    from private.sd_kb_articles a
    left join public.profiles p on p.id = a.author_id
    order by case a.status when 'em_revisao' then 0 when 'rascunho' then 1 when 'publicado' then 2 else 3 end,
             a.updated_at desc
    limit 200;
end
$fn$;

create function public.sd_kb_save(
  p_id uuid, p_slug text, p_title text, p_body text, p_product text, p_visibility text)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.sd_require_agent();
  v_slug  text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug, '')));
  v_title text := pg_catalog.btrim(coalesce(p_title, ''));
  v_body  text := pg_catalog.btrim(coalesce(p_body, ''));
  v       private.sd_kb_articles;
  v_id    uuid;
begin
  if v_slug !~ '^[a-z0-9][a-z0-9-]{2,79}$' then
    raise exception using errcode = '22023', message = 'invalid_slug';
  end if;
  if pg_catalog.char_length(v_title) not between 3 and 160 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if pg_catalog.char_length(v_body) not between 20 and 20000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites', 'geral') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if p_visibility is null or p_visibility not in ('publico', 'interno') then
    raise exception using errcode = '22023', message = 'invalid_visibility';
  end if;
  if exists (select 1 from private.sd_kb_articles a where a.slug = v_slug and (p_id is null or a.id <> p_id)) then
    raise exception using errcode = 'PT409', message = 'slug_in_use';
  end if;

  if p_id is null then
    insert into private.sd_kb_articles (slug, title, body, product, visibility, status, author_id)
    values (v_slug, v_title, v_body, p_product, p_visibility, 'rascunho', v_uid)
    returning id into v_id;
    return v_id;
  end if;

  select * into v from private.sd_kb_articles a where a.id = p_id for update;
  if not found or not (v.author_id = v_uid or private.sd_is_manager()) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.status not in ('rascunho', 'publicado') then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  -- Editar um artigo publicado cria nova versão em rascunho: volta a exigir revisão.
  update private.sd_kb_articles
     set slug = v_slug, title = v_title, body = v_body, product = p_product, visibility = p_visibility,
         status = 'rascunho', reviewer_id = null, published_at = null, version = v.version + 1
   where id = p_id;
  if v.status = 'publicado' then
    perform private.write_audit('sd_kb_unpublished', 'sd_kb_article', p_id::text, null,
      pg_catalog.jsonb_build_object('slug', v_slug, 'version', v.version + 1));
  end if;
  return p_id;
end
$fn$;

create function public.sd_kb_submit(p_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
  v     private.sd_kb_articles;
begin
  select * into v from private.sd_kb_articles a where a.id = p_id for update;
  if not found or v.author_id <> v_uid then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.status <> 'rascunho' then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  update private.sd_kb_articles set status = 'em_revisao', review_note = null where id = p_id;
  perform private.sd_notify_managers(null, 'kb_revisao', 'kb:' || p_id || ':' || v.version);
end
$fn$;

create function public.sd_kb_review(p_id uuid, p_approve boolean, p_note text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v      private.sd_kb_articles;
  v_note text;
begin
  if not private.sd_has_level(2) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into v from private.sd_kb_articles a where a.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.status <> 'em_revisao' or p_approve is null then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  if v.author_id = v_uid then
    raise exception using errcode = 'PT422', message = 'self_review_forbidden';
  end if;
  v_note := private.sd_reason(p_note, not p_approve);
  if p_approve then
    update private.sd_kb_articles
       set status = 'publicado', reviewer_id = v_uid, review_note = v_note, published_at = pg_catalog.now()
     where id = p_id;
  else
    update private.sd_kb_articles set status = 'rascunho', reviewer_id = v_uid, review_note = v_note where id = p_id;
  end if;
  perform private.sd_notify(v.author_id, null, 'kb_decisao', 'kbd:' || p_id || ':' || v.version);
  perform private.write_audit(case when p_approve then 'sd_kb_published' else 'sd_kb_rejected' end,
    'sd_kb_article', p_id::text, null,
    pg_catalog.jsonb_build_object('slug', v.slug, 'version', v.version, 'visibility', v.visibility));
end
$fn$;

create function public.sd_kb_archive(p_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.sd_require_agent();
  v        private.sd_kb_articles;
  v_reason text;
begin
  if not private.sd_is_manager() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into v from private.sd_kb_articles a where a.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.status = 'arquivado' then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  update private.sd_kb_articles set status = 'arquivado', review_note = v_reason where id = p_id;
  perform private.write_audit('sd_kb_archived', 'sd_kb_article', p_id::text, null,
    pg_catalog.jsonb_build_object('slug', v.slug, 'version', v.version));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 10. RPCs — Agent Workspace (staff aal2 com papel de suporte)
-- -----------------------------------------------------------------------------
create function public.sd_agent_context()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid   uuid := private.sd_require_agent();
  v_level integer;
begin
  select coalesce(max(pg_catalog.right(a.role_code, 1)::integer), 0) into v_level
  from private.role_assignments a
  where a.user_id = v_uid and a.revoked_at is null and a.role_code in ('sd_n1', 'sd_n2', 'sd_n3', 'sd_n4');
  return pg_catalog.jsonb_build_object(
    'level', case when private.sd_is_manager() then 4 else v_level end,
    'is_manager', private.sd_is_manager(),
    'is_config_admin', private.sd_is_config_admin(),
    'teams', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', t.id, 'code', t.code, 'name', t.name,
                                                                'product', t.product) order by t.name)
      from private.team_members m join private.teams t on t.id = m.team_id
      where m.user_id = v_uid and m.removed_at is null and t.active), '[]'::jsonb));
end
$fn$;

create function public.sd_teams()
  returns table (id uuid, code text, name text, product text)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  return query select t.id, t.code, t.name, t.product from private.teams t where t.active order by t.name;
end
$fn$;

create function public.sd_queue(
  p_view text default 'abertos', p_team_id uuid default null, p_product text default null, p_limit integer default 100)
  returns table (id uuid, reference text, account_name text, subject text, product text, kind text, priority text,
                 priority_validated boolean, status text, team_id uuid, team_name text, assignee_id uuid,
                 assignee_name text, support_level smallint, due_at timestamptz, sla_state text,
                 created_at timestamptz, updated_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid   uuid := private.sd_require_agent();
  v_view  text := coalesce(p_view, 'abertos');
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
  v_now   timestamptz := pg_catalog.now();
begin
  if v_view not in ('abertos', 'meus', 'sem_atribuicao', 'p1p2', 'sla', 'concluidos') then
    raise exception using errcode = '22023', message = 'invalid_view';
  end if;
  return query
    with q as (
      select t.*,
             case when t.status in ('resolvido', 'encerrado', 'cancelado') then null
                  when t.first_responded_at is null then t.first_response_due_at
                  when t.paused_at is null then t.resolution_due_at end as v_due,
             case when t.first_responded_at is null then 'primeira_resposta' else 'resolucao' end as v_metric
      from private.sd_tickets t
      where private.sd_can_view(t.id)
        and (p_team_id is null or t.team_id = p_team_id)
        and (p_product is null or t.product = p_product)
    )
    select q.id, q.reference, a.name, q.subject, q.product, q.kind, q.priority, q.priority_validated, q.status,
           q.team_id, tm.name, q.assignee_id, p.full_name, q.support_level, q.v_due,
           case when q.status in ('resolvido', 'encerrado', 'cancelado') then
                  case when q.first_response_breached or q.resolution_breached then 'violado' else 'cumprido' end
                when q.v_due is not null and v_now >= q.v_due then 'vencido'
                when exists (select 1 from private.sd_sla_alerts al
                             where al.ticket_id = q.id and al.metric = q.v_metric and al.threshold = 80
                               and al.cycle = q.cycle) then 'aviso'
                when q.first_response_breached or q.resolution_breached then 'violado'
                else 'ok' end,
           q.created_at, q.updated_at
    from q
    join public.accounts a on a.id = q.account_id
    left join private.teams tm on tm.id = q.team_id
    left join public.profiles p on p.id = q.assignee_id
    where case v_view
            when 'concluidos' then q.status in ('resolvido', 'encerrado', 'cancelado')
            when 'meus' then q.assignee_id = v_uid and q.status not in ('resolvido', 'encerrado', 'cancelado')
            when 'sem_atribuicao' then q.assignee_id is null and q.status not in ('resolvido', 'encerrado', 'cancelado')
            when 'p1p2' then q.priority in ('P1', 'P2') and q.status not in ('resolvido', 'encerrado', 'cancelado')
            when 'sla' then q.status not in ('resolvido', 'encerrado', 'cancelado')
                            and q.v_due is not null and q.v_due < v_now + interval '4 hours'
            else q.status not in ('resolvido', 'encerrado', 'cancelado') end
    order by q.priority, q.v_due nulls last, q.created_at
    limit v_limit;
end
$fn$;

-- Detalhe para o AGENTE (inclui campos internos e indicadores SLA em minutos úteis).
create function public.sd_staff_ticket(p_ticket_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
  v     record;
  v_now timestamptz := pg_catalog.now();
  v_fr  integer;
  v_res integer;
begin
  select t.*, s.name as service_name, a.name as account_name, rq.full_name as requester_name,
         tm.name as team_name, asg.full_name as assignee_name, par.reference as parent_reference,
         pol.version as policy_version
    into v
  from private.sd_tickets t
  join private.sd_services s on s.code = t.service_code
  join public.accounts a on a.id = t.account_id
  join private.sd_sla_policies pol on pol.id = t.sla_policy_id
  left join public.profiles rq on rq.id = t.requester_id
  left join private.teams tm on tm.id = t.team_id
  left join public.profiles asg on asg.id = t.assignee_id
  left join private.sd_tickets par on par.id = t.parent_ticket_id
  where t.id = p_ticket_id and private.sd_can_view(t.id);
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v.first_responded_at is null and v.status not in ('resolvido', 'encerrado', 'cancelado') then
    v_fr := case when v_now <= v.first_response_due_at
                 then private.sd_business_minutes_between(v_now, v.first_response_due_at, v.calendar_code)
                 else -private.sd_business_minutes_between(v.first_response_due_at, v_now, v.calendar_code) end;
  end if;
  if v.resolution_due_at is not null and v.paused_at is null
     and v.status not in ('resolvido', 'encerrado', 'cancelado') then
    v_res := case when v_now <= v.resolution_due_at
                  then private.sd_business_minutes_between(v_now, v.resolution_due_at, v.calendar_code)
                  else -private.sd_business_minutes_between(v.resolution_due_at, v_now, v.calendar_code) end;
  end if;
  return pg_catalog.jsonb_build_object(
    'id', v.id, 'reference', v.reference, 'account_id', v.account_id, 'account_name', v.account_name,
    'requester_name', v.requester_name, 'subject', v.subject, 'description', v.description, 'kind', v.kind,
    'category', v.category, 'product', v.product, 'service_name', v.service_name, 'impact', v.impact,
    'urgency', v.urgency, 'priority', v.priority, 'priority_validated', v.priority_validated,
    'status', v.status, 'team_id', v.team_id, 'team_name', v.team_name, 'assignee_id', v.assignee_id,
    'assignee_name', v.assignee_name, 'support_level', v.support_level, 'parent_ticket_id', v.parent_ticket_id,
    'parent_reference', v.parent_reference, 'tier', v.tier, 'calendar_code', v.calendar_code,
    'policy_version', v.policy_version, 'first_response_due_at', v.first_response_due_at,
    'first_responded_at', v.first_responded_at, 'first_response_breached', v.first_response_breached,
    'first_response_remaining_minutes', v_fr, 'resolution_due_at', v.resolution_due_at,
    'resolution_breached', v.resolution_breached, 'resolution_remaining_minutes', v_res,
    'paused_at', v.paused_at, 'cycle', v.cycle, 'resolution_summary', v.resolution_summary,
    'resolved_at', v.resolved_at, 'closed_at', v.closed_at, 'cancelled_at', v.cancelled_at,
    'version', v.version, 'created_at', v.created_at, 'updated_at', v.updated_at,
    'can_work', private.sd_can_work(v.id), 'is_manager', private.sd_is_manager(),
    'survey_rating', (select s.rating from private.sd_surveys s where s.ticket_id = v.id and s.cycle = v.cycle));
end
$fn$;

create function public.sd_staff_timeline(p_ticket_id uuid)
  returns table (entry text, entry_id bigint, actor_name text, event_type text, from_status text, to_status text,
                 body text, detail jsonb, visibility text, created_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  if not private.sd_can_view(p_ticket_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select x.entry, x.entry_id, p.full_name, x.event_type, x.from_status, x.to_status, x.body, x.detail,
           x.visibility, x.created_at
    from (
      select 'evento'::text as entry, e.id as entry_id, e.actor_id, e.event_type, e.from_status, e.to_status,
             null::text as body, e.detail, e.visibility, e.created_at
      from private.sd_events e where e.ticket_id = p_ticket_id and e.event_type not in ('message_added', 'note_added')
      union all
      select 'mensagem', m.id, m.author_id, null, null, null, m.body, '{}'::jsonb, 'cliente', m.created_at
      from private.sd_messages m where m.ticket_id = p_ticket_id
      union all
      select 'nota', n.id, n.author_id, null, null, null, n.body, '{}'::jsonb, 'interno', n.created_at
      from private.sd_internal_notes n where n.ticket_id = p_ticket_id
    ) x
    left join public.profiles p on p.id = x.actor_id
    order by x.created_at, x.entry, x.entry_id;
end
$fn$;

create function public.sd_assignable_agents(p_ticket_id uuid, p_team_id uuid default null)
  returns table (user_id uuid, full_name text)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid  uuid := private.sd_require_agent();
  t      record;
  v_team uuid;
begin
  select k.id, k.team_id, k.support_level into t from private.sd_tickets k
  where k.id = p_ticket_id and private.sd_can_view(k.id);
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  v_team := coalesce(p_team_id, t.team_id);
  return query
    select p.id, p.full_name
    from public.profiles p
    where p.kind = 'interno' and p.status = 'activo'
      and private.sd_is_eligible(p.id, v_team, t.support_level)
    order by p.full_name nulls last, p.id
    limit 200;
end
$fn$;

-- Triagem: valida impacto/urgência e prioridade (P1 exige validação do agente); motivo obrigatório
-- se a prioridade diferir da matriz ou de uma prioridade já validada. Nunca apaga violações.
create function public.sd_triage(
  p_ticket_id uuid, p_impact text, p_urgency text, p_priority text, p_reason text, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.sd_require_agent();
  t         private.sd_tickets;
  v_matrix  text;
  v_new     text;
  v_reason  text;
  v_status  text;
  v_event   bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status in ('resolvido', 'encerrado', 'cancelado') then
    raise exception using errcode = 'PT409', message = 'ticket_closed';
  end if;
  if p_impact is null or p_impact not in ('alto', 'medio', 'baixo') then
    raise exception using errcode = '22023', message = 'invalid_impact';
  end if;
  if p_urgency is null or p_urgency not in ('alta', 'media', 'baixa') then
    raise exception using errcode = '22023', message = 'invalid_urgency';
  end if;
  v_matrix := private.sd_priority(p_impact, p_urgency);
  v_new := coalesce(nullif(pg_catalog.btrim(coalesce(p_priority, '')), ''), v_matrix);
  if v_new not in ('P1', 'P2', 'P3', 'P4') then
    raise exception using errcode = '22023', message = 'invalid_priority';
  end if;
  v_reason := private.sd_reason(p_reason, v_new <> v_matrix or (t.priority_validated and v_new <> t.priority));
  v_status := case when t.status = 'aberto' then 'triagem' else t.status end;

  update private.sd_tickets
     set impact = p_impact, urgency = p_urgency, priority = v_new, priority_validated = true, status = v_status,
         first_response_due_at = case when first_responded_at is null and v_new <> t.priority
                                      then private.sd_due(t.sla_policy_id, v_new, 'primeira_resposta', t.created_at, t.calendar_code)
                                      else first_response_due_at end,
         resolution_due_at = case when v_new <> t.priority and paused_at is null
                                  then private.sd_due(t.sla_policy_id, v_new, 'resolucao', t.cycle_started_at, t.calendar_code)
                                  else resolution_due_at end,
         version = version + 1
   where id = t.id;

  v_event := private.sd_add_event(t.id, 'triaged', t.status, v_status,
    pg_catalog.jsonb_build_object('impact', p_impact, 'urgency', p_urgency, 'priority_from', t.priority,
                                  'priority_to', v_new, 'reason', v_reason), 'interno');
  if v_status <> t.status then
    perform private.sd_add_event(t.id, 'status_changed', t.status, v_status, '{}'::jsonb, 'cliente');
  end if;
  if v_new <> t.priority then
    perform private.sd_add_event(t.id, 'priority_changed', null, null,
      pg_catalog.jsonb_build_object('from', t.priority, 'to', v_new), 'cliente');
    perform private.write_audit('sd_priority_changed', 'sd_ticket', t.id::text,
      pg_catalog.jsonb_build_object('priority', t.priority),
      pg_catalog.jsonb_build_object('reference', t.reference, 'priority', v_new, 'event_id', v_event));
  end if;
  return t.version + 1;
end
$fn$;

-- Atribuição e transferência (RF07): só agentes elegíveis; motivo na transferência/reatribuição.
-- Gestão atribui a qualquer elegível; um agente só a si próprio (ou transfere sem responsável).
create function public.sd_assign(
  p_ticket_id uuid, p_team_id uuid, p_assignee_id uuid, p_reason text, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.sd_require_agent();
  t         private.sd_tickets;
  v_mgr     boolean := private.sd_is_manager();
  v_team    uuid;
  v_product text;
  v_reason  text;
  v_status  text;
  v_event   bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not (v_mgr or private.sd_can_work(t.id)) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status in ('resolvido', 'encerrado', 'cancelado') then
    raise exception using errcode = 'PT409', message = 'ticket_closed';
  end if;
  v_team := coalesce(p_team_id, t.team_id);
  if v_team is not null then
    select tm.product into v_product from private.teams tm where tm.id = v_team and tm.active;
    if not found then
      raise exception using errcode = '22023', message = 'invalid_team';
    end if;
    if v_product not in (t.product, 'geral') then
      raise exception using errcode = 'PT422', message = 'team_product_mismatch';
    end if;
  end if;
  if not v_mgr and p_assignee_id is not null and p_assignee_id <> v_uid then
    raise exception using errcode = 'PT422', message = 'assign_others_forbidden';
  end if;
  if p_assignee_id is not null and not private.sd_is_eligible(p_assignee_id, v_team, t.support_level) then
    raise exception using errcode = 'PT422', message = 'assignee_not_eligible';
  end if;
  if v_team is not distinct from t.team_id and p_assignee_id is not distinct from t.assignee_id then
    raise exception using errcode = 'PT409', message = 'no_change';
  end if;
  v_reason := private.sd_reason(p_reason,
    v_team is distinct from t.team_id
    or (t.assignee_id is not null and p_assignee_id is distinct from t.assignee_id));
  v_status := case
    when p_assignee_id is not null and t.status in ('aberto', 'triagem') then 'atribuido'
    when p_assignee_id is null and t.status in ('atribuido', 'em_tratamento') then 'triagem'
    else t.status end;

  update private.sd_tickets
     set team_id = v_team, assignee_id = p_assignee_id, status = v_status, version = version + 1
   where id = t.id;

  if v_team is distinct from t.team_id then
    v_event := private.sd_add_event(t.id, 'transferred', null, null,
      pg_catalog.jsonb_build_object('from_team', t.team_id, 'to_team', v_team, 'reason', v_reason), 'interno');
  end if;
  if p_assignee_id is distinct from t.assignee_id then
    v_event := private.sd_add_event(t.id, 'assigned', null, null,
      pg_catalog.jsonb_build_object('from', t.assignee_id, 'to', p_assignee_id, 'reason', v_reason), 'interno');
  end if;
  if v_status <> t.status then
    perform private.sd_add_event(t.id, 'status_changed', t.status, v_status, '{}'::jsonb, 'cliente');
  end if;
  if p_assignee_id is not null then
    perform private.sd_notify(p_assignee_id, t.id, 'atribuido', 'atr:' || t.id || ':' || v_event);
  elsif v_team is distinct from t.team_id then
    t.team_id := v_team;
    t.assignee_id := null;
    perform private.sd_notify_staff(t, 'atribuido', 'atr:' || t.id || ':' || v_event);
  end if;
  perform private.write_audit('sd_ticket_assigned', 'sd_ticket', t.id::text,
    pg_catalog.jsonb_build_object('team_id', t.team_id, 'assignee_id', t.assignee_id),
    pg_catalog.jsonb_build_object('reference', t.reference, 'team_id', v_team, 'assignee_id', p_assignee_id,
                                  'event_id', v_event));
  return t.version + 1;
end
$fn$;

-- Estados de trabalho: atribuido → em_tratamento (só o responsável ou a gestão);
-- em_tratamento ↔ em_espera (motivo obrigatório; pausa só se a política o permitir).
create function public.sd_set_status(p_ticket_id uuid, p_to text, p_reason text, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.sd_require_agent();
  t        private.sd_tickets;
  v_reason text;
  v_pause  boolean;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_to = 'em_tratamento' and t.status = 'atribuido' then
    if t.assignee_id <> v_uid and not private.sd_is_manager() then
      raise exception using errcode = 'PT422', message = 'not_assignee';
    end if;
    update private.sd_tickets set status = 'em_tratamento', version = version + 1 where id = t.id;
    perform private.sd_add_event(t.id, 'status_changed', t.status, 'em_tratamento', '{}'::jsonb, 'cliente');
  elsif p_to = 'em_espera' and t.status = 'em_tratamento' then
    v_reason := private.sd_reason(p_reason, true);
    select p.pause_on_customer_wait into v_pause from private.sd_sla_policies p where p.id = t.sla_policy_id;
    update private.sd_tickets
       set status = 'em_espera', paused_at = case when v_pause then pg_catalog.now() end, version = version + 1
     where id = t.id;
    perform private.sd_add_event(t.id, 'waiting', t.status, 'em_espera',
      pg_catalog.jsonb_build_object('reason', v_reason, 'pause_applied', v_pause), 'cliente');
    perform private.sd_notify(t.requester_id, t.id, 'aguarda_cliente', 'espera:' || t.id || ':' || t.version);
  elsif p_to = 'em_tratamento' and t.status = 'em_espera' then
    v_reason := private.sd_reason(p_reason, false);
    update private.sd_tickets
       set status = 'em_tratamento', resolution_due_at = private.sd_resumed_due(t), paused_at = null,
           version = version + 1
     where id = t.id;
    perform private.sd_add_event(t.id, 'resumed', t.status, 'em_tratamento',
      pg_catalog.jsonb_build_object('reason', v_reason, 'by', 'agente'), 'cliente');
  else
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  return t.version + 1;
end
$fn$;

-- Resolução (N2+ ou gestão): solução obrigatória; regista violação de resolução se tardia.
create function public.sd_resolve(p_ticket_id uuid, p_solution text, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid      uuid := private.sd_require_agent();
  v_solution text := nullif(pg_catalog.btrim(coalesce(p_solution, '')), '');
  v_now      timestamptz := pg_catalog.now();
  t          private.sd_tickets;
  v_due      timestamptz;
  v_late     boolean;
  v_event    bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not private.sd_has_level(2) then
    raise exception using errcode = 'PT422', message = 'level_insufficient';
  end if;
  if t.status not in ('em_tratamento', 'em_espera') then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  if v_solution is null then
    raise exception using errcode = 'PT422', message = 'solution_required';
  end if;
  if pg_catalog.char_length(v_solution) not between 10 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_solution';
  end if;
  -- A solução é uma resposta humana pública: conta como primeira resposta se ainda não houve.
  perform private.sd_record_first_response(t);
  v_due := private.sd_resumed_due(t);
  v_late := v_due is not null and v_now > v_due;
  update private.sd_tickets
     set status = 'resolvido', resolved_at = v_now, resolution_summary = v_solution, paused_at = null,
         resolution_due_at = v_due, resolution_breached = resolution_breached or v_late, version = version + 1
   where id = t.id;
  v_event := private.sd_add_event(t.id, 'resolved', t.status, 'resolvido',
    pg_catalog.jsonb_build_object('cycle', t.cycle, 'late', v_late), 'cliente');
  if v_late and not t.resolution_breached then
    perform private.sd_add_event(t.id, 'sla_breached', null, null,
      pg_catalog.jsonb_build_object('metric', 'resolucao', 'cycle', t.cycle), 'interno');
  end if;
  perform private.sd_notify(t.requester_id, t.id, 'resolvido', 'resolvido:' || t.id || ':' || t.cycle);
  perform private.write_audit('sd_ticket_resolved', 'sd_ticket', t.id::text, null,
    pg_catalog.jsonb_build_object('reference', t.reference, 'cycle', t.cycle, 'event_id', v_event));
  return t.version + 1;
end
$fn$;

create function public.sd_close(p_ticket_id uuid, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
  t     private.sd_tickets;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status <> 'resolvido' then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  update private.sd_tickets set status = 'encerrado', closed_at = pg_catalog.now(), version = version + 1
   where id = t.id;
  perform private.sd_add_event(t.id, 'closed', 'resolvido', 'encerrado',
    pg_catalog.jsonb_build_object('by', 'agente'), 'cliente');
  return t.version + 1;
end
$fn$;

-- Escalonamento N1→N4 (motivo obrigatório). Responsável sem nível suficiente é retirado.
create function public.sd_escalate(p_ticket_id uuid, p_to_level integer, p_reason text, p_expected_version integer)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid      uuid := private.sd_require_agent();
  t          private.sd_tickets;
  v_reason   text;
  v_keep     boolean;
  v_status   text;
  v_event    bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, p_expected_version);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status in ('resolvido', 'encerrado', 'cancelado') then
    raise exception using errcode = 'PT409', message = 'ticket_closed';
  end if;
  if p_to_level is null or p_to_level <= t.support_level or p_to_level > 4 then
    raise exception using errcode = '22023', message = 'invalid_level';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  v_keep := t.assignee_id is not null and private.sd_is_eligible(t.assignee_id, t.team_id, p_to_level);
  v_status := case when not v_keep and t.status in ('atribuido', 'em_tratamento') then 'triagem' else t.status end;
  update private.sd_tickets
     set support_level = p_to_level,
         assignee_id = case when v_keep then assignee_id end,
         status = v_status,
         version = version + 1
   where id = t.id;
  v_event := private.sd_add_event(t.id, 'escalated', null, null,
    pg_catalog.jsonb_build_object('from_level', t.support_level, 'to_level', p_to_level, 'reason', v_reason,
                                  'assignee_kept', v_keep), 'interno');
  if v_status <> t.status then
    perform private.sd_add_event(t.id, 'status_changed', t.status, v_status, '{}'::jsonb, 'cliente');
  end if;
  perform private.sd_notify_managers(t.id, 'escalonado', 'esc:' || t.id || ':' || p_to_level);
  perform private.write_audit('sd_ticket_escalated', 'sd_ticket', t.id::text,
    pg_catalog.jsonb_build_object('support_level', t.support_level),
    pg_catalog.jsonb_build_object('reference', t.reference, 'support_level', p_to_level, 'event_id', v_event));
  return t.version + 1;
end
$fn$;

-- Resposta pública do agente: a primeira encerra o relógio de primeira resposta.
create function public.sd_agent_reply(p_ticket_id uuid, p_body text)
  returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v_body text := pg_catalog.btrim(coalesce(p_body, ''));
  t      private.sd_tickets;
  v_id   bigint;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status in ('encerrado', 'cancelado') then
    raise exception using errcode = 'PT409', message = 'ticket_closed';
  end if;
  if pg_catalog.char_length(v_body) not between 1 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  insert into private.sd_messages (ticket_id, author_id, from_staff, body)
  values (t.id, v_uid, true, v_body) returning id into v_id;
  perform private.sd_add_event(t.id, 'message_added', null, null, pg_catalog.jsonb_build_object('message_id', v_id), 'cliente');
  perform private.sd_record_first_response(t);
  perform private.sd_notify(t.requester_id, t.id, 'resposta', 'resp:' || v_id);
  return v_id;
end
$fn$;

create function public.sd_add_note(p_ticket_id uuid, p_body text)
  returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v_body text := pg_catalog.btrim(coalesce(p_body, ''));
  v_id   bigint;
begin
  if not private.sd_can_view(p_ticket_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if pg_catalog.char_length(v_body) not between 1 and 5000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  insert into private.sd_internal_notes (ticket_id, author_id, body) values (p_ticket_id, v_uid, v_body)
  returning id into v_id;
  perform private.sd_add_event(p_ticket_id, 'note_added', null, null, pg_catalog.jsonb_build_object('note_id', v_id), 'interno');
  return v_id;
end
$fn$;

create function public.sd_staff_reopen(p_ticket_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.sd_require_agent();
  t        private.sd_tickets;
  v_reason text;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.status not in ('resolvido', 'encerrado') then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  perform private.sd_do_reopen(t, v_reason);
end
$fn$;

create function public.sd_staff_cancel(p_ticket_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.sd_require_agent();
  t        private.sd_tickets;
  v_reason text;
  v_event  bigint;
begin
  if not private.sd_is_manager() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  t := private.sd_lock_ticket(p_ticket_id, null);
  if t.status in ('resolvido', 'encerrado', 'cancelado') then
    raise exception using errcode = 'PT422', message = 'transition_not_allowed';
  end if;
  v_reason := private.sd_reason(p_reason, true);
  update private.sd_tickets
     set status = 'cancelado', cancelled_at = pg_catalog.now(), cancel_reason = v_reason, paused_at = null,
         version = version + 1
   where id = t.id;
  v_event := private.sd_add_event(t.id, 'cancelled', t.status, 'cancelado',
    pg_catalog.jsonb_build_object('reason', v_reason, 'by', 'gestao'), 'cliente');
  perform private.sd_notify(t.requester_id, t.id, 'cancelado', 'cancelado:' || t.id);
  perform private.write_audit('sd_ticket_cancelled', 'sd_ticket', t.id::text, null,
    pg_catalog.jsonb_build_object('reference', t.reference, 'by', 'gestao', 'event_id', v_event));
end
$fn$;

-- Incidente relacionado (RF04): um nível (o principal não tem principal nem pode ser o próprio).
create function public.sd_link_incident(p_ticket_id uuid, p_parent_id uuid, p_reason text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.sd_require_agent();
  t        private.sd_tickets;
  v_parent record;
  v_reason text;
begin
  t := private.sd_lock_ticket(p_ticket_id, null);
  if not private.sd_can_work(t.id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select k.id, k.kind, k.parent_ticket_id, k.reference into v_parent from private.sd_tickets k
  where k.id = p_parent_id and private.sd_can_view(k.id);
  if not found or p_parent_id = t.id then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if t.kind <> 'incidente' or v_parent.kind <> 'incidente' then
    raise exception using errcode = 'PT422', message = 'not_incident';
  end if;
  if v_parent.parent_ticket_id is not null
     or exists (select 1 from private.sd_tickets c where c.parent_ticket_id = t.id) then
    raise exception using errcode = 'PT422', message = 'link_depth';
  end if;
  v_reason := private.sd_reason(p_reason, false);
  update private.sd_tickets set parent_ticket_id = p_parent_id where id = t.id;
  perform private.sd_add_event(t.id, 'linked', null, null,
    pg_catalog.jsonb_build_object('parent_id', p_parent_id, 'parent_reference', v_parent.reference,
                                  'reason', v_reason), 'interno');
end
$fn$;

-- Monitorização SLA (RF11): alertas 80% e 100% por métrica e ciclo, deduplicados; a 100% a
-- violação fica registada (e nunca se apaga). Chamado pela gestão (ou por agendador futuro).
create function public.sd_sla_scan()
  returns integer
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.sd_require_agent();
  v_now     timestamptz := pg_catalog.now();
  r         private.sd_tickets;
  v_count   integer := 0;
  v_metric  text;
  v_start   timestamptz;
  v_due     timestamptz;
  v_target  integer;
  v_elapsed integer;
  v_th      smallint;
  v_alert   bigint;
begin
  if not private.sd_is_manager() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  for r in
    select * from private.sd_tickets t
    where t.status not in ('resolvido', 'encerrado', 'cancelado')
    order by t.created_at
    for update
  loop
    foreach v_metric in array array['primeira_resposta', 'resolucao'] loop
      if v_metric = 'primeira_resposta' then
        continue when r.first_responded_at is not null;
        v_start := r.created_at;
        v_due := r.first_response_due_at;
      else
        continue when r.resolution_due_at is null or r.paused_at is not null;
        v_start := r.cycle_started_at;
        v_due := r.resolution_due_at;
      end if;
      if v_now >= v_due then
        v_th := 100;
      else
        v_target := private.sd_business_minutes_between(v_start, v_due, r.calendar_code);
        v_elapsed := private.sd_business_minutes_between(v_start, v_now, r.calendar_code);
        continue when v_target <= 0 or v_elapsed * 100 < v_target * 80;
        v_th := 80;
      end if;
      v_alert := null;
      insert into private.sd_sla_alerts (ticket_id, metric, threshold, cycle)
      values (r.id, v_metric, v_th, r.cycle)
      on conflict (ticket_id, metric, threshold, cycle) do nothing
      returning id into v_alert;
      continue when v_alert is null;
      v_count := v_count + 1;
      perform private.sd_add_event(r.id, 'sla_alert', null, null,
        pg_catalog.jsonb_build_object('metric', v_metric, 'threshold', v_th, 'cycle', r.cycle), 'interno');
      if v_th = 100 then
        if v_metric = 'primeira_resposta' and not r.first_response_breached then
          update private.sd_tickets set first_response_breached = true where id = r.id;
          perform private.sd_add_event(r.id, 'sla_breached', null, null,
            pg_catalog.jsonb_build_object('metric', v_metric, 'cycle', r.cycle), 'interno');
        elsif v_metric = 'resolucao' and not r.resolution_breached then
          update private.sd_tickets set resolution_breached = true where id = r.id;
          perform private.sd_add_event(r.id, 'sla_breached', null, null,
            pg_catalog.jsonb_build_object('metric', v_metric, 'cycle', r.cycle), 'interno');
        end if;
      end if;
      perform private.sd_notify_staff(r, case when v_th = 80 then 'sla_80' else 'sla_100' end,
        'sla:' || r.id || ':' || v_metric || ':' || v_th || ':' || r.cycle);
      perform private.sd_notify_managers(r.id, case when v_th = 80 then 'sla_80' else 'sla_100' end,
        'sla:' || r.id || ':' || v_metric || ':' || v_th || ':' || r.cycle);
    end loop;
  end loop;
  return v_count;
end
$fn$;

-- Indicadores (RF12) com denominadores explícitos; âmbito = pedidos visíveis a quem chama.
create function public.sd_dashboard(p_product text default null, p_team_id uuid default null, p_days integer default 30)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 366);
  v_now  timestamptz := pg_catalog.now();
  v_from timestamptz;
  v_out  jsonb;
begin
  v_from := v_now - pg_catalog.make_interval(days => v_days);
  with scope as (
    select t.* from private.sd_tickets t
    where private.sd_can_view(t.id)
      and (p_product is null or t.product = p_product)
      and (p_team_id is null or t.team_id = p_team_id)
  ),
  backlog as (select * from scope where status not in ('encerrado', 'cancelado')),
  fr as (
    select private.sd_business_minutes_between(s.created_at, s.first_responded_at, s.calendar_code) as m,
           (s.first_responded_at <= s.first_response_due_at and not s.first_response_breached) as met
    from scope s where s.first_responded_at is not null and s.first_responded_at >= v_from
  ),
  res as (
    select private.sd_business_minutes_between(s.cycle_started_at, s.resolved_at, s.calendar_code) as m,
           case when s.resolution_due_at is null then null
                else s.resolved_at <= s.resolution_due_at and not s.resolution_breached end as met
    from scope s where s.resolved_at is not null and s.resolved_at >= v_from
  ),
  goals as (
    select met from fr
    union all
    select met from res where met is not null
  ),
  -- Resoluções elegíveis para CSAT: uma por ciclo resolvido no período (reaberturas contam à parte).
  resolved_cycles as (
    select e.id from private.sd_events e join scope s on s.id = e.ticket_id
    where e.event_type = 'resolved' and e.created_at >= v_from
  ),
  csat as (
    select v.rating from private.sd_surveys v join scope s on s.id = v.ticket_id where v.created_at >= v_from
  )
  select pg_catalog.jsonb_build_object(
    'period_days', v_days,
    'backlog', (select count(*) from backlog),
    'by_priority', coalesce((select pg_catalog.jsonb_object_agg(priority, n)
                             from (select priority, count(*) n from backlog group by priority) x), '{}'::jsonb),
    'by_product', coalesce((select pg_catalog.jsonb_object_agg(product, n)
                            from (select product, count(*) n from backlog group by product) x), '{}'::jsonb),
    'by_status', coalesce((select pg_catalog.jsonb_object_agg(status, n)
                           from (select status, count(*) n from backlog group by status) x), '{}'::jsonb),
    'aging', (select pg_catalog.jsonb_build_object(
                'ate_1d', count(*) filter (where v_now - created_at < interval '1 day'),
                'de_1_a_3d', count(*) filter (where v_now - created_at >= interval '1 day' and v_now - created_at < interval '3 days'),
                'de_3_a_7d', count(*) filter (where v_now - created_at >= interval '3 days' and v_now - created_at < interval '7 days'),
                'mais_7d', count(*) filter (where v_now - created_at >= interval '7 days'))
              from backlog where status <> 'resolvido'),
    'open_overdue', (select count(*) from backlog
                     where status <> 'resolvido'
                       and ((first_responded_at is null and first_response_due_at < v_now)
                            or (resolution_due_at is not null and paused_at is null and resolution_due_at < v_now))),
    'first_response', (select pg_catalog.jsonb_build_object(
                          'count', count(*),
                          'median_minutes', percentile_cont(0.5) within group (order by m),
                          'p90_minutes', percentile_cont(0.9) within group (order by m)) from fr),
    'resolution', (select pg_catalog.jsonb_build_object(
                      'count', count(*),
                      'median_minutes', percentile_cont(0.5) within group (order by m),
                      'p90_minutes', percentile_cont(0.9) within group (order by m)) from res),
    'sla', (select pg_catalog.jsonb_build_object(
               'eligible', count(*),
               'met', count(*) filter (where met),
               'compliance_pct', case when count(*) > 0
                                      then round(count(*) filter (where met) * 100.0 / count(*), 1) end) from goals),
    'csat', (select pg_catalog.jsonb_build_object(
                'responses', count(*),
                'positive', count(*) filter (where rating >= 4),
                'csat_pct', case when count(*) > 0 then round(count(*) filter (where rating >= 4) * 100.0 / count(*), 1) end,
                'eligible_resolutions', (select count(*) from resolved_cycles),
                'response_rate_pct', case when (select count(*) from resolved_cycles) > 0
                                          then round(count(*) * 100.0 / (select count(*) from resolved_cycles), 1) end)
             from csat)
  ) into v_out;
  return v_out;
end
$fn$;

-- -----------------------------------------------------------------------------
-- 11. RPCs — configuração (sd_admin ou admin; aal2)
-- -----------------------------------------------------------------------------
create function public.sd_admin_services()
  returns table (code text, product text, name text, description text, default_team_id uuid, team_name text,
                 active boolean, sort_order integer)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select s.code, s.product, s.name, s.description, s.default_team_id, t.name, s.active, s.sort_order
    from private.sd_services s left join private.teams t on t.id = s.default_team_id
    order by s.sort_order, s.code;
end
$fn$;

create function public.sd_admin_upsert_service(
  p_code text, p_product text, p_name text, p_description text, p_default_team_id uuid, p_active boolean)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v_code text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_code, '')));
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_desc text := pg_catalog.btrim(coalesce(p_description, ''));
  v_team_product text;
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_code !~ '^[a-z][a-z0-9_]{2,39}$' then
    raise exception using errcode = '22023', message = 'invalid_code';
  end if;
  if p_product is null or p_product not in ('hcm', 'core', 'pos', 'websites') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if pg_catalog.char_length(v_name) not between 3 and 120 then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if pg_catalog.char_length(v_desc) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;
  if p_default_team_id is not null then
    select t.product into v_team_product from private.teams t where t.id = p_default_team_id and t.active;
    if not found then
      raise exception using errcode = '22023', message = 'invalid_team';
    end if;
    if v_team_product not in (p_product, 'geral') then
      raise exception using errcode = 'PT422', message = 'team_product_mismatch';
    end if;
  end if;
  insert into private.sd_services (code, product, name, description, default_team_id, active)
  values (v_code, p_product, v_name, v_desc, p_default_team_id, coalesce(p_active, true))
  on conflict (code) do update
    set product = excluded.product, name = excluded.name, description = excluded.description,
        default_team_id = excluded.default_team_id, active = excluded.active;
  perform private.write_audit('sd_service_saved', 'sd_service', v_code, null,
    pg_catalog.jsonb_build_object('product', p_product, 'default_team_id', p_default_team_id,
                                  'active', coalesce(p_active, true)));
end
$fn$;

create function public.sd_sla_policies()
  returns table (policy_id uuid, tier text, version integer, is_current boolean, pause_on_customer_wait boolean,
                 published_at timestamptz, priority text, first_response_amount integer, first_response_unit text,
                 resolution_amount integer, resolution_unit text)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  return query
    select p.id, p.tier, p.version, p.id = private.sd_current_policy(p.tier), p.pause_on_customer_wait,
           p.published_at, t.priority, t.first_response_amount, t.first_response_unit, t.resolution_amount,
           t.resolution_unit
    from private.sd_sla_policies p join private.sd_sla_targets t on t.policy_id = p.id
    order by p.tier, p.version desc, t.priority;
end
$fn$;

-- Nova versão da política (nunca altera versões anteriores nem pedidos já abertos).
create function public.sd_admin_publish_sla_policy(
  p_tier text, p_targets jsonb, p_pause_on_customer_wait boolean, p_note text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.sd_require_agent();
  v_note    text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  v_version integer;
  v_id      uuid;
  v_p       text;
  v_t       jsonb;
  v_fr      jsonb;
  v_res     jsonb;
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_tier is null or p_tier not in ('standard', 'priority', 'premium') then
    raise exception using errcode = '22023', message = 'invalid_tier';
  end if;
  if p_targets is null or pg_catalog.jsonb_typeof(p_targets) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_targets';
  end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 500 then
    raise exception using errcode = '22023', message = 'invalid_note';
  end if;
  foreach v_p in array array['P1', 'P2', 'P3', 'P4'] loop
    v_t := p_targets -> v_p;
    v_fr := v_t -> 'first_response';
    v_res := v_t -> 'resolution';
    if v_t is null or v_fr is null or pg_catalog.jsonb_typeof(v_fr -> 'amount') <> 'number'
       or (v_fr ->> 'unit') is null or (v_fr ->> 'unit') not in ('horas_uteis', 'dias_uteis')
       or (v_fr ->> 'amount')::numeric not between 1 and 1000 or (v_fr ->> 'amount')::numeric % 1 <> 0
       or (v_res is not null and pg_catalog.jsonb_typeof(v_res) <> 'null'
           and (pg_catalog.jsonb_typeof(v_res -> 'amount') <> 'number'
                or (v_res ->> 'unit') is null or (v_res ->> 'unit') not in ('horas_uteis', 'dias_uteis')
                or (v_res ->> 'amount')::numeric not between 1 and 1000 or (v_res ->> 'amount')::numeric % 1 <> 0)) then
      raise exception using errcode = '22023', message = 'invalid_targets';
    end if;
  end loop;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('kilvora.sd_policy:' || p_tier));
  select coalesce(max(p.version), 0) + 1 into v_version from private.sd_sla_policies p where p.tier = p_tier;
  insert into private.sd_sla_policies (tier, version, pause_on_customer_wait, note, published_by)
  values (p_tier, v_version, coalesce(p_pause_on_customer_wait, false), v_note, v_uid)
  returning id into v_id;
  foreach v_p in array array['P1', 'P2', 'P3', 'P4'] loop
    v_fr := p_targets -> v_p -> 'first_response';
    v_res := p_targets -> v_p -> 'resolution';
    insert into private.sd_sla_targets (policy_id, priority, first_response_amount, first_response_unit,
                                        resolution_amount, resolution_unit)
    values (v_id, v_p, (v_fr ->> 'amount')::integer, v_fr ->> 'unit',
            case when v_res is null or pg_catalog.jsonb_typeof(v_res) = 'null' then null else (v_res ->> 'amount')::integer end,
            case when v_res is null or pg_catalog.jsonb_typeof(v_res) = 'null' then null else v_res ->> 'unit' end);
  end loop;
  perform private.write_audit('sd_sla_policy_published', 'sd_sla_policy', v_id::text, null,
    pg_catalog.jsonb_build_object('tier', p_tier, 'version', v_version,
                                  'pause_on_customer_wait', coalesce(p_pause_on_customer_wait, false)));
  return pg_catalog.jsonb_build_object('id', v_id, 'tier', p_tier, 'version', v_version);
end
$fn$;

create function public.sd_calendars_overview()
  returns table (code text, name text, timezone text, work_start text, work_end text, work_days smallint[],
                 holidays jsonb)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  return query
    select c.code, c.name, c.timezone, pg_catalog.to_char(c.work_start, 'HH24:MI'),
           pg_catalog.to_char(c.work_end, 'HH24:MI'), c.work_days,
           coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', h.day, 'name', h.name) order by h.day)
                     from private.sd_calendar_holidays h
                     where h.calendar_code = c.code and h.active and h.day >= current_date - 31), '[]'::jsonb)
    from private.sd_calendars c order by c.code;
end
$fn$;

create function public.sd_admin_add_holiday(p_calendar text, p_day date, p_name text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if not exists (select 1 from private.sd_calendars c where c.code = p_calendar) then
    raise exception using errcode = '22023', message = 'invalid_calendar';
  end if;
  if p_day is null or p_day < current_date - 366 or p_day > current_date + 1100 then
    raise exception using errcode = '22023', message = 'invalid_day';
  end if;
  if pg_catalog.char_length(v_name) not between 3 and 80 then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if exists (select 1 from private.sd_calendar_holidays h
             where h.calendar_code = p_calendar and h.day = p_day and h.active) then
    raise exception using errcode = 'PT409', message = 'holiday_exists';
  end if;
  if exists (select 1 from private.sd_calendar_holidays h where h.calendar_code = p_calendar and h.day = p_day) then
    -- Reactivação de um feriado removido (só datas futuras: a política de UPDATE o garante).
    if p_day <= current_date then
      raise exception using errcode = 'PT422', message = 'past_holiday';
    end if;
    update private.sd_calendar_holidays h
       set name = v_name, active = true, removed_by = null, removed_at = null
     where h.calendar_code = p_calendar and h.day = p_day;
  else
    insert into private.sd_calendar_holidays (calendar_code, day, name, created_by)
    values (p_calendar, p_day, v_name, v_uid);
  end if;
  perform private.write_audit('sd_holiday_added', 'sd_calendar', p_calendar, null,
    pg_catalog.jsonb_build_object('day', p_day));
end
$fn$;

create function public.sd_admin_remove_holiday(p_calendar text, p_day date)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_day is null or p_day <= current_date then
    raise exception using errcode = 'PT422', message = 'past_holiday';
  end if;
  update private.sd_calendar_holidays h
     set active = false, removed_by = v_uid, removed_at = pg_catalog.now()
   where h.calendar_code = p_calendar and h.day = p_day and h.active;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  perform private.write_audit('sd_holiday_removed', 'sd_calendar', p_calendar, null,
    pg_catalog.jsonb_build_object('day', p_day));
end
$fn$;

create function public.sd_admin_account_support()
  returns table (account_id uuid, account_name text, country text, tier text, calendar_code text, configured boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := private.sd_require_agent();
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return query
    select a.id, a.name, a.country, coalesce(s.tier, 'standard'),
           coalesce(s.calendar_code, case when a.country = 'BR' then 'br_sao_paulo' else 'ao_luanda' end),
           s.account_id is not null
    from public.accounts a left join private.sd_account_support s on s.account_id = a.id
    where a.status = 'activa'
    order by a.name, a.id
    limit 500;
end
$fn$;

create function public.sd_admin_set_account_support(p_account_id uuid, p_tier text, p_calendar text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
begin
  if not private.sd_is_config_admin() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_account_id is null or not exists (select 1 from public.accounts a where a.id = p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_tier is null or p_tier not in ('standard', 'priority', 'premium') then
    raise exception using errcode = '22023', message = 'invalid_tier';
  end if;
  if not exists (select 1 from private.sd_calendars c where c.code = p_calendar) then
    raise exception using errcode = '22023', message = 'invalid_calendar';
  end if;
  insert into private.sd_account_support (account_id, tier, calendar_code, set_by)
  values (p_account_id, p_tier, p_calendar, v_uid)
  on conflict (account_id) do update
    set tier = excluded.tier, calendar_code = excluded.calendar_code, set_by = excluded.set_by,
        set_at = pg_catalog.now();
  perform private.write_audit('sd_account_support_set', 'sd_account_support', p_account_id::text, null,
    pg_catalog.jsonb_build_object('tier', p_tier, 'calendar_code', p_calendar));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 12. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'sd\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'private.sd_require_agent()', 'private.sd_lock_ticket(uuid,integer)',
    'private.sd_add_event(uuid,text,text,text,jsonb,text)', 'private.sd_reason(text,boolean)',
    'private.sd_notify(uuid,uuid,text,text)', 'private.sd_notify_managers(uuid,text,text)',
    'private.sd_notify_staff(private.sd_tickets,text,text)', 'private.sd_resumed_due(private.sd_tickets)',
    'private.sd_record_first_response(private.sd_tickets)', 'private.sd_do_reopen(private.sd_tickets,text)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 13. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4/M5)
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
    where (n.nspname = 'public' and p.proname like 'sd\_%')
       or (n.nspname = 'private' and p.proname in (
             'sd_require_agent', 'sd_lock_ticket', 'sd_add_event', 'sd_reason', 'sd_notify',
             'sd_notify_managers', 'sd_notify_staff', 'sd_resumed_due', 'sd_record_first_response',
             'sd_do_reopen'))
  loop
    execute format('alter function %s owner to portal_definer', f);
  end loop;
end
$owner$;
revoke create on schema public from portal_definer;
revoke create on schema private from portal_definer;

-- -----------------------------------------------------------------------------
-- 14. Auto-verificação
-- -----------------------------------------------------------------------------
do $selfcheck$
declare
  v_list text;
begin
  -- 14.1 RPCs sd_*: SECURITY DEFINER, dono portal_definer, search_path vazio, só authenticated
  select string_agg(p.oid::regprocedure::text, ', ') into v_list
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'sd\_%'
    and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if v_list is not null then
    raise exception 'M6 auto-verificação: RPCs com dono/SECURITY DEFINER/search_path/EXECUTE inesperados: %', v_list;
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'sd\_%') <> 48 then
    raise exception 'M6 auto-verificação: número de RPCs sd_* diferente de 48';
  end if;

  -- 14.2 Auxiliares: dono portal_guard, boolean
  select string_agg(p.oid::regprocedure::text, ', ') into v_list
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname in ('sd_is_agent', 'sd_is_manager', 'sd_is_config_admin', 'sd_has_level', 'sd_in_team',
                      'sd_can_view', 'sd_can_work', 'sd_is_eligible')
    and (pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_guard' or p.prorettype <> 'boolean'::regtype
         or not p.prosecdef or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if v_list is not null then
    raise exception 'M6 auto-verificação: auxiliares inesperados: %', v_list;
  end if;

  -- 14.3 Tabelas novas: RLS activa e nenhum privilégio para PUBLIC/anon/authenticated/service_role
  select string_agg(c.oid::regclass::text, ', ') into v_list
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'sd\_%'
    and (not c.relrowsecurity
         or pg_catalog.has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or pg_catalog.has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'));
  if v_list is not null then
    raise exception 'M6 auto-verificação: tabelas privadas expostas ou sem RLS: %', v_list;
  end if;
  if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'sd\_%') <> 14 then
    raise exception 'M6 auto-verificação: número de tabelas sd_* diferente de 14';
  end if;

  -- 14.4 Nenhuma política nova para os papéis da API (superfície de tabelas inalterada)
  if (select count(*) from pg_catalog.pg_policies
      where schemaname in ('public', 'private')
        and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'M6 auto-verificação: políticas para papéis da API alteradas';
  end if;

  -- 14.5 Anexos bloqueados: nenhuma tabela/coluna de anexos nem bucket novo
  if exists (select 1 from information_schema.columns
             where table_schema = 'private' and table_name like 'sd\_%'
               and column_name in ('object_key', 'storage_object_key', 'attachment_id')) then
    raise exception 'M6 auto-verificação: anexos não podem existir antes da validação de segurança';
  end if;

  -- 14.6 CREATE temporário revogado
  if has_schema_privilege('portal_definer', 'public', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_guard', 'private', 'CREATE') then
    raise exception 'M6 auto-verificação: CREATE temporário não revogado';
  end if;
end
$selfcheck$;
