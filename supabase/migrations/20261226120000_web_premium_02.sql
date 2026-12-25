-- =============================================================================
-- KILVORA GROUP — WEBSITE — M10 / WEB-PREMIUM-02: avaliações, relacionamento, campanhas,
-- Media & Academy e FAQ administráveis (documentacao/engenharia/web-premium-02.md)
--
-- Âmbito (DP-WEB-01…16):
--   * web_reviews: avaliações 1–5 com consentimento de publicação e moderação (publicar,
--     rejeitar, responder, arquivar). Média calculada SÓ sobre avaliações publicadas. Escrita só
--     por cliente autenticado (uma por produto; limite diário; deduplicação por conteúdo).
--   * web_feedback (+ web_feedback_events): reclamações, sugestões, elogios e pedidos de
--     informação com protocolo RL-AAAA-NNNNNN, estados, prioridade, responsável, encaminhamento
--     para o KILVORA SERVICE DESK por referência SD (sem segundo sistema de tickets), histórico e
--     resolução. PRIVADO por omissão: autor e suporte (sd_*/admin, aal2). Anexos BLOQUEADOS
--     (decisão transversal da plataforma).
--   * web_campaigns: campanhas institucionais/comerciais com posição, produto, mercado, datas,
--     prioridade e activação. Indicadores de impressões/cliques NÃO implementados (exigiriam
--     escrita anónima — C9-W por decidir).
--   * web_media: biblioteca audiovisual (ficheiros próprios em /media/ ou ligações externas
--     abertas em novo separador; nenhum fornecedor de vídeo incorporado), pública ou reservada a
--     clientes com organização.
--   * web_faq_entries (+ web_faq_votes): camada administrável sobre o catálogo FAQ versionado
--     (acrescentar, rever, despublicar por chave); utilidade votada só por utilizadores
--     autenticados (um voto por pergunta).
--
-- Segregação de funções:
--   * conteúdos comerciais (avaliações, campanhas, media, FAQ): admin ou commercial_admin (aal2);
--   * relacionamento (reclamações…): agentes do suporte (sd_n1…sd_admin) ou admin (aal2);
--     atribuição e prioridade crítica só por gestão do suporte;
--   * indicadores: agregados sem dados pessoais (comercial ou gestão do suporte).
--
-- C9/F2 MANTIDO: nenhuma função com EXECUTE para PUBLIC, anon ou service_role. As 4 leituras
-- `web_public_*` (STABLE; só conteúdo publicado, sem dados pessoais — nome/empresa da avaliação só
-- com consentimento expresso) ficam para `authenticated` (pré-visualização na consola). A leitura
-- anónima (C9-R, DP-WEB-17) é concedida pela M11 (20261227120000_web_premium_02_r1.sql).
--
-- Princípios (iguais à M2–M9): tabelas só em `private`, sem privilégios nem políticas para os
-- papéis da API (as políticas desses papéis continuam 12); RPCs SECURITY DEFINER (dono
-- portal_definer, search_path ''); auditoria sem dados pessoais nem texto livre.
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261226120000_web_premium_02.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M10: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.wc_demos') is null
     or to_regprocedure('private.sd_is_agent()') is null
     or to_regprocedure('private.pt_require_commercial()') is null then
    raise exception 'M10: a M9 não está aplicada';
  end if;
  if to_regclass('private.web_reviews') is not null then
    raise exception 'M10: objectos da M10 já existem';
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
                  'pb_demo', 'pb_support',
                  'wc_demo', 'wc_simulation', 'wc_feedback',
                  'web_review', 'web_feedback', 'web_campaign', 'web_media', 'web_faq'));

