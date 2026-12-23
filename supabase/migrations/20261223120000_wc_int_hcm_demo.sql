-- =============================================================================
-- KILVORA GROUP — WEBSITE COMERCIAL — M9 / WC.INT-HCM: DEMO, proposta simulada e avaliação
-- (documentacao/engenharia/wc-int-hcm.md)
--
-- Âmbito (DP-INT-01…15):
--   * Pedido de DEMO do Kilvora HCM e pedido de proposta com simulação REUTILIZAM o pedido
--     comercial do G1 (public.tickets, tipos `acesso_demo` e `informacoes_hcm`, criado por
--     public.create_account_ticket): mesma referência KG-AAAA-NNNNNN, limites, histórico do
--     pedido e acompanhamento no MY KILVORA. Sem estrutura de pedidos duplicada.
--   * O que falta ao pedido G1 fica em tabelas privadas novas (prefixo `wc_`):
--       - wc_demos: ciclo da demonstração pedido → aprovado → agendado → realizado | recusado |
--         cancelado, com agendamento, versão optimista e ambiente SEMPRE sintético;
--       - wc_simulations: instantâneo da simulação comercial (catálogo versionado) calculada no
--         servidor; a base valida a estrutura e a coerência dos totais;
--       - wc_feedback: avaliação 1–5 do produto, da demonstração e do atendimento (padrão CSAT
--         do sd_surveys da M6), uma por pedido, só pelo requerente e só quando elegível;
--       - wc_events: histórico append-only.
--   * Gestão pela consola comercial: admin ou commercial_admin, sempre aal2 (pt_is_commercial
--     da M7). O pessoal comercial não ganha leitura dos pedidos G1 (políticas inalteradas):
--     referência, organização e requerente ficam copiados (imutáveis) em wc_demos.
--   * Sem RPC anónima (C9/F2 mantido): o formulário público só funciona com sessão de cliente
--     vinculado a uma organização; visitantes anónimos usam o email aprovado.
--   * Integração remota com o ambiente DEMO do HCM: NÃO activada (bloqueios O-6, RS-2, RI-8).
--     Nenhuma credencial, URL de acesso nem conta é criada pela base.
--
-- Alterações a objectos existentes (aditivas no efeito):
--   * private.audit_log: lista fechada de entity_type alargada (+ wc_demo, wc_simulation,
--     wc_feedback);
--   * gatilho novo em public.tickets (cancelamento/recusa do pedido G1 cancela a DEMO aberta).
--
-- Princípios (iguais à M2–M8): tabelas só em `private`, sem privilégios nem políticas para os
-- papéis da API (as políticas desses papéis continuam 12); RPCs SECURITY DEFINER (dono
-- portal_definer, search_path ''); auditoria sem dados pessoais nem texto livre.
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261223120000_wc_int_hcm_demo.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M9: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.pb_commissions') is null
     or to_regprocedure('public.create_account_ticket(uuid,public.ticket_type,text,text)') is null
     or to_regprocedure('private.pt_require_commercial()') is null
     or to_regprocedure('private.can_view_account_ticket(uuid,uuid)') is null then
    raise exception 'M9: a M8 não está aplicada';
  end if;
  if to_regclass('private.wc_demos') is not null then
    raise exception 'M9: objectos da M9 já existem';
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
                  'wc_demo', 'wc_simulation', 'wc_feedback'));

-- -----------------------------------------------------------------------------
-- 1. Tabelas privadas (RLS activa, sem FORCE; nada para os papéis da API)
-- -----------------------------------------------------------------------------

-- 1.1 DEMO do Kilvora HCM (um registo por pedido G1 `acesso_demo`).
create table private.wc_demos (
  ticket_id        uuid primary key references public.tickets (id) on delete restrict,
  reference        text not null,
  account_id       uuid not null references public.accounts (id) on delete restrict,
  requester_id     uuid not null references public.profiles (id) on delete restrict,
  product          text not null default 'hcm',
  country          text not null,
  employees        integer not null,
  preferred_period text not null,
  preferred_from   date,
  status           text not null default 'pedido',
  scheduled_at     timestamptz,
  schedule_note    text,
  environment      text not null default 'sintetico',
  decided_by       uuid references public.profiles (id) on delete restrict,
  decided_at       timestamptz,
  status_reason    text,
  version          integer not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint wc_demos_reference_format check (reference ~ '^KG-[0-9]{4}-[0-9]{6}$'),
  constraint wc_demos_product_valid check (product = 'hcm'),
  constraint wc_demos_country_valid check (country in ('AO', 'BR')),
  constraint wc_demos_employees_range check (employees between 1 and 100000),
  constraint wc_demos_period_valid check (preferred_period in ('manha', 'tarde', 'indiferente')),
  constraint wc_demos_status_valid
    check (status in ('pedido', 'aprovado', 'agendado', 'realizado', 'recusado', 'cancelado')),
  constraint wc_demos_scheduled_consistent
    check ((status in ('agendado', 'realizado')) <= (scheduled_at is not null)),
  constraint wc_demos_note_len check (schedule_note is null or char_length(schedule_note) between 3 and 500),
  constraint wc_demos_reason_len check (status_reason is null or char_length(status_reason) between 3 and 500),
  -- Demonstrações SÓ em ambiente sintético com dados fictícios (Plano Director; DP-INT).
  constraint wc_demos_environment_synthetic check (environment = 'sintetico'),
  constraint wc_demos_version_positive check (version >= 1)
);
create index wc_demos_status_idx on private.wc_demos (status, created_at desc);
create index wc_demos_requester_idx on private.wc_demos (requester_id);

-- 1.2 Simulação comercial (instantâneo calculado no servidor a partir do catálogo versionado).
create table private.wc_simulations (
  ticket_id          uuid primary key references public.tickets (id) on delete restrict,
  requester_id       uuid not null references public.profiles (id) on delete restrict,
  catalog_version    text not null,
  market             text not null,
  employees          integer not null,
  tier_id            text not null,
  cycle              text not null,
  lines              jsonb not null,
  monthly_recurring  bigint not null,
  one_off            bigint not null,
  first_year         bigint not null,
  renewal            bigint not null,
  created_at         timestamptz not null default now(),
  constraint wc_simulations_version_format check (catalog_version ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  constraint wc_simulations_market_valid check (market in ('ao', 'br')),
  constraint wc_simulations_employees_range check (employees between 1 and 1000),
  constraint wc_simulations_tier_format check (tier_id ~ '^[a-z][a-z0-9-]{2,39}$'),
  constraint wc_simulations_cycle_valid check (cycle in ('monthly', 'annual')),
  constraint wc_simulations_lines_shape
    check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 12
           and octet_length(lines::text) <= 4096),
  constraint wc_simulations_amounts
    check (monthly_recurring >= 0 and one_off >= 0 and renewal >= 0 and first_year >= 0
           and first_year <= 1000000000000 and first_year = renewal + one_off)
);

-- 1.3 Avaliação (padrão CSAT 1–5 da M6), uma por pedido.
create table private.wc_feedback (
  ticket_id       uuid primary key references public.tickets (id) on delete restrict,
  respondent_id   uuid not null references public.profiles (id) on delete restrict,
  kind            text not null,
  product_rating  smallint not null,
  demo_rating     smallint,
  service_rating  smallint not null,
  comment         text,
  created_at      timestamptz not null default now(),
  constraint wc_feedback_kind_valid check (kind in ('demo', 'proposta')),
  constraint wc_feedback_ratings
    check (product_rating between 1 and 5 and service_rating between 1 and 5
           and (demo_rating is null or demo_rating between 1 and 5)),
  constraint wc_feedback_demo_rating check ((kind = 'demo') = (demo_rating is not null)),
  constraint wc_feedback_comment_len check (comment is null or char_length(comment) <= 1000)
);

-- 1.4 Histórico append-only.
create table private.wc_events (
  id           bigint generated always as identity primary key,
  ticket_id    uuid not null references public.tickets (id) on delete restrict,
  kind         text not null,
  from_status  text,
  to_status    text,
  reason       text,
  actor_id     uuid references public.profiles (id) on delete restrict,
  actor_role   text not null,
  created_at   timestamptz not null default now(),
  constraint wc_events_kind_valid
    check (kind in ('demo_requested', 'demo_status_changed', 'demo_rescheduled', 'proposal_requested',
                    'feedback_submitted')),
  constraint wc_events_actor_role_valid check (actor_role in ('cliente', 'comercial', 'sistema')),
  constraint wc_events_reason_len check (reason is null or char_length(reason) between 3 and 500)
);
create index wc_events_ticket_idx on private.wc_events (ticket_id, id);