-- -----------------------------------------------------------------------------
-- 1. Tabelas privadas (RLS activa, sem FORCE; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 1.1 Avaliações e testemunhos.
create table private.web_reviews (
  id                uuid primary key default gen_random_uuid(),
  product           text not null,
  author_id         uuid not null references public.profiles (id) on delete restrict,
  rating            smallint not null,
  comment           text not null,
  display_name      text not null,
  company           text,
  consent_publish   boolean not null,
  consent_at        timestamptz,
  content_hash      text not null,
  status            text not null default 'pendente',
  response          text,
  responded_at      timestamptz,
  moderated_by      uuid references public.profiles (id) on delete restrict,
  moderated_at      timestamptz,
  moderation_reason text,
  published_at      timestamptz,
  version           integer not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint web_reviews_product_valid check (product in ('grupo', 'hcm', 'core', 'pos', 'websites')),
  constraint web_reviews_rating_range check (rating between 1 and 5),
  constraint web_reviews_comment_len check (char_length(comment) between 20 and 1500),
  constraint web_reviews_name_len check (char_length(display_name) between 2 and 80),
  constraint web_reviews_company_len check (company is null or char_length(company) between 2 and 120),
  constraint web_reviews_consent_at check (consent_publish = (consent_at is not null)),
  constraint web_reviews_hash_format check (content_hash ~ '^[0-9a-f]{32}$'),
  constraint web_reviews_status_valid check (status in ('pendente', 'publicada', 'rejeitada', 'arquivada')),
  -- Só se publica com consentimento expresso do autor.
  constraint web_reviews_publish_consent check (status <> 'publicada' or consent_publish),
  constraint web_reviews_published_at check ((status = 'publicada') <= (published_at is not null)),
  constraint web_reviews_response_len check (response is null or char_length(response) between 3 and 1000),
  constraint web_reviews_reason_len
    check (moderation_reason is null or char_length(moderation_reason) between 3 and 500),
  constraint web_reviews_version_positive check (version >= 1),
  constraint web_reviews_one_per_product unique (author_id, product)
);
create index web_reviews_status_idx on private.web_reviews (status, created_at desc);
create index web_reviews_public_idx on private.web_reviews (product, published_at desc) where status = 'publicada';
create index web_reviews_hash_idx on private.web_reviews (content_hash);

-- 1.2 Reclamações, sugestões, elogios e pedidos de informação.
create sequence private.web_feedback_protocol_seq;

create table private.web_feedback (
  id               uuid primary key default gen_random_uuid(),
  protocol         text not null unique,
  kind             text not null,
  product          text not null,
  subject          text not null,
  description      text not null,
  contact_name     text not null,
  contact_email    text not null,
  contact_phone    text,
  company          text,
  account_id       uuid references public.accounts (id) on delete restrict,
  author_id        uuid not null references public.profiles (id) on delete restrict,
  consent_privacy  boolean not null,
  consent_contact  boolean not null default false,
  content_hash     text not null,
  status           text not null default 'recebido',
  priority         text not null default 'normal',
  assignee_id      uuid references public.profiles (id) on delete restrict,
  sd_reference     text,
  resolution       text,
  resolved_at      timestamptz,
  version          integer not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint web_feedback_protocol_format check (protocol ~ '^RL-[0-9]{4}-[0-9]{6}$'),
  constraint web_feedback_kind_valid check (kind in ('reclamacao', 'sugestao', 'elogio', 'informacao')),
  constraint web_feedback_product_valid
    check (product in ('grupo', 'hcm', 'core', 'pos', 'websites', 'my-kilvora', 'service-desk',
                       'parceiros', 'outro')),
  constraint web_feedback_subject_len check (char_length(subject) between 5 and 150),
  constraint web_feedback_description_len check (char_length(description) between 20 and 4000),
  constraint web_feedback_name_len check (char_length(contact_name) between 2 and 120),
  constraint web_feedback_email_format
    check (char_length(contact_email) <= 254 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint web_feedback_phone_format check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{7,20}$'),
  constraint web_feedback_company_len check (company is null or char_length(company) between 2 and 160),
  -- O tratamento dos dados exige consentimento expresso.
  constraint web_feedback_consent check (consent_privacy),
  constraint web_feedback_hash_format check (content_hash ~ '^[0-9a-f]{32}$'),
  constraint web_feedback_status_valid
    check (status in ('recebido', 'em_analise', 'encaminhado', 'resolvido', 'encerrado')),
  constraint web_feedback_priority_valid check (priority in ('baixa', 'normal', 'alta', 'critica')),
  constraint web_feedback_sd_reference_format check (sd_reference is null or sd_reference ~ '^SD-[0-9]{4}-[0-9]{6}$'),
  constraint web_feedback_resolution_len check (resolution is null or char_length(resolution) between 3 and 2000),
  constraint web_feedback_resolved_consistent
    check ((status in ('resolvido', 'encerrado')) <= (resolution is not null)),
  constraint web_feedback_version_positive check (version >= 1)
);
create index web_feedback_status_idx on private.web_feedback (status, created_at desc);
create index web_feedback_author_idx on private.web_feedback (author_id, created_at desc);

create table private.web_feedback_events (
  id           bigint generated always as identity primary key,
  feedback_id  uuid not null references private.web_feedback (id) on delete restrict,
  kind         text not null,
  from_value   text,
  to_value     text,
  note         text,
  visibility   text not null default 'interno',
  actor_id     uuid references public.profiles (id) on delete restrict,
  actor_role   text not null,
  created_at   timestamptz not null default now(),
  constraint web_feedback_events_kind_valid
    check (kind in ('submitted', 'status_changed', 'priority_changed', 'assigned', 'forwarded', 'note',
                    'message', 'resolved')),
  constraint web_feedback_events_visibility_valid check (visibility in ('interno', 'publico')),
  constraint web_feedback_events_role_valid check (actor_role in ('cliente', 'suporte', 'sistema')),
  constraint web_feedback_events_note_len check (note is null or char_length(note) between 3 and 2000),
  -- O autor nunca escreve notas internas.
  constraint web_feedback_events_client_public check (actor_role <> 'cliente' or visibility = 'publico')
);
create index web_feedback_events_idx on private.web_feedback_events (feedback_id, id);

-- 1.3 Campanhas e publicidade institucional.
create table private.web_campaigns (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  body           text,
  cta_label      text,
  link_url       text,
  media_key      text,
  position       text not null,
  product        text,
  market         text not null default 'todos',
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  priority       smallint not null default 50,
  active         boolean not null default false,
  sponsor_kind   text not null default 'propria',
  sponsor_label  text,
  created_by     uuid not null references public.profiles (id) on delete restrict,
  updated_by     uuid not null references public.profiles (id) on delete restrict,
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint web_campaigns_title_len check (char_length(title) between 3 and 120),
  constraint web_campaigns_body_len check (body is null or char_length(body) between 3 and 300),
  constraint web_campaigns_cta_len check (cta_label is null or char_length(cta_label) between 2 and 40),
  -- Ligações internas (/caminho) ou https; nunca javascript:, data: ou http.
  constraint web_campaigns_link_format
    check (link_url is null or link_url ~ '^/[a-z0-9/_#?=&-]*$' or link_url ~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"]*)?$'),
  constraint web_campaigns_cta_link check ((cta_label is null) = (link_url is null)),
  constraint web_campaigns_media_key_format check (media_key is null or media_key ~ '^[a-zA-Z][a-zA-Z0-9]{2,39}$'),
  constraint web_campaigns_position_valid
    check (position in ('home-destaque', 'home-faixa', 'produto-faixa', 'academia-faixa')),
  constraint web_campaigns_product_valid check (product is null or product in ('grupo', 'hcm', 'core', 'pos', 'websites')),
  constraint web_campaigns_market_valid check (market in ('todos', 'ao', 'br')),
  constraint web_campaigns_dates check (ends_at > starts_at and ends_at <= starts_at + interval '366 days'),
  constraint web_campaigns_priority_range check (priority between 0 and 100),
  constraint web_campaigns_sponsor_valid check (sponsor_kind in ('propria', 'parceiro')),
  constraint web_campaigns_sponsor_label
    check ((sponsor_kind = 'parceiro') = (sponsor_label is not null)
           and (sponsor_label is null or char_length(sponsor_label) between 2 and 80)),
  constraint web_campaigns_version_positive check (version >= 1)
);
create index web_campaigns_live_idx on private.web_campaigns (position, priority desc) where active;

-- 1.4 KILVORA Media & Academy.
create table private.web_media (
  id               uuid primary key default gen_random_uuid(),
  title            text not null,
  description      text,
  category         text not null,
  product          text,
  kind             text not null,
  source_kind      text not null,
  url              text not null,
  thumbnail_key    text,
  duration_seconds integer,
  captions_url     text,
  visibility       text not null default 'publico',
  status           text not null default 'rascunho',
  sort             smallint not null default 100,
  created_by       uuid not null references public.profiles (id) on delete restrict,
  updated_by       uuid not null references public.profiles (id) on delete restrict,
  version          integer not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint web_media_title_len check (char_length(title) between 3 and 140),
  constraint web_media_description_len check (description is null or char_length(description) between 3 and 600),
  constraint web_media_category_valid
    check (category in ('institucional', 'comercial', 'produto', 'demonstracao', 'formacao', 'tutorial',
                        'webinar', 'novidade')),
  constraint web_media_product_valid check (product is null or product in ('grupo', 'hcm', 'core', 'pos', 'websites')),
  constraint web_media_kind_valid check (kind in ('video', 'documento')),
  constraint web_media_source_valid check (source_kind in ('ficheiro', 'ligacao')),
  -- Ficheiros próprios em /media/; ligações externas só https (abertas em novo separador).
  constraint web_media_url_format
    check ((source_kind = 'ficheiro' and url ~ '^/media/[a-z0-9/_.-]+\.(mp4|webm|pdf)$')
        or (source_kind = 'ligacao' and url ~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"]*)?$')),
  constraint web_media_thumb_format check (thumbnail_key is null or thumbnail_key ~ '^[a-zA-Z][a-zA-Z0-9]{2,39}$'),
  constraint web_media_duration_range check (duration_seconds is null or duration_seconds between 1 and 36000),
  constraint web_media_captions_format check (captions_url is null or captions_url ~ '^/media/[a-z0-9/_.-]+\.vtt$'),
  constraint web_media_visibility_valid check (visibility in ('publico', 'clientes')),
  constraint web_media_status_valid check (status in ('rascunho', 'publicado', 'arquivado')),
  constraint web_media_sort_range check (sort between 0 and 1000),
  constraint web_media_version_positive check (version >= 1)
);
create index web_media_public_idx on private.web_media (status, visibility, sort);

-- 1.5 FAQ administrável (camada sobre o catálogo versionado).
create table private.web_faq_entries (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique,
  area          text not null,
  category      text not null,
  question_ao   text not null,
  question_br   text,
  answer_ao     text,
  answer_br     text,
  availability  text not null,
  status        text not null default 'rascunho',
  source        text not null,
  owner         text not null,
  reviewed_at   date not null default current_date,
  sort          smallint not null default 100,
  created_by    uuid not null references public.profiles (id) on delete restrict,
  updated_by    uuid not null references public.profiles (id) on delete restrict,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint web_faq_key_format check (key ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  constraint web_faq_area_valid
    check (area in ('grupo', 'hcm', 'core', 'pos', 'my-kilvora', 'service-desk', 'parceiros', 'subscricoes',
                    'seguranca', 'formacao')),
  constraint web_faq_category_valid
    check (category in ('geral', 'funcionalidades', 'beneficios', 'utilizacao', 'requisitos', 'mercados',
                        'licenciamento', 'precos', 'implementacao', 'migracao', 'integracoes', 'suporte',
                        'seguranca', 'limitacoes')),
  constraint web_faq_question_len
    check (char_length(question_ao) between 8 and 200 and (question_br is null or char_length(question_br) between 8 and 200)),
  constraint web_faq_answer_len
    check ((answer_ao is null or char_length(answer_ao) between 10 and 2000)
           and (answer_br is null or char_length(answer_br) between 10 and 2000)),
  constraint web_faq_availability_valid
    check (availability in ('disponivel', 'homologacao', 'planeado', 'nao-aplicavel')),
  constraint web_faq_status_valid check (status in ('rascunho', 'publicada', 'arquivada')),
  -- Só se publica com resposta e fonte identificada.
  constraint web_faq_publish_answer check (status <> 'publicada' or answer_ao is not null),
  constraint web_faq_source_len check (char_length(source) between 3 and 200),
  constraint web_faq_owner_len check (char_length(owner) between 3 and 80),
  constraint web_faq_sort_range check (sort between 0 and 1000),
  constraint web_faq_version_positive check (version >= 1)
);

create table private.web_faq_votes (
  faq_key     text not null,
  profile_id  uuid not null references public.profiles (id) on delete restrict,
  useful      boolean not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (faq_key, profile_id),
  constraint web_faq_votes_key_format check (faq_key ~ '^[a-z0-9][a-z0-9-]{2,79}$')
);

do $rls$
declare
  t text;
begin
  foreach t in array array['web_reviews', 'web_feedback', 'web_feedback_events', 'web_campaigns',
                           'web_media', 'web_faq_entries', 'web_faq_votes'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$rls$;
revoke all on sequence private.web_feedback_protocol_seq from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Auxiliares de autorização (SECURITY DEFINER, dono portal_guard, sem EXECUTE para a API)
-- -----------------------------------------------------------------------------
grant create on schema private to portal_guard;
set role portal_guard;


-- Cliente activo com pelo menos uma filiação não revogada (conteúdos reservados a clientes).
create function private.web_is_customer()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select exists (
    select 1
    from public.profiles p
    join public.account_members m on m.user_id = p.id and m.revoked_at is null
    where p.id = private.jwt_sub() and p.kind = 'cliente' and p.status = 'activo');
$fn$;

-- Gestão de indicadores agregados: comercial ou gestão do suporte.
create function private.web_can_view_metrics()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select private.pt_is_commercial() or private.sd_is_manager();
$fn$;

revoke all on function private.web_is_customer() from public, anon, authenticated, service_role;
revoke all on function private.web_can_view_metrics() from public, anon, authenticated, service_role;
grant execute on function private.web_is_customer() to portal_definer;
grant execute on function private.web_can_view_metrics() to portal_definer;

reset role;
revoke create on schema private from portal_guard;

-- -----------------------------------------------------------------------------
-- 3. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------
grant usage on sequence private.web_feedback_protocol_seq to portal_definer;

grant select on private.web_reviews to portal_definer;
grant insert (product, author_id, rating, comment, display_name, company, consent_publish, consent_at, content_hash)
  on private.web_reviews to portal_definer;
grant update (status, response, responded_at, moderated_by, moderated_at, moderation_reason, published_at,
              version, updated_at)
  on private.web_reviews to portal_definer;
create policy portal_definer_select on private.web_reviews
  as permissive for select to portal_definer
  using (status = 'publicada' or author_id = private.jwt_sub() or private.pt_is_commercial());
create policy portal_definer_insert on private.web_reviews
  as permissive for insert to portal_definer
  with check (author_id = private.jwt_sub());
create policy portal_definer_update on private.web_reviews
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.web_feedback to portal_definer;
grant insert (protocol, kind, product, subject, description, contact_name, contact_email, contact_phone, company,
              account_id, author_id, consent_privacy, consent_contact, content_hash)
  on private.web_feedback to portal_definer;
grant update (status, priority, assignee_id, sd_reference, resolution, resolved_at, version, updated_at)
  on private.web_feedback to portal_definer;
create policy portal_definer_select on private.web_feedback
  as permissive for select to portal_definer
  using (author_id = private.jwt_sub() or private.sd_is_agent() or private.web_can_view_metrics());
create policy portal_definer_insert on private.web_feedback
  as permissive for insert to portal_definer
  with check (author_id = private.jwt_sub());
create policy portal_definer_update on private.web_feedback
  as permissive for update to portal_definer
  using (private.sd_is_agent()) with check (private.sd_is_agent());

grant select on private.web_feedback_events to portal_definer;
grant insert (feedback_id, kind, from_value, to_value, note, visibility, actor_id, actor_role)
  on private.web_feedback_events to portal_definer;
create policy portal_definer_select on private.web_feedback_events
  as permissive for select to portal_definer
  using (private.sd_is_agent()
         or (visibility = 'publico'
             and exists (select 1 from private.web_feedback f
                         where f.id = feedback_id and f.author_id = private.jwt_sub())));
create policy portal_definer_insert on private.web_feedback_events
  as permissive for insert to portal_definer
  with check (actor_id is not distinct from private.jwt_sub());

grant select on private.web_campaigns to portal_definer;
grant insert (title, body, cta_label, link_url, media_key, position, product, market, starts_at, ends_at, priority,
              active, sponsor_kind, sponsor_label, created_by, updated_by)
  on private.web_campaigns to portal_definer;
grant update (title, body, cta_label, link_url, media_key, position, product, market, starts_at, ends_at, priority,
              active, sponsor_kind, sponsor_label, updated_by, version, updated_at)
  on private.web_campaigns to portal_definer;
create policy portal_definer_select on private.web_campaigns
  as permissive for select to portal_definer
  using ((active and now() >= starts_at and now() < ends_at) or private.pt_is_commercial());
create policy portal_definer_insert on private.web_campaigns
  as permissive for insert to portal_definer with check (private.pt_is_commercial());
create policy portal_definer_update on private.web_campaigns
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.web_media to portal_definer;
grant insert (title, description, category, product, kind, source_kind, url, thumbnail_key, duration_seconds,
              captions_url, visibility, status, sort, created_by, updated_by)
  on private.web_media to portal_definer;
grant update (title, description, category, product, kind, source_kind, url, thumbnail_key, duration_seconds,
              captions_url, visibility, status, sort, updated_by, version, updated_at)
  on private.web_media to portal_definer;
create policy portal_definer_select on private.web_media
  as permissive for select to portal_definer
  using ((status = 'publicado' and (visibility = 'publico' or private.web_is_customer()))
         or private.pt_is_commercial());
create policy portal_definer_insert on private.web_media
  as permissive for insert to portal_definer with check (private.pt_is_commercial());
create policy portal_definer_update on private.web_media
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select on private.web_faq_entries to portal_definer;
grant insert (key, area, category, question_ao, question_br, answer_ao, answer_br, availability, status, source,
              owner, reviewed_at, sort, created_by, updated_by)
  on private.web_faq_entries to portal_definer;
grant update (area, category, question_ao, question_br, answer_ao, answer_br, availability, status, source, owner,
              reviewed_at, sort, updated_by, version, updated_at)
  on private.web_faq_entries to portal_definer;
create policy portal_definer_select on private.web_faq_entries
  as permissive for select to portal_definer
  using (status in ('publicada', 'arquivada') or private.pt_is_commercial());
create policy portal_definer_insert on private.web_faq_entries
  as permissive for insert to portal_definer with check (private.pt_is_commercial());
create policy portal_definer_update on private.web_faq_entries
  as permissive for update to portal_definer
  using (private.pt_is_commercial()) with check (private.pt_is_commercial());

grant select, insert (faq_key, profile_id, useful), update (useful, updated_at)
  on private.web_faq_votes to portal_definer;
create policy portal_definer_select on private.web_faq_votes
  as permissive for select to portal_definer
  using (profile_id = private.jwt_sub() or private.web_can_view_metrics());
create policy portal_definer_insert on private.web_faq_votes
  as permissive for insert to portal_definer with check (profile_id = private.jwt_sub());
create policy portal_definer_update on private.web_faq_votes
  as permissive for update to portal_definer
  using (profile_id = private.jwt_sub()) with check (profile_id = private.jwt_sub());

-- -----------------------------------------------------------------------------
-- 4. Funções internas (SECURITY INVOKER)
-- -----------------------------------------------------------------------------

-- Texto obrigatório/opcional com limites; devolve o valor aparado (ou null).
create function private.web_text(p_value text, p_min integer, p_max integer, p_required boolean, p_code text)
  returns text
  language plpgsql
  immutable
  security invoker
  set search_path = ''
as $fn$
declare
  v text := nullif(pg_catalog.btrim(coalesce(p_value, '')), '');
begin
  if v is null then
    if p_required then
      raise exception using errcode = '22023', message = p_code;
    end if;
    return null;
  end if;
  if pg_catalog.char_length(v) not between p_min and p_max then
    raise exception using errcode = '22023', message = p_code;
  end if;
  return v;
end
$fn$;

-- Impressão digital do conteúdo (deduplicação), sem guardar texto adicional.
create function private.web_hash(p_value text)
  returns text
  language sql
  immutable
  security invoker
  set search_path = ''
as $fn$
  select pg_catalog.md5(pg_catalog.lower(pg_catalog.regexp_replace(coalesce(p_value, ''), '\s+', ' ', 'g')));
$fn$;

create function private.web_feedback_event(
  p_feedback_id uuid, p_kind text, p_from text, p_to text, p_note text, p_visibility text, p_role text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  insert into private.web_feedback_events (feedback_id, kind, from_value, to_value, note, visibility, actor_id, actor_role)
  values (p_feedback_id, p_kind, p_from, p_to, p_note, p_visibility, private.jwt_sub(), p_role);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 5. RPCs — leitura de conteúdo publicado (authenticated; anon só após a decisão C9-R)
-- -----------------------------------------------------------------------------

-- Avaliações publicadas de um produto e média calculada só sobre as publicadas.
create function public.web_public_reviews(p_product text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
begin
  if p_product is null or p_product not in ('grupo', 'hcm', 'core', 'pos', 'websites', 'todos') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  return pg_catalog.jsonb_build_object(
    'count', (select count(*) from private.web_reviews r
              where r.status = 'publicada' and (p_product = 'todos' or r.product = p_product)),
    'average', (select round(avg(r.rating), 1) from private.web_reviews r
                where r.status = 'publicada' and (p_product = 'todos' or r.product = p_product)),
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', x.id, 'product', x.product, 'rating', x.rating, 'comment', x.comment,
               'display_name', x.display_name, 'company', x.company, 'response', x.response,
               'published_at', x.published_at) order by x.published_at desc)
      from (select * from private.web_reviews r
            where r.status = 'publicada' and (p_product = 'todos' or r.product = p_product)
            order by r.published_at desc limit 12) x), '[]'::jsonb));
end
$fn$;

-- Campanhas activas e dentro do período, por posição (prioridade decrescente, máx. 3).
create function public.web_public_campaigns(p_position text, p_product text, p_market text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
begin
  if p_position is null or p_position not in ('home-destaque', 'home-faixa', 'produto-faixa', 'academia-faixa') then
    raise exception using errcode = '22023', message = 'invalid_position';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', c.id, 'title', c.title, 'body', c.body, 'cta_label', c.cta_label, 'link_url', c.link_url,
             'media_key', c.media_key, 'sponsor_kind', c.sponsor_kind, 'sponsor_label', c.sponsor_label)
             order by c.priority desc, c.starts_at desc)
    from (select * from private.web_campaigns x
          where x.active and pg_catalog.now() >= x.starts_at and pg_catalog.now() < x.ends_at
            and x.position = p_position
            and (x.product is null or x.product = p_product)
            and (x.market = 'todos' or x.market = coalesce(p_market, 'todos'))
          order by x.priority desc, x.starts_at desc limit 3) c), '[]'::jsonb);
end
$fn$;

-- Biblioteca pública (publicados, visibilidade pública).
create function public.web_public_media(p_product text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', m.id, 'title', m.title, 'description', m.description, 'category', m.category,
             'product', m.product, 'kind', m.kind, 'source_kind', m.source_kind, 'url', m.url,
             'thumbnail_key', m.thumbnail_key, 'duration_seconds', m.duration_seconds,
             'captions_url', m.captions_url, 'visibility', m.visibility) order by m.sort, m.created_at desc)
    from (select * from private.web_media x
          where x.status = 'publicado' and x.visibility = 'publico'
            and (p_product is null or x.product = p_product)
          order by x.sort, x.created_at desc limit 200) m), '[]'::jsonb);
end
$fn$;

-- Camada administrável da FAQ: perguntas publicadas e chaves despublicadas (arquivadas).
create function public.web_public_faq()
  returns jsonb
  language sql
  stable
  security definer
  set search_path = ''
as $fn$
  select pg_catalog.jsonb_build_object(
    'entries', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'key', f.key, 'area', f.area, 'category', f.category, 'question_ao', f.question_ao,
               'question_br', f.question_br, 'answer_ao', f.answer_ao, 'answer_br', f.answer_br,
               'availability', f.availability, 'source', f.source, 'owner', f.owner,
               'reviewed_at', f.reviewed_at, 'sort', f.sort) order by f.sort, f.key)
      from private.web_faq_entries f where f.status = 'publicada'), '[]'::jsonb),
    'hidden', coalesce((
      select pg_catalog.jsonb_agg(f.key order by f.key)
      from private.web_faq_entries f where f.status = 'arquivada'), '[]'::jsonb));
$fn$;

-- -----------------------------------------------------------------------------
-- 6. RPCs — cliente autenticado (MY KILVORA)
-- -----------------------------------------------------------------------------

create function public.web_submit_review(
  p_product text, p_rating integer, p_comment text, p_display_name text, p_company text, p_consent boolean)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_comment text := private.web_text(p_comment, 20, 1500, true, 'invalid_comment');
  v_name    text := private.web_text(p_display_name, 2, 80, true, 'invalid_display_name');
  v_company text := private.web_text(p_company, 2, 120, false, 'invalid_company');
  v_id      uuid;