alter table private.wc_demos enable row level security;
alter table private.wc_simulations enable row level security;
alter table private.wc_feedback enable row level security;
alter table private.wc_events enable row level security;
revoke all on private.wc_demos, private.wc_simulations, private.wc_feedback, private.wc_events
  from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. portal_definer: privilégios mínimos e políticas (defesa em profundidade)
-- -----------------------------------------------------------------------------
grant select on private.wc_demos to portal_definer;
grant insert (ticket_id, reference, account_id, requester_id, country, employees, preferred_period, preferred_from)
  on private.wc_demos to portal_definer;
grant update (status, scheduled_at, schedule_note, decided_by, decided_at, status_reason, version, updated_at)
  on private.wc_demos to portal_definer;
create policy portal_definer_select on private.wc_demos
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.can_view_account_ticket(account_id, requester_id)
         or private.can_view_ticket(ticket_id));
create policy portal_definer_insert on private.wc_demos
  as permissive for insert to portal_definer
  with check (requester_id = private.jwt_sub() and private.is_account_member(account_id));
create policy portal_definer_update on private.wc_demos
  as permissive for update to portal_definer
  using (private.pt_is_commercial() or private.can_view_ticket(ticket_id))
  with check (private.pt_is_commercial() or private.can_view_ticket(ticket_id));

grant select on private.wc_simulations to portal_definer;
grant insert (ticket_id, requester_id, catalog_version, market, employees, tier_id, cycle, lines,
              monthly_recurring, one_off, first_year, renewal)
  on private.wc_simulations to portal_definer;
create policy portal_definer_select on private.wc_simulations
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.can_view_ticket(ticket_id));
create policy portal_definer_insert on private.wc_simulations
  as permissive for insert to portal_definer
  with check (requester_id = private.jwt_sub());

grant select on private.wc_feedback to portal_definer;
grant insert (ticket_id, respondent_id, kind, product_rating, demo_rating, service_rating, comment)
  on private.wc_feedback to portal_definer;
create policy portal_definer_select on private.wc_feedback
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or respondent_id = private.jwt_sub());
create policy portal_definer_insert on private.wc_feedback
  as permissive for insert to portal_definer
  with check (respondent_id = private.jwt_sub());

grant select on private.wc_events to portal_definer;
grant insert (ticket_id, kind, from_status, to_status, reason, actor_id, actor_role) on private.wc_events to portal_definer;
create policy portal_definer_select on private.wc_events
  as permissive for select to portal_definer
  using (private.pt_is_commercial() or private.can_view_ticket(ticket_id));
create policy portal_definer_insert on private.wc_events
  as permissive for insert to portal_definer
  with check (actor_id is not distinct from private.jwt_sub());

-- -----------------------------------------------------------------------------
-- 3. Funções internas (SECURITY INVOKER)
-- -----------------------------------------------------------------------------
create function private.wc_add_event(
  p_ticket_id uuid, p_kind text, p_from text, p_to text, p_reason text, p_role text)
  returns void
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
begin
  insert into private.wc_events (ticket_id, kind, from_status, to_status, reason, actor_id, actor_role)
  values (p_ticket_id, p_kind, p_from, p_to, p_reason, private.jwt_sub(), p_role);
end
$fn$;

create function private.wc_reason(p_reason text, p_required boolean)
  returns text
  language plpgsql
  immutable
  security invoker
  set search_path = ''
as $fn$
declare
  v text := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
begin
  if v is null and p_required then
    raise exception using errcode = 'PT422', message = 'reason_required';
  end if;
  if v is not null and pg_catalog.char_length(v) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'reason_length';
  end if;
  return v;
end
$fn$;

-- Cancelamento/recusa do pedido G1 cancela a DEMO ainda aberta (mesma transacção).
create function private.wc_on_ticket_closed()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $fn$
declare
  v_rows integer;