begin
  if p_product is null or p_product not in ('grupo', 'hcm', 'core', 'pos', 'websites') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception using errcode = '22023', message = 'invalid_rating';
  end if;
  -- Anti-abuso: máx. 3 avaliações por autor em 24 h; uma por produto (restrição única).
  if (select count(*) from private.web_reviews r
      where r.author_id = v_uid and r.created_at > pg_catalog.now() - interval '24 hours') >= 3 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  if exists (select 1 from private.web_reviews r where r.author_id = v_uid and r.product = p_product) then
    raise exception using errcode = 'PT409', message = 'already_reviewed';
  end if;
  insert into private.web_reviews (product, author_id, rating, comment, display_name, company, consent_publish,
                                   consent_at, content_hash)
  values (p_product, v_uid, p_rating, v_comment, v_name, v_company, coalesce(p_consent, false),
          case when coalesce(p_consent, false) then pg_catalog.now() end, private.web_hash(v_comment))
  returning id into v_id;
  perform private.write_audit('web_review_submitted', 'web_review', v_id::text, null,
                              pg_catalog.jsonb_build_object('product', p_product, 'rating', p_rating,
                                                            'consent', coalesce(p_consent, false)));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'pendente');
end
$fn$;

create function public.web_my_reviews()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', r.id, 'product', r.product, 'rating', r.rating, 'comment', r.comment,
             'display_name', r.display_name, 'company', r.company, 'consent', r.consent_publish,
             'status', r.status, 'response', r.response, 'created_at', r.created_at,
             'published_at', r.published_at) order by r.created_at desc)
    from private.web_reviews r where r.author_id = v_uid), '[]'::jsonb);
end
$fn$;

create function public.web_submit_feedback(
  p_kind text, p_product text, p_subject text, p_description text, p_contact_name text, p_company text,
  p_phone text, p_account_id uuid, p_consent_privacy boolean, p_consent_contact boolean)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid      uuid := private.require_client();
  v_email    text := private.jwt_email();
  v_subject  text := private.web_text(p_subject, 5, 150, true, 'invalid_subject');
  v_desc     text := private.web_text(p_description, 20, 4000, true, 'invalid_description');
  v_name     text := private.web_text(p_contact_name, 2, 120, true, 'invalid_contact_name');
  v_company  text := private.web_text(p_company, 2, 160, false, 'invalid_company');
  v_phone    text := private.web_text(p_phone, 7, 20, false, 'invalid_phone');
  v_hash     text;
  v_protocol text;
  v_id       uuid;
begin
  if p_kind is null or p_kind not in ('reclamacao', 'sugestao', 'elogio', 'informacao') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if p_product is null or p_product not in ('grupo', 'hcm', 'core', 'pos', 'websites', 'my-kilvora',
                                            'service-desk', 'parceiros', 'outro') then
    raise exception using errcode = '22023', message = 'invalid_product';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ]{7,20}$' then
    raise exception using errcode = '22023', message = 'invalid_phone';
  end if;
  if not coalesce(p_consent_privacy, false) then
    raise exception using errcode = '22023', message = 'consent_required';
  end if;
  if v_email is null then
    raise exception using errcode = '42501', message = 'email_not_verified';
  end if;
  -- A organização indicada tem de ser da própria sessão.
  if p_account_id is not null and not private.is_account_member(p_account_id) then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  -- Anti-abuso: máx. 5 registos em 24 h por autor; sem duplicados no mesmo período.
  if (select count(*) from private.web_feedback f
      where f.author_id = v_uid and f.created_at > pg_catalog.now() - interval '24 hours') >= 5 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  v_hash := private.web_hash(v_subject || ' ' || v_desc);
  if exists (select 1 from private.web_feedback f
             where f.author_id = v_uid and f.content_hash = v_hash
               and f.created_at > pg_catalog.now() - interval '24 hours') then
    raise exception using errcode = 'PT409', message = 'duplicate';
  end if;

  v_protocol := 'RL-' || pg_catalog.to_char(pg_catalog.now(), 'YYYY') || '-'
             || pg_catalog.lpad(pg_catalog.nextval('private.web_feedback_protocol_seq')::text, 6, '0');
  insert into private.web_feedback (protocol, kind, product, subject, description, contact_name, contact_email,
                                    contact_phone, company, account_id, author_id, consent_privacy,
                                    consent_contact, content_hash)
  values (v_protocol, p_kind, p_product, v_subject, v_desc, v_name, v_email, v_phone, v_company, p_account_id,
          v_uid, true, coalesce(p_consent_contact, false), v_hash)
  returning id into v_id;
  perform private.web_feedback_event(v_id, 'submitted', null, 'recebido', null, 'publico', 'cliente');
  perform private.write_audit('web_feedback_submitted', 'web_feedback', v_id::text, null,
                              pg_catalog.jsonb_build_object('kind', p_kind, 'product', p_product));
  return pg_catalog.jsonb_build_object('id', v_id, 'protocol', v_protocol, 'status', 'recebido');
end
$fn$;

create function public.web_my_feedback()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
begin
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', f.id, 'protocol', f.protocol, 'kind', f.kind, 'product', f.product, 'subject', f.subject,
             'status', f.status, 'created_at', f.created_at, 'updated_at', f.updated_at)
             order by f.created_at desc)
    from private.web_feedback f where f.author_id = v_uid), '[]'::jsonb);
end
$fn$;

create function public.web_my_feedback_detail(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  f     private.web_feedback;
begin
  select * into f from private.web_feedback x where x.id = p_id and x.author_id = v_uid;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return pg_catalog.jsonb_build_object(
    'id', f.id, 'protocol', f.protocol, 'kind', f.kind, 'product', f.product, 'subject', f.subject,
    'description', f.description, 'status', f.status, 'resolution', f.resolution,
    'created_at', f.created_at, 'updated_at', f.updated_at, 'resolved_at', f.resolved_at,
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'kind', e.kind, 'to_value', case when e.kind in ('status_changed', 'submitted', 'resolved')
                                                then e.to_value end,
               'note', e.note, 'actor_role', e.actor_role, 'created_at', e.created_at) order by e.id)
      from private.web_feedback_events e where e.feedback_id = f.id and e.visibility = 'publico'), '[]'::jsonb));
end
$fn$;

-- Mensagem de acompanhamento do autor (registos ainda não encerrados).
create function public.web_feedback_reply(p_id uuid, p_message text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
  v_msg text := private.web_text(p_message, 3, 2000, true, 'invalid_message');
  f     private.web_feedback;
begin
  -- Sem FOR UPDATE: a resposta só acrescenta um evento (a política UPDATE é exclusiva do suporte).
  select * into f from private.web_feedback x where x.id = p_id and x.author_id = v_uid;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if f.status = 'encerrado' then
    raise exception using errcode = 'PT422', message = 'closed';
  end if;
  if (select count(*) from private.web_feedback_events e
      where e.feedback_id = f.id and e.actor_role = 'cliente'
        and e.created_at > pg_catalog.now() - interval '1 hour') >= 5 then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  perform private.web_feedback_event(f.id, 'message', null, null, v_msg, 'publico', 'cliente');
  return pg_catalog.jsonb_build_object('id', f.id);
end
$fn$;

-- Biblioteca para clientes com organização: públicos + reservados.
create function public.web_client_media(p_product text)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_client();
begin
  if not private.web_is_customer() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', m.id, 'title', m.title, 'description', m.description, 'category', m.category,
             'product', m.product, 'kind', m.kind, 'source_kind', m.source_kind, 'url', m.url,
             'thumbnail_key', m.thumbnail_key, 'duration_seconds', m.duration_seconds,
             'captions_url', m.captions_url, 'visibility', m.visibility) order by m.sort, m.created_at desc)
    from (select * from private.web_media x
          where x.status = 'publicado' and (p_product is null or x.product = p_product)
          order by x.sort, x.created_at desc limit 200) m), '[]'::jsonb);
end
$fn$;

-- Utilidade de uma resposta (utilizador autenticado; um voto por pergunta, alterável).
create function public.web_faq_vote(p_key text, p_useful boolean)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.require_user();
begin
  if p_key is null or p_key !~ '^[a-z0-9][a-z0-9-]{2,79}$' or p_useful is null then
    raise exception using errcode = '22023', message = 'invalid_vote';
  end if;
  insert into private.web_faq_votes (faq_key, profile_id, useful) values (p_key, v_uid, p_useful)
  on conflict (faq_key, profile_id) do update set useful = excluded.useful, updated_at = pg_catalog.now();
  return pg_catalog.jsonb_build_object('key', p_key, 'useful', p_useful);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 7. RPCs — conteúdos comerciais (admin ou commercial_admin, aal2)
-- -----------------------------------------------------------------------------