begin
  if new.status in ('cancelado', 'recusado') and old.status is distinct from new.status then
    update private.wc_demos d
       set status = 'cancelado', status_reason = 'Pedido comercial encerrado', version = d.version + 1,
           updated_at = pg_catalog.now()
     where d.ticket_id = new.id and d.status in ('pedido', 'aprovado', 'agendado');
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      insert into private.wc_events (ticket_id, kind, from_status, to_status, reason, actor_id, actor_role)
      values (new.id, 'demo_status_changed', null, 'cancelado', 'Pedido comercial encerrado',
              private.jwt_sub(), 'sistema');
    end if;
  end if;
  return null;
end
$fn$;

create trigger wc_on_ticket_closed
  after update of status on public.tickets
  for each row execute function private.wc_on_ticket_closed();

-- -----------------------------------------------------------------------------
-- 4. RPCs — cliente (MY KILVORA)
-- -----------------------------------------------------------------------------

-- Pedido de DEMO: cria o pedido G1 `acesso_demo` na organização explícita e o registo da DEMO.
create function public.wc_request_demo(
  p_account_id uuid, p_country text, p_employees integer, p_preferred_period text,
  p_preferred_from date, p_message text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_msg     text := pg_catalog.btrim(coalesce(p_message, ''));
  v_ticket  jsonb;
  v_id      uuid;
begin
  if p_country is null or p_country not in ('AO', 'BR') then
    raise exception using errcode = '22023', message = 'invalid_country';
  end if;
  if p_employees is null or p_employees not between 1 and 100000 then
    raise exception using errcode = '22023', message = 'invalid_employees';
  end if;
  if p_preferred_period is null or p_preferred_period not in ('manha', 'tarde', 'indiferente') then
    raise exception using errcode = '22023', message = 'invalid_period';
  end if;
  if p_preferred_from is not null
     and (p_preferred_from < current_date or p_preferred_from > current_date + 180) then
    raise exception using errcode = '22023', message = 'invalid_preferred_date';
  end if;
  if pg_catalog.char_length(v_msg) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;

  -- Mesmas regras, limites e referência do pedido comercial G1 (CP03).
  v_ticket := public.create_account_ticket(p_account_id, 'acesso_demo', 'Demonstração Kilvora HCM', v_msg);
  v_id := (v_ticket ->> 'id')::uuid;
  insert into private.wc_demos (ticket_id, reference, account_id, requester_id, country, employees,
                                preferred_period, preferred_from)
  values (v_id, v_ticket ->> 'reference', p_account_id, v_uid, p_country, p_employees, p_preferred_period,
          p_preferred_from);
  perform private.wc_add_event(v_id, 'demo_requested', null, 'pedido', null, 'cliente');
  perform private.write_audit('wc_demo_requested', 'wc_demo', v_id::text, null,
                              pg_catalog.jsonb_build_object('country', p_country));
  return v_ticket;
end
$fn$;

-- Pedido de proposta com a simulação (calculada no servidor a partir do catálogo versionado).
create function public.wc_request_proposal(p_account_id uuid, p_message text, p_simulation jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.require_client();
  v_msg    text := pg_catalog.btrim(coalesce(p_message, ''));
  s        jsonb := p_simulation;
  v_ticket jsonb;
  v_id     uuid;
  v_line   jsonb;
begin
  if pg_catalog.char_length(v_msg) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;
  if s is null or pg_catalog.jsonb_typeof(s) <> 'object' or pg_catalog.octet_length(s::text) > 8192
     or pg_catalog.jsonb_typeof(s -> 'lines') <> 'array' then
    raise exception using errcode = '22023', message = 'invalid_simulation';
  end if;
  for v_line in select * from pg_catalog.jsonb_array_elements(s -> 'lines') loop
    if pg_catalog.jsonb_typeof(v_line -> 'amount') <> 'number'
       or (v_line ->> 'amount')::numeric < 0 or (v_line ->> 'amount')::numeric <> pg_catalog.trunc((v_line ->> 'amount')::numeric)
       or pg_catalog.char_length(coalesce(v_line ->> 'label', '')) not between 3 and 120
       or coalesce(v_line ->> 'kind', '') not in ('recurring', 'one-off') then
      raise exception using errcode = '22023', message = 'invalid_simulation';
    end if;
  end loop;

  v_ticket := public.create_account_ticket(p_account_id, 'informacoes_hcm', 'Proposta comercial Kilvora HCM', v_msg);
  v_id := (v_ticket ->> 'id')::uuid;
  begin
    insert into private.wc_simulations (ticket_id, requester_id, catalog_version, market, employees, tier_id, cycle,
                                        lines, monthly_recurring, one_off, first_year, renewal)
    values (v_id, v_uid, s ->> 'catalog_version', s ->> 'market', (s ->> 'employees')::integer, s ->> 'tier_id',
            s ->> 'cycle', s -> 'lines', (s ->> 'monthly_recurring')::bigint, (s ->> 'one_off')::bigint,
            (s ->> 'first_year')::bigint, (s ->> 'renewal')::bigint);
  exception when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_simulation';
  end;
  perform private.wc_add_event(v_id, 'proposal_requested', null, null, null, 'cliente');
  perform private.write_audit('wc_proposal_requested', 'wc_simulation', v_id::text, null,
                              pg_catalog.jsonb_build_object('catalog_version', s ->> 'catalog_version',
                                                            'market', s ->> 'market'));
  return v_ticket;
end
$fn$;

-- Detalhe comercial de um pedido visível ao cliente (regras de visibilidade do G1).
create function public.wc_my_commercial(p_ticket_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.require_client();
  t      public.tickets;
  d      private.wc_demos;
  sim    private.wc_simulations;
  fb     private.wc_feedback;
begin
  select * into t from public.tickets x where x.id = p_ticket_id;
  if not found or not private.can_view_account_ticket(t.account_id, t.requester_id)
     or t.type not in ('acesso_demo', 'informacoes_hcm') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into d from private.wc_demos x where x.ticket_id = t.id;
  select * into sim from private.wc_simulations x where x.ticket_id = t.id;
  select * into fb from private.wc_feedback x where x.ticket_id = t.id;
  return pg_catalog.jsonb_build_object(
    'ticket_id', t.id, 'reference', t.reference, 'type', t.type, 'ticket_status', t.status,
    'is_requester', t.requester_id = v_uid,
    'demo', case when d.ticket_id is null then null else pg_catalog.jsonb_build_object(
              'status', d.status, 'country', d.country, 'employees', d.employees,
              'preferred_period', d.preferred_period, 'preferred_from', d.preferred_from,
              'scheduled_at', d.scheduled_at, 'schedule_note', d.schedule_note, 'environment', d.environment,
              'status_reason', d.status_reason) end,
    'simulation', case when sim.ticket_id is null then null else pg_catalog.jsonb_build_object(
              'catalog_version', sim.catalog_version, 'market', sim.market, 'employees', sim.employees,
              'tier_id', sim.tier_id, 'cycle', sim.cycle, 'lines', sim.lines,
              'monthly_recurring', sim.monthly_recurring, 'one_off', sim.one_off,
              'first_year', sim.first_year, 'renewal', sim.renewal) end,
    'feedback', case when fb.ticket_id is null then null else pg_catalog.jsonb_build_object(
              'product_rating', fb.product_rating, 'demo_rating', fb.demo_rating,
              'service_rating', fb.service_rating, 'created_at', fb.created_at) end,
    'can_rate', fb.ticket_id is null and t.requester_id = v_uid
                and ((t.type = 'acesso_demo' and d.status = 'realizado')
                     or (t.type = 'informacoes_hcm' and t.status in ('proposta_enviada', 'aceite', 'concluido'))),
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'kind', e.kind, 'to_status', e.to_status, 'reason', e.reason, 'created_at', e.created_at)
             order by e.id)
      from private.wc_events e where e.ticket_id = t.id and e.kind <> 'feedback_submitted'), '[]'::jsonb));