create function public.web_admin_reviews(p_status text default null)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null and p_status not in ('pendente', 'publicada', 'rejeitada', 'arquivada') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', r.id, 'product', r.product, 'rating', r.rating, 'comment', r.comment,
             'display_name', r.display_name, 'company', r.company, 'consent', r.consent_publish,
             'status', r.status, 'response', r.response, 'moderation_reason', r.moderation_reason,
             'duplicates', (select count(*) - 1 from private.web_reviews d where d.content_hash = r.content_hash),
             'version', r.version, 'created_at', r.created_at, 'published_at', r.published_at)
             order by r.created_at desc)
    from (select * from private.web_reviews x where p_status is null or x.status = p_status
          order by x.created_at desc limit 300) r), '[]'::jsonb);
end
$fn$;

-- Moderação: publicar (exige consentimento), rejeitar (motivo), arquivar, responder.
create function public.web_admin_moderate_review(
  p_id uuid, p_action text, p_text text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.pt_require_commercial();
  r      private.web_reviews;
  v_to   text;
  v_text text;
begin
  select * into r from private.web_reviews x where x.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and p_expected_version <> r.version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if p_action = 'responder' then
    if r.status = 'arquivada' then
      raise exception using errcode = 'PT422', message = 'invalid_transition';
    end if;
    v_text := private.web_text(p_text, 3, 1000, true, 'invalid_response');
    update private.web_reviews
       set response = v_text, responded_at = pg_catalog.now(), version = version + 1, updated_at = pg_catalog.now()
     where id = r.id;
    perform private.write_audit('web_review_responded', 'web_review', r.id::text, null, null);
    return pg_catalog.jsonb_build_object('status', r.status, 'version', r.version + 1);
  end if;

  v_to := case p_action when 'publicar' then 'publicada' when 'rejeitar' then 'rejeitada'
                        when 'arquivar' then 'arquivada' end;
  if v_to is null
     or not ((r.status = 'pendente' and v_to in ('publicada', 'rejeitada'))
          or (r.status in ('publicada', 'rejeitada') and v_to = 'arquivada')
          or (r.status = 'rejeitada' and v_to = 'publicada')) then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if v_to = 'publicada' and not r.consent_publish then
    raise exception using errcode = 'PT422', message = 'consent_missing';
  end if;
  v_text := private.web_text(p_text, 3, 500, v_to = 'rejeitada', 'reason_required');
  update private.web_reviews
     set status = v_to, moderated_by = v_uid, moderated_at = pg_catalog.now(),
         moderation_reason = coalesce(v_text, moderation_reason),
         published_at = case when v_to = 'publicada' then pg_catalog.now() else published_at end,
         version = version + 1, updated_at = pg_catalog.now()
   where id = r.id;
  perform private.write_audit('web_review_' || v_to, 'web_review', r.id::text,
                              pg_catalog.jsonb_build_object('status', r.status),
                              pg_catalog.jsonb_build_object('status', v_to));
  return pg_catalog.jsonb_build_object('status', v_to, 'version', r.version + 1);
end
$fn$;

create function public.web_admin_campaigns()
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
    select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) - 'created_by' - 'updated_by'
                                || pg_catalog.jsonb_build_object(
                                     'live', c.active and pg_catalog.now() >= c.starts_at and pg_catalog.now() < c.ends_at)
                                order by c.position, c.priority desc, c.starts_at desc)
    from private.web_campaigns c), '[]'::jsonb);
end
$fn$;

-- Criação (p_id null) ou edição com versão optimista; a base valida todos os campos.
create function public.web_admin_save_campaign(p_id uuid, p_data jsonb, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     jsonb := p_data;
  c     private.web_campaigns;
  v_id  uuid;
begin
  if d is null or pg_catalog.jsonb_typeof(d) <> 'object' or pg_catalog.octet_length(d::text) > 4096 then
    raise exception using errcode = '22023', message = 'invalid_campaign';
  end if;
  begin
    if p_id is null then
      insert into private.web_campaigns (title, body, cta_label, link_url, media_key, position, product, market,
                                         starts_at, ends_at, priority, active, sponsor_kind, sponsor_label,
                                         created_by, updated_by)
      values (private.web_text(d ->> 'title', 3, 120, true, 'invalid_campaign'),
              private.web_text(d ->> 'body', 3, 300, false, 'invalid_campaign'),
              private.web_text(d ->> 'cta_label', 2, 40, false, 'invalid_campaign'),
              nullif(pg_catalog.btrim(coalesce(d ->> 'link_url', '')), ''),
              nullif(d ->> 'media_key', ''), d ->> 'position', nullif(d ->> 'product', ''),
              coalesce(d ->> 'market', 'todos'), (d ->> 'starts_at')::timestamptz, (d ->> 'ends_at')::timestamptz,
              coalesce((d ->> 'priority')::smallint, 50), coalesce((d ->> 'active')::boolean, false),
              coalesce(d ->> 'sponsor_kind', 'propria'),
              private.web_text(d ->> 'sponsor_label', 2, 80, false, 'invalid_campaign'), v_uid, v_uid)
      returning id into v_id;
      perform private.write_audit('web_campaign_created', 'web_campaign', v_id::text, null,
                                  pg_catalog.jsonb_build_object('position', d ->> 'position',
                                                                'active', coalesce((d ->> 'active')::boolean, false)));
      return pg_catalog.jsonb_build_object('id', v_id, 'version', 1);
    end if;

    select * into c from private.web_campaigns x where x.id = p_id for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    if p_expected_version is not null and p_expected_version <> c.version then
      raise exception using errcode = 'PT409', message = 'version_conflict';
    end if;
    update private.web_campaigns
       set title = private.web_text(d ->> 'title', 3, 120, true, 'invalid_campaign'),
           body = private.web_text(d ->> 'body', 3, 300, false, 'invalid_campaign'),
           cta_label = private.web_text(d ->> 'cta_label', 2, 40, false, 'invalid_campaign'),
           link_url = nullif(pg_catalog.btrim(coalesce(d ->> 'link_url', '')), ''),
           media_key = nullif(d ->> 'media_key', ''), position = d ->> 'position',
           product = nullif(d ->> 'product', ''), market = coalesce(d ->> 'market', 'todos'),
           starts_at = (d ->> 'starts_at')::timestamptz, ends_at = (d ->> 'ends_at')::timestamptz,
           priority = coalesce((d ->> 'priority')::smallint, 50), active = coalesce((d ->> 'active')::boolean, false),
           sponsor_kind = coalesce(d ->> 'sponsor_kind', 'propria'),
           sponsor_label = private.web_text(d ->> 'sponsor_label', 2, 80, false, 'invalid_campaign'),
           updated_by = v_uid, version = version + 1, updated_at = pg_catalog.now()
     where id = c.id;
  exception when check_violation or not_null_violation or invalid_text_representation
                 or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_campaign';
  end;
  perform private.write_audit('web_campaign_updated', 'web_campaign', c.id::text,
                              pg_catalog.jsonb_build_object('active', c.active),
                              pg_catalog.jsonb_build_object('active', coalesce((d ->> 'active')::boolean, false)));
  return pg_catalog.jsonb_build_object('id', c.id, 'version', c.version + 1);
end
$fn$;

create function public.web_admin_media()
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
    select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) - 'created_by' - 'updated_by' order by m.sort, m.created_at desc)
    from private.web_media m), '[]'::jsonb);
end
$fn$;

create function public.web_admin_save_media(p_id uuid, p_data jsonb, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     jsonb := p_data;
  m     private.web_media;
  v_id  uuid;
begin
  if d is null or pg_catalog.jsonb_typeof(d) <> 'object' or pg_catalog.octet_length(d::text) > 4096 then
    raise exception using errcode = '22023', message = 'invalid_media';
  end if;
  begin
    if p_id is null then
      insert into private.web_media (title, description, category, product, kind, source_kind, url, thumbnail_key,
                                     duration_seconds, captions_url, visibility, status, sort, created_by, updated_by)
      values (private.web_text(d ->> 'title', 3, 140, true, 'invalid_media'),
              private.web_text(d ->> 'description', 3, 600, false, 'invalid_media'),
              d ->> 'category', nullif(d ->> 'product', ''), d ->> 'kind', d ->> 'source_kind',
              pg_catalog.btrim(d ->> 'url'), nullif(d ->> 'thumbnail_key', ''),
              (nullif(d ->> 'duration_seconds', ''))::integer, nullif(d ->> 'captions_url', ''),
              coalesce(d ->> 'visibility', 'publico'), coalesce(d ->> 'status', 'rascunho'),
              coalesce((d ->> 'sort')::smallint, 100), v_uid, v_uid)
      returning id into v_id;
      perform private.write_audit('web_media_created', 'web_media', v_id::text, null,
                                  pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
      return pg_catalog.jsonb_build_object('id', v_id, 'version', 1);
    end if;

    select * into m from private.web_media x where x.id = p_id for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    if p_expected_version is not null and p_expected_version <> m.version then
      raise exception using errcode = 'PT409', message = 'version_conflict';
    end if;
    update private.web_media
       set title = private.web_text(d ->> 'title', 3, 140, true, 'invalid_media'),
           description = private.web_text(d ->> 'description', 3, 600, false, 'invalid_media'),
           category = d ->> 'category', product = nullif(d ->> 'product', ''), kind = d ->> 'kind',
           source_kind = d ->> 'source_kind', url = pg_catalog.btrim(d ->> 'url'),
           thumbnail_key = nullif(d ->> 'thumbnail_key', ''),
           duration_seconds = (nullif(d ->> 'duration_seconds', ''))::integer,
           captions_url = nullif(d ->> 'captions_url', ''), visibility = coalesce(d ->> 'visibility', 'publico'),
           status = coalesce(d ->> 'status', 'rascunho'), sort = coalesce((d ->> 'sort')::smallint, 100),
           updated_by = v_uid, version = version + 1, updated_at = pg_catalog.now()
     where id = m.id;
  exception when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_media';
  end;
  perform private.write_audit('web_media_updated', 'web_media', m.id::text,
                              pg_catalog.jsonb_build_object('status', m.status),
                              pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
  return pg_catalog.jsonb_build_object('id', m.id, 'version', m.version + 1);
end
$fn$;

create function public.web_admin_faq()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return pg_catalog.jsonb_build_object(
    'entries', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(f) - 'created_by' - 'updated_by' order by f.area, f.sort, f.key)
      from private.web_faq_entries f), '[]'::jsonb),
    'votes', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'key', v.faq_key, 'useful', v.useful_count, 'not_useful', v.not_useful_count) order by v.faq_key)
      from (select faq_key, count(*) filter (where useful) as useful_count,
                   count(*) filter (where not useful) as not_useful_count
            from private.web_faq_votes group by faq_key) v), '[]'::jsonb));
end
$fn$;

-- Criação/edição por chave (pode sobrepor uma pergunta do catálogo versionado com a mesma chave).
create function public.web_admin_save_faq(p_id uuid, p_data jsonb, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     jsonb := p_data;
  f     private.web_faq_entries;
  v_id  uuid;
begin
  if d is null or pg_catalog.jsonb_typeof(d) <> 'object' or pg_catalog.octet_length(d::text) > 12288 then
    raise exception using errcode = '22023', message = 'invalid_faq';
  end if;
  begin
    if p_id is null then
      if exists (select 1 from private.web_faq_entries x where x.key = d ->> 'key') then
        raise exception using errcode = 'PT409', message = 'duplicate_key';
      end if;
      insert into private.web_faq_entries (key, area, category, question_ao, question_br, answer_ao, answer_br,
                                           availability, status, source, owner, reviewed_at, sort, created_by,
                                           updated_by)
      values (d ->> 'key', d ->> 'area', d ->> 'category',
              private.web_text(d ->> 'question_ao', 8, 200, true, 'invalid_faq'),
              private.web_text(d ->> 'question_br', 8, 200, false, 'invalid_faq'),
              private.web_text(d ->> 'answer_ao', 10, 2000, false, 'invalid_faq'),
              private.web_text(d ->> 'answer_br', 10, 2000, false, 'invalid_faq'),
              d ->> 'availability', coalesce(d ->> 'status', 'rascunho'),
              private.web_text(d ->> 'source', 3, 200, true, 'invalid_faq'),
              private.web_text(d ->> 'owner', 3, 80, true, 'invalid_faq'),
              current_date, coalesce((d ->> 'sort')::smallint, 100), v_uid, v_uid)
      returning id into v_id;
      perform private.write_audit('web_faq_created', 'web_faq', v_id::text, null,
                                  pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
      return pg_catalog.jsonb_build_object('id', v_id, 'version', 1);
    end if;

    select * into f from private.web_faq_entries x where x.id = p_id for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    if p_expected_version is not null and p_expected_version <> f.version then
      raise exception using errcode = 'PT409', message = 'version_conflict';
    end if;
    update private.web_faq_entries
       set area = d ->> 'area', category = d ->> 'category',
           question_ao = private.web_text(d ->> 'question_ao', 8, 200, true, 'invalid_faq'),
           question_br = private.web_text(d ->> 'question_br', 8, 200, false, 'invalid_faq'),
           answer_ao = private.web_text(d ->> 'answer_ao', 10, 2000, false, 'invalid_faq'),
           answer_br = private.web_text(d ->> 'answer_br', 10, 2000, false, 'invalid_faq'),
           availability = d ->> 'availability', status = coalesce(d ->> 'status', 'rascunho'),
           source = private.web_text(d ->> 'source', 3, 200, true, 'invalid_faq'),
           owner = private.web_text(d ->> 'owner', 3, 80, true, 'invalid_faq'),
           reviewed_at = current_date, sort = coalesce((d ->> 'sort')::smallint, 100),
           updated_by = v_uid, version = version + 1, updated_at = pg_catalog.now()
     where id = f.id;
  exception when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range or unique_violation then
    raise exception using errcode = '22023', message = 'invalid_faq';
  end;
  perform private.write_audit('web_faq_updated', 'web_faq', f.id::text,
                              pg_catalog.jsonb_build_object('status', f.status),
                              pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
  return pg_catalog.jsonb_build_object('id', f.id, 'version', f.version + 1);
end
$fn$;

-- Indicadores agregados de utilização e satisfação (sem dados pessoais nem texto livre).
create function public.web_admin_metrics()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
begin
  perform private.require_user();
  if not private.web_can_view_metrics() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return pg_catalog.jsonb_build_object(
    'reviews', (select pg_catalog.jsonb_build_object(
                  'pending', count(*) filter (where status = 'pendente'),
                  'published', count(*) filter (where status = 'publicada'),
                  'rejected', count(*) filter (where status = 'rejeitada'),
                  'average', round(avg(rating) filter (where status = 'publicada'), 1))
                from private.web_reviews),
    'feedback', (select pg_catalog.jsonb_build_object(
                   'open', count(*) filter (where status in ('recebido', 'em_analise', 'encaminhado')),
                   'resolved', count(*) filter (where status in ('resolvido', 'encerrado')),
                   'complaints', count(*) filter (where kind = 'reclamacao'),
                   'suggestions', count(*) filter (where kind = 'sugestao'),
                   'praise', count(*) filter (where kind = 'elogio'),
                   'information', count(*) filter (where kind = 'informacao'))
                 from private.web_feedback),
    'campaigns', (select pg_catalog.jsonb_build_object(
                    'live', count(*) filter (where active and pg_catalog.now() >= starts_at and pg_catalog.now() < ends_at),
                    'total', count(*))
                  from private.web_campaigns),
    'media', (select pg_catalog.jsonb_build_object(
                'published', count(*) filter (where status = 'publicado'),
                'restricted', count(*) filter (where status = 'publicado' and visibility = 'clientes'),
                'total', count(*))
              from private.web_media),
    'faq', (select pg_catalog.jsonb_build_object(
              'entries', (select count(*) from private.web_faq_entries),
              'published', (select count(*) from private.web_faq_entries where status = 'publicada'),
              'useful', count(*) filter (where useful), 'not_useful', count(*) filter (where not useful))
            from private.web_faq_votes));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 8. RPCs — relacionamento (agentes do suporte ou admin, aal2)
-- -----------------------------------------------------------------------------

create function public.web_admin_feedback(p_status text default null)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
begin
  if p_status is not null and p_status not in ('recebido', 'em_analise', 'encaminhado', 'resolvido', 'encerrado') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', f.id, 'protocol', f.protocol, 'kind', f.kind, 'product', f.product, 'subject', f.subject,
             'status', f.status, 'priority', f.priority, 'assigned', f.assignee_id is not null,
             'mine', f.assignee_id = v_uid, 'sd_reference', f.sd_reference, 'created_at', f.created_at,
             'updated_at', f.updated_at)
             order by case f.priority when 'critica' then 0 when 'alta' then 1 when 'normal' then 2 else 3 end,
                      f.created_at)
    from (select * from private.web_feedback x where p_status is null or x.status = p_status
          order by x.created_at desc limit 300) f), '[]'::jsonb);