end
$fn$;

-- Avaliação do produto, da demonstração e do atendimento (requerente; elegível; uma vez).
create function public.wc_submit_feedback(
  p_ticket_id uuid, p_product integer, p_demo integer, p_service integer, p_comment text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid     uuid := private.require_client();
  v_comment text := nullif(pg_catalog.btrim(coalesce(p_comment, '')), '');
  t         public.tickets;
  v_kind    text;
  v_status  text;
begin
  select * into t from public.tickets x where x.id = p_ticket_id for update;
  if not found or t.requester_id <> v_uid or not private.can_view_account_ticket(t.account_id, t.requester_id)
     or t.type not in ('acesso_demo', 'informacoes_hcm') then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  v_kind := case when t.type = 'acesso_demo' then 'demo' else 'proposta' end;
  if v_kind = 'demo' then
    select d.status into v_status from private.wc_demos d where d.ticket_id = t.id;
    if v_status is distinct from 'realizado' then
      raise exception using errcode = 'PT422', message = 'feedback_not_eligible';
    end if;
  elsif t.status not in ('proposta_enviada', 'aceite', 'concluido') then
    raise exception using errcode = 'PT422', message = 'feedback_not_eligible';
  end if;
  if p_product is null or p_product not between 1 and 5 or p_service is null or p_service not between 1 and 5
     or (v_kind = 'demo' and (p_demo is null or p_demo not between 1 and 5))
     or (v_kind = 'proposta' and p_demo is not null) then
    raise exception using errcode = '22023', message = 'invalid_rating';
  end if;
  if v_comment is not null and pg_catalog.char_length(v_comment) > 1000 then
    raise exception using errcode = '22023', message = 'invalid_comment';
  end if;
  if exists (select 1 from private.wc_feedback f where f.ticket_id = t.id) then
    raise exception using errcode = 'PT409', message = 'already_rated';
  end if;
  insert into private.wc_feedback (ticket_id, respondent_id, kind, product_rating, demo_rating, service_rating, comment)
  values (t.id, v_uid, v_kind, p_product, p_demo, p_service, v_comment);
  perform private.wc_add_event(t.id, 'feedback_submitted', null, null, null, 'cliente');
  perform private.write_audit('wc_feedback_submitted', 'wc_feedback', t.id::text, null,
                              pg_catalog.jsonb_build_object('kind', v_kind));
end
$fn$;

-- -----------------------------------------------------------------------------
-- 5. RPCs — consola comercial (admin ou commercial_admin, aal2)
-- -----------------------------------------------------------------------------
create function public.wc_admin_demos(p_status text default null)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  if p_status is not null
     and p_status not in ('pedido', 'aprovado', 'agendado', 'realizado', 'recusado', 'cancelado') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'ticket_id', d.ticket_id, 'reference', d.reference, 'status', d.status, 'country', d.country,
             'employees', d.employees, 'preferred_period', d.preferred_period,
             'preferred_from', d.preferred_from, 'scheduled_at', d.scheduled_at, 'version', d.version,
             'organization', a.name, 'created_at', d.created_at,
             'rated', exists (select 1 from private.wc_feedback f where f.ticket_id = d.ticket_id))
           order by d.created_at desc)
    from private.wc_demos d
    join public.accounts a on a.id = d.account_id
    where p_status is null or d.status = p_status), '[]'::jsonb);