end
$fn$;

create function public.web_admin_feedback_detail(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.sd_require_agent();
  f     private.web_feedback;
begin
  select * into f from private.web_feedback x where x.id = p_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  return pg_catalog.to_jsonb(f) - 'content_hash' - 'author_id' - 'assignee_id'
    || pg_catalog.jsonb_build_object(
         'mine', f.assignee_id = v_uid, 'assigned', f.assignee_id is not null,
         'events', coalesce((
           select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                    'kind', e.kind, 'from_value', e.from_value, 'to_value', e.to_value, 'note', e.note,
                    'visibility', e.visibility, 'actor_role', e.actor_role, 'created_at', e.created_at) order by e.id)
           from private.web_feedback_events e where e.feedback_id = f.id), '[]'::jsonb));
end
$fn$;

-- Tratamento: estado, prioridade, atribuição a si próprio, encaminhamento SD, notas e resolução.
create function public.web_admin_update_feedback(
  p_id uuid, p_status text, p_priority text, p_assign_self boolean, p_sd_reference text, p_note text,
  p_note_public boolean, p_resolution text, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.sd_require_agent();
  f      private.web_feedback;
  v_to   text;
  v_prio text;
  v_note text := private.web_text(p_note, 3, 2000, false, 'invalid_note');
  v_res  text := private.web_text(p_resolution, 3, 2000, false, 'invalid_resolution');
  v_sd   text := nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_sd_reference, ''))), '');
begin
  select * into f from private.web_feedback x where x.id = p_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and p_expected_version <> f.version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if f.status = 'encerrado' then
    raise exception using errcode = 'PT422', message = 'closed';
  end if;
  v_to := coalesce(p_status, f.status);
  v_prio := coalesce(p_priority, f.priority);
  if v_to <> f.status and not (
       (f.status = 'recebido' and v_to in ('em_analise', 'encaminhado', 'resolvido', 'encerrado'))
    or (f.status = 'em_analise' and v_to in ('encaminhado', 'resolvido', 'encerrado'))
    or (f.status = 'encaminhado' and v_to in ('em_analise', 'resolvido', 'encerrado'))
    or (f.status = 'resolvido' and v_to in ('em_analise', 'encerrado'))) then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  if v_prio not in ('baixa', 'normal', 'alta', 'critica') then
    raise exception using errcode = '22023', message = 'invalid_priority';
  end if;
  -- Prioridade crítica e reatribuição a terceiros reservadas à gestão do suporte.
  if v_prio <> f.priority and v_prio = 'critica' and not private.sd_is_manager() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if coalesce(p_assign_self, false) and f.assignee_id is not null and f.assignee_id <> v_uid
     and not private.sd_is_manager() then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_sd is not null and v_sd !~ '^SD-[0-9]{4}-[0-9]{6}$' then
    raise exception using errcode = '22023', message = 'invalid_sd_reference';
  end if;
  if v_to = 'encaminhado' and v_to <> f.status and coalesce(v_sd, f.sd_reference) is null then
    raise exception using errcode = 'PT422', message = 'sd_reference_required';
  end if;
  if v_to in ('resolvido', 'encerrado') and coalesce(v_res, f.resolution) is null then
    raise exception using errcode = 'PT422', message = 'resolution_required';
  end if;

  update private.web_feedback
     set status = v_to, priority = v_prio,
         assignee_id = case when coalesce(p_assign_self, false) then v_uid else assignee_id end,
         sd_reference = coalesce(v_sd, sd_reference), resolution = coalesce(v_res, resolution),
         resolved_at = case when v_to = 'resolvido' and f.status <> 'resolvido' then pg_catalog.now()
                            when v_to = 'em_analise' then null else resolved_at end,
         version = version + 1, updated_at = pg_catalog.now()
   where id = f.id;

  if v_to <> f.status then
    perform private.web_feedback_event(f.id, case when v_to = 'resolvido' then 'resolved' else 'status_changed' end,
                                       f.status, v_to, case when v_to = 'resolvido' then v_res end, 'publico', 'suporte');
  end if;
  if v_prio <> f.priority then
    perform private.web_feedback_event(f.id, 'priority_changed', f.priority, v_prio, null, 'interno', 'suporte');
  end if;
  if coalesce(p_assign_self, false) and f.assignee_id is distinct from v_uid then
    perform private.web_feedback_event(f.id, 'assigned', null, null, null, 'interno', 'suporte');
  end if;
  if v_sd is not null and v_sd is distinct from f.sd_reference then
    perform private.web_feedback_event(f.id, 'forwarded', f.sd_reference, v_sd, null, 'interno', 'suporte');
  end if;
  if v_note is not null then
    perform private.web_feedback_event(f.id, 'note', null, null, v_note,
                                       case when coalesce(p_note_public, false) then 'publico' else 'interno' end,
                                       'suporte');
  end if;
  perform private.write_audit('web_feedback_updated', 'web_feedback', f.id::text,
                              pg_catalog.jsonb_build_object('status', f.status, 'priority', f.priority),
                              pg_catalog.jsonb_build_object('status', v_to, 'priority', v_prio));
  return pg_catalog.jsonb_build_object('status', v_to, 'priority', v_prio, 'version', f.version + 1);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 9. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role (C9/F2)
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'web\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname in ('web_text', 'web_hash', 'web_feedback_event')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 10. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4–M9)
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
    where (n.nspname = 'public' and p.proname like 'web\_%')
       or (n.nspname = 'private' and p.proname in ('web_text', 'web_hash', 'web_feedback_event'))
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
do $verify$
begin
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'web\_%') <> 24
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'web\_%'
               and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
                    or not coalesce(p.proconfig @> array['search_path=""'], false)
                    or has_function_privilege('anon', p.oid, 'EXECUTE')
                    or has_function_privilege('service_role', p.oid, 'EXECUTE')
                    or not has_function_privilege('authenticated', p.oid, 'EXECUTE')
                    or (p.proname like 'web\_public\_%' and p.provolatile <> 's')))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
                where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'web\_%'
                  and (not c.relrowsecurity or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')))
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'private' and p.proname in ('web_is_customer', 'web_can_view_metrics')
                  and (pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_guard' or not p.prosecdef
                       or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       or not has_function_privilege('portal_definer', p.oid, 'EXECUTE')))
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M10: auto-verificação falhou';
  end if;
end
$verify$;