end
$fn$;

create function public.wc_admin_commercial(p_ticket_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     private.wc_demos;
  sim   private.wc_simulations;
  fb    private.wc_feedback;
begin
  select * into d from private.wc_demos x where x.ticket_id = p_ticket_id;
  select * into sim from private.wc_simulations x where x.ticket_id = p_ticket_id;
  if d.ticket_id is null and sim.ticket_id is null then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  select * into fb from private.wc_feedback x where x.ticket_id = p_ticket_id;
  return pg_catalog.jsonb_build_object(
    'ticket_id', p_ticket_id,
    'demo', case when d.ticket_id is null then null else pg_catalog.to_jsonb(d) - 'requester_id' - 'account_id'
              || pg_catalog.jsonb_build_object('organization', (select a.name from public.accounts a where a.id = d.account_id)) end,
    'simulation', case when sim.ticket_id is null then null else pg_catalog.to_jsonb(sim) - 'requester_id' end,
    'feedback', case when fb.ticket_id is null then null else pg_catalog.to_jsonb(fb) - 'respondent_id' end,
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'kind', e.kind, 'from_status', e.from_status, 'to_status', e.to_status, 'reason', e.reason,
               'actor_role', e.actor_role, 'created_at', e.created_at) order by e.id)
      from private.wc_events e where e.ticket_id = p_ticket_id), '[]'::jsonb));
end
$fn$;

-- Ciclo da DEMO (aprovação, agendamento, reagendamento, realização, recusa, cancelamento).
create function public.wc_admin_set_demo(
  p_ticket_id uuid, p_to text, p_reason text, p_scheduled_at timestamptz, p_note text,
  p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid    uuid := private.pt_require_commercial();
  d        private.wc_demos;
  v_reason text;
  v_note   text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  v_resch  boolean;
begin
  select * into d from private.wc_demos x where x.ticket_id = p_ticket_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if p_expected_version is not null and p_expected_version <> d.version then
    raise exception using errcode = 'PT409', message = 'version_conflict';
  end if;
  if not ((d.status = 'pedido' and p_to in ('aprovado', 'recusado', 'cancelado'))
       or (d.status = 'aprovado' and p_to in ('agendado', 'cancelado'))
       or (d.status = 'agendado' and p_to in ('agendado', 'realizado', 'cancelado'))) then
    raise exception using errcode = 'PT422', message = 'invalid_transition';
  end if;
  v_resch := d.status = 'agendado' and p_to = 'agendado';
  v_reason := private.wc_reason(p_reason, p_to in ('recusado', 'cancelado') or v_resch);
  if v_note is not null and pg_catalog.char_length(v_note) not between 3 and 500 then
    raise exception using errcode = '22023', message = 'invalid_note';
  end if;
  if p_to = 'agendado'
     and (p_scheduled_at is null or p_scheduled_at <= pg_catalog.now()
          or p_scheduled_at > pg_catalog.now() + interval '180 days') then
    raise exception using errcode = '22023', message = 'invalid_schedule';
  end if;
  if p_to = 'realizado' and d.scheduled_at > pg_catalog.now() then
    raise exception using errcode = 'PT422', message = 'not_yet_held';
  end if;

  update private.wc_demos
     set status = p_to,
         scheduled_at = case when p_to = 'agendado' then p_scheduled_at else scheduled_at end,
         schedule_note = case when p_to = 'agendado' then v_note else schedule_note end,
         decided_by = case when d.status = 'pedido' then v_uid else decided_by end,
         decided_at = case when d.status = 'pedido' then pg_catalog.now() else decided_at end,
         status_reason = v_reason, version = version + 1, updated_at = pg_catalog.now()
   where ticket_id = d.ticket_id;
  perform private.wc_add_event(d.ticket_id, case when v_resch then 'demo_rescheduled' else 'demo_status_changed' end,
                               d.status, p_to, v_reason, 'comercial');
  perform private.write_audit('wc_demo_' || case when v_resch then 'rescheduled' else p_to end, 'wc_demo',
                              d.ticket_id::text, pg_catalog.jsonb_build_object('status', d.status),
                              pg_catalog.jsonb_build_object('status', p_to));
  return pg_catalog.jsonb_build_object('status', p_to, 'version', d.version + 1);
end
$fn$;

create function public.wc_admin_feedback_summary()
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
begin
  return (
    select pg_catalog.jsonb_build_object(
             'count', count(*),
             'product_avg', round(avg(f.product_rating), 2),
             'demo_avg', round(avg(f.demo_rating), 2),
             'service_avg', round(avg(f.service_rating), 2),
             'demo_count', count(*) filter (where f.kind = 'demo'),
             'proposal_count', count(*) filter (where f.kind = 'proposta'))
    from private.wc_feedback f);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 6. EXECUTE: só authenticated (RPCs); nada para PUBLIC, anon e service_role
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'wc\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname in ('wc_add_event', 'wc_reason', 'wc_on_ticket_closed')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$exec$;

-- -----------------------------------------------------------------------------
-- 7. Transferência de propriedade (CREATE temporário no esquema, como na M2/M4–M8)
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
    where (n.nspname = 'public' and p.proname like 'wc\_%')
       or (n.nspname = 'private' and p.proname in ('wc_add_event', 'wc_reason'))
  loop
    execute format('alter function %s owner to portal_definer', f);
  end loop;
end
$owner$;
revoke create on schema public from portal_definer;
revoke create on schema private from portal_definer;

-- -----------------------------------------------------------------------------
-- 8. Auto-verificação
-- -----------------------------------------------------------------------------
do $verify$
begin
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'wc\_%') <> 8
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'wc\_%'
               and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
                    or not coalesce(p.proconfig @> array['search_path=""'], false)
                    or has_function_privilege('anon', p.oid, 'EXECUTE')
                    or has_function_privilege('service_role', p.oid, 'EXECUTE')
                    or not has_function_privilege('authenticated', p.oid, 'EXECUTE')))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
                where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'wc\_%'
                  and (not c.relrowsecurity or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')))
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M9: auto-verificação falhou';
  end if;
end
$verify$;
