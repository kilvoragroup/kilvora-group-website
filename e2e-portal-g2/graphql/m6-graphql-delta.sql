-- =============================================================================
-- KILVORA GROUP — SERVICE DESK — Delta GraphQL da M6 / KG-G2 (G2.INT)
-- Complementa o portão GQL da A6 e o delta da M5 (e2e-portal-g1/graphql/m5-graphql-delta.sql)
-- só no que a M6 acrescenta: 48 RPCs sd_*, 14 tabelas privadas sd_* e as regras de MFA,
-- isolamento multiempresa, revogação e segregação de notas internas.
--
-- SÓ numa instância local ISOLADA e descartável com pg_graphql (ex.: kilvora_e2e_gql) e
-- M1–M5 aplicadas. A M6 é aplicada DENTRO da mesma transacção e tudo termina em ROLLBACK:
-- a instância fica exactamente como estava. Nunca na instância principal nem no alojado.
-- Dados exclusivamente sintéticos. Todas as consultas passam por graphql_public.graphql
-- (a entrada de /graphql/v1) com o papel e as claims de cada actor.
--
-- Execução (bash, na raiz do repositório):
--   ( printf 'begin;\n'; cat supabase/migrations/20261217120000_kg_g2_service_desk.sql; \
--     cat e2e-portal-g2/graphql/m6-graphql-delta.sql ) \
--   | docker exec -i supabase_db_kilvora_e2e_gql psql -U postgres -X -tA -q -v ON_ERROR_STOP=1
-- Resultado: linhas «ok N - …» / «not ok N - …» e um resumo final.
-- =============================================================================

do $guard$
begin
  if to_regclass('private.sd_tickets') is null
     or not exists (select 1 from pg_extension where extname = 'pg_graphql') then
    raise exception 'Delta GQL M6: exige pg_graphql e a M6 aplicada na mesma transacção';
  end if;
  if exists (select 1 from pg_catalog.pg_stat_activity where datname = current_database()
             and application_name ilike '%Kilvora_Group_Website%') then
    raise exception 'Delta GQL M6: não executar na instância principal';
  end if;
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261217120000') then
    raise exception 'Delta GQL M6: a M6 já está registada nesta instância (usar instância descartável)';
  end if;
end
$guard$;

create temp table gq_result (n serial, ok boolean, label text, detail text);
grant all on gq_result to public;
grant all on sequence gq_result_n_seq to public;
create temp table gq_ctx (k text primary key, v text);
grant all on gq_ctx to public;

create function pg_temp.gql(p_role text, p_claims text, p_query text, p_vars jsonb default '{}')
  returns jsonb language plpgsql as $fn$
declare
  v_res jsonb;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims, ''), true);
  execute format('set local role %I', p_role);
  begin
    v_res := graphql_public.graphql(query := p_query, variables := p_vars);
  exception when others then
    v_res := jsonb_build_object('sqlerror', sqlstate || ':' || sqlerrm);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_res;
end
$fn$;

-- RPC directa com o papel/claims indicados (fixtures, como a app pela /rest/v1/rpc).
create function pg_temp.as_user(p_claims text, p_sql text) returns text language plpgsql as $fn$
declare
  v text;
begin
  perform set_config('request.jwt.claims', p_claims, true);
  set local role authenticated;
  execute p_sql into v;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v;
end
$fn$;

create function pg_temp.check(p_ok boolean, p_label text, p_detail text default null)
  returns void language sql as $fn$
  insert into gq_result (ok, label, detail) values (coalesce(p_ok, false), p_label, p_detail);
$fn$;

-- Recusa: erro GraphQL com a mensagem neutra da RPC (PT404), ou campo inexistente para o papel.
create function pg_temp.refused(p_res jsonb) returns boolean language sql as $fn$
  select p_res ? 'errors' and (p_res::text ilike '%not_found_or_forbidden%'
                               or p_res::text ilike '%Unknown field%'
                               or p_res::text ilike '%Unknown type%');
$fn$;

create function pg_temp.v(p_key text) returns text language sql stable as $fn$
  select v from gq_ctx where k = p_key
$fn$;

-- Campo inexistente para o papel (a introspecção está desligada: inventário por sondagem).
create function pg_temp.unknown(p_res jsonb) returns boolean language sql as $fn$
  select p_res ? 'errors' and p_res -> 'data' = 'null'::jsonb
     and (p_res::text ilike '%Unknown field%' or p_res::text ilike '%Unknown type%');
$fn$;

-- Funções sd_* (públicas e auxiliares privadas, nas formas snake e camel) que existem como
-- campo de Query ou Mutation para o papel indicado.
create function pg_temp.sd_fields(p_role text, p_claims text, p_type text) returns text[]
  language plpgsql as $fn$
declare
  f    text;
  form text;
  out  text[] := '{}';
begin
  for f in select distinct proname::text from pg_proc
           where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
             and proname like 'sd\_%' order by 1 loop
    foreach form in array array[f, lower(left(replace(initcap(replace(f, '_', ' ')), ' ', ''), 1))
                                   || substr(replace(initcap(replace(f, '_', ' ')), ' ', ''), 2)] loop
      if not pg_temp.unknown(pg_temp.gql(p_role, p_claims, p_type || ' { ' || form || ' }')) then
        out := out || form;
      end if;
    end loop;
  end loop;
  return out;
end
$fn$;

-- Guarda a resposta numa instrução própria: as verificações «sem efeito» contam DEPOIS da
-- chamada (a ordem de avaliação dentro de uma expressão SQL não é garantida).
create function pg_temp.keep(p_key text, p_res jsonb) returns void language sql as $fn$
  insert into gq_ctx values (p_key, p_res::text)
$fn$;

create function pg_temp.r(p_key text) returns jsonb language sql stable as $fn$
  select v::jsonb from gq_ctx where k = p_key
$fn$;

-- Resultado jsonb de uma RPC (o pg_graphql devolve o escalar JSON como texto).
create function pg_temp.payload(p_res jsonb, p_field text) returns jsonb language sql as $fn$
  select (p_res -> 'data' ->> p_field)::jsonb
$fn$;

-- -----------------------------------------------------------------------------
-- Actores sintéticos da A6 (claims como as do JWT do Auth local)
-- -----------------------------------------------------------------------------
\set c_ao   '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"gql-cliente-ao@e2e.example.test"}'
\set c_br   '{"sub":"70000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"gql-cliente-br@e2e.example.test"}'
\set c_adm  '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2","email":"gql-adm@e2e.example.test"}'
\set c_adm1 '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal1","email":"gql-adm@e2e.example.test"}'
\set c_ag   '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"gql-op1@e2e.example.test"}'
\set c_ag1  '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"gql-op1@e2e.example.test"}'
\set c_op   '{"sub":"70000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"gql-op2@e2e.example.test"}'

\set note    'NOTA-INTERNA-GQL-M6'
\set subject 'Pedido de suporte GQL M6'

insert into gq_ctx select 'org_ao', account_id::text from public.account_members
  where user_id = '70000000-0000-4000-8000-0000000000a1' and member_role = 'titular';
insert into gq_ctx select 'org_br', account_id::text from public.account_members
  where user_id = '70000000-0000-4000-8000-0000000000b1' and member_role = 'titular';

-- Admin (aal2): equipa HCM, agente N1 (op1) e encaminhamento do serviço HCM.
insert into gq_ctx values ('team', pg_temp.as_user(:'c_adm',
  $$select public.admin_create_team('gql-sd-hcm', 'Suporte HCM GQL', 'hcm')::text$$));
select pg_temp.as_user(:'c_adm', format(
  $$select public.admin_set_team_member(%L, '70000000-0000-4000-8000-0000000000c1', true)::text$$,
  pg_temp.v('team')));
insert into gq_ctx values ('ra', pg_temp.as_user(:'c_adm', format(
  $$select public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000c1', 'sd_n1', %L, 'Delta GQL M6')::text$$,
  pg_temp.v('team'))));
select pg_temp.as_user(:'c_adm', format(
  $$select public.sd_admin_upsert_service('hcm_suporte', 'hcm', 'Kilvora HCM — Suporte',
      'Incidentes e solicitações do Kilvora HCM.', %L, true)::text$$, pg_temp.v('team')));

-- Cliente AO abre um pedido; o agente regista uma nota interna e uma resposta pública.
insert into gq_ctx values ('t', pg_temp.as_user(:'c_ao', format(
  $$select (public.sd_create_ticket(%L, 'hcm_suporte', 'incidente', null, %L,
      'Descrição sintética do delta GraphQL da M6.', 'alto', 'media',
      '00000000-0000-4000-8000-0000000006a1') ->> 'id')$$,
  pg_temp.v('org_ao'), :'subject')));
select pg_temp.as_user(:'c_ag', format($$select public.sd_add_note(%L, %L)::text$$, pg_temp.v('t'), :'note'));
select pg_temp.as_user(:'c_ag', format($$select public.sd_agent_reply(%L, 'Resposta pública GQL M6')::text$$, pg_temp.v('t')));
select pg_temp.check(
  (select count(*) = 5 from gq_ctx)
  and (select count(*) from private.sd_internal_notes where ticket_id = pg_temp.v('t')::uuid) = 1
  and (select count(*) from private.sd_messages where ticket_id = pg_temp.v('t')::uuid) = 1,
  'fixture: equipa, agente N1, pedido AO com uma nota interna e uma resposta pública');

-- -----------------------------------------------------------------------------
-- GQ1 — controlo positivo: o pg_graphql expõe uma função com EXECUTE para authenticated
-- -----------------------------------------------------------------------------
create function public.zz_gql_probe_m6() returns integer language sql stable as $$ select 42 $$;
revoke all on function public.zz_gql_probe_m6() from public;
grant execute on function public.zz_gql_probe_m6() to authenticated;
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_ao', '{ zz_gql_probe_m6 }') #>> '{data,zz_gql_probe_m6}' = '42'
  or pg_temp.gql('authenticated', :'c_ao', '{ zzGqlProbeM6 }') #>> '{data,zzGqlProbeM6}' = '42',
  'GQ1: controlo — uma função com EXECUTE aparece no GraphQL');
drop function public.zz_gql_probe_m6();

-- -----------------------------------------------------------------------------
-- GQ2–GQ5 — exposição das 48 RPCs e das 14 tabelas (inventário por sondagem; snake e camel)
-- -----------------------------------------------------------------------------
do $gq2$
declare
  q        text[] := pg_temp.sd_fields('authenticated',
              '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1"}', 'query');
  m        text[] := pg_temp.sd_fields('authenticated',
              '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1"}', 'mutation');
  stable_s text[] := array(select proname::text from pg_proc
                           where pronamespace = 'public'::regnamespace and proname like 'sd\_%'
                             and provolatile <> 'v' and not proretset order by 1);
  vol_s    text[] := array(select proname::text from pg_proc
                           where pronamespace = 'public'::regnamespace and proname like 'sd\_%'
                             and provolatile = 'v' and not proretset order by 1);
  setof_s  text[] := array(select proname::text from pg_proc
                           where pronamespace = 'public'::regnamespace and proname like 'sd\_%'
                             and proretset order by 1);
  helpers  text[] := array(select proname::text from pg_proc
                           where pronamespace = 'private'::regnamespace and proname like 'sd\_%');
begin
  perform pg_temp.check(cardinality(stable_s) + cardinality(vol_s) + cardinality(setof_s) = 48,
    'GQ2: inventário — 48 RPCs sd_* (' || cardinality(vol_s) || ' voláteis escalares, '
      || cardinality(stable_s) || ' estáveis escalares, ' || cardinality(setof_s) || ' TABLE)');
  perform pg_temp.check(m @> vol_s and vol_s @> m,
    'GQ3: Mutation = exactamente as ' || cardinality(vol_s) || ' RPCs voláteis de retorno escalar',
    array_to_string(m, ','));
  perform pg_temp.check(q @> stable_s and stable_s @> q,
    'GQ4: Query = exactamente as ' || cardinality(stable_s)
      || ' RPCs estáveis de retorno jsonb; nenhuma RPC TABLE, nenhuma colecção sd_*',
    array_to_string(q, ','));
  perform pg_temp.check(not (q || m) && helpers and not (q || m) && setof_s,
    'GQ5: nenhuma das ' || cardinality(helpers) || ' auxiliares privadas nem das '
      || cardinality(setof_s) || ' RPCs TABLE no GraphQL');
end
$gq2$;

do $gq6$
declare
  t   text;
  r   jsonb;
  bad text[] := '{}';
  c   text;
begin
  foreach c in array array[
    '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1"}',
    '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2"}']
  loop
    foreach t in array array['sd_calendars', 'sd_calendar_holidays', 'sd_sla_policies', 'sd_sla_targets',
                             'sd_services', 'sd_account_support', 'sd_tickets', 'sd_messages',
                             'sd_internal_notes', 'sd_events', 'sd_sla_alerts', 'sd_notifications',
                             'sd_surveys', 'sd_kb_articles'] loop
      r := pg_temp.gql('authenticated', c, '{ ' || t || 'Collection { edges { node { __typename } } } }');
      if not pg_temp.refused(r) then bad := bad || t; end if;
    end loop;
  end loop;
  perform pg_temp.check(cardinality(bad) = 0,
    'GQ6: as 14 tabelas privadas sd_* não existem no GraphQL (cliente e admin aal2)',
    array_to_string(bad, ','));
end
$gq6$;

select pg_temp.check(
  cardinality(pg_temp.sd_fields('anon', null, 'query')) = 0
  and cardinality(pg_temp.sd_fields('anon', null, 'mutation')) = 0,
  'GQ7: anon não vê nenhuma RPC sd_* no GraphQL');

-- -----------------------------------------------------------------------------
-- GQ8–GQ10 — MFA e papéis: aal1, pessoal sem papel de suporte, admin aal1
-- -----------------------------------------------------------------------------
select pg_temp.keep('gq8', pg_temp.gql('authenticated', :'c_ag1',
    'mutation($t: UUID!) { sd_add_note(p_ticket_id: $t, p_body: "aal1") }',
    jsonb_build_object('t', pg_temp.v('t'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq8'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_ag1', '{ sd_agent_context }'))
  and (select count(*) from private.sd_internal_notes where ticket_id = pg_temp.v('t')::uuid) = 1,
  'GQ8: agente com aal1 recusado no GraphQL (Mutation e Query), sem efeito');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_op',
    'query($t: UUID!) { sd_staff_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_op', '{ sd_agent_context }')),
  'GQ9: pessoal aal2 sem papel de suporte não lê pedidos pelo GraphQL');
select pg_temp.keep('gq10', pg_temp.gql('authenticated', :'c_adm1',
    'mutation($t: UUID!) { sd_admin_upsert_service(p_code: "gql_x", p_product: "hcm", p_name: "X", p_description: "X", p_default_team_id: $t, p_active: true) }',
    jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq10'))
  and not exists (select 1 from private.sd_services where code = 'gql_x'),
  'GQ10: admin com aal1 não configura o suporte pelo GraphQL');

-- -----------------------------------------------------------------------------
-- GQ11–GQ12 — paridade positiva (mesma função que /rest/v1/rpc, mesmas guardas)
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_ag',
    'query($t: UUID!) { sd_staff_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))),
    'sd_staff_ticket') ->> 'subject' = :'subject',
  'GQ11: agente N1 aal2 da equipa lê o pedido pelo GraphQL');
select pg_temp.keep('gq12', pg_temp.gql('authenticated', :'c_ag',
     'mutation($t: UUID!) { sd_add_note(p_ticket_id: $t, p_body: "Segunda nota GQL") }',
     jsonb_build_object('t', pg_temp.v('t'))));
select pg_temp.check(
  (pg_temp.r('gq12') #>> '{data,sd_add_note}') is not null
  and (select count(*) from private.sd_internal_notes where ticket_id = pg_temp.v('t')::uuid) = 2,
  'GQ12: agente N1 aal2 regista uma nota interna pelo GraphQL');

-- -----------------------------------------------------------------------------
-- GQ13–GQ16 — isolamento multiempresa e segregação de notas internas
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_br',
    'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))))
  and pg_temp.gql('authenticated', :'c_br',
    'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t')))::text
    not like '%' || :'subject' || '%',
  'GQ13: empresa BR não lê o pedido de AO pelo GraphQL (recusa neutra, sem fuga)');
select pg_temp.keep('gq14a', pg_temp.gql('authenticated', :'c_br',
    'mutation($t: UUID!) { sd_client_reply(p_ticket_id: $t, p_body: "intrusão") }', jsonb_build_object('t', pg_temp.v('t'))));
select pg_temp.keep('gq14b', pg_temp.gql('authenticated', :'c_br',
    'mutation($t: UUID!) { sd_submit_survey(p_ticket_id: $t, p_rating: 1, p_comment: "intrusão") }', jsonb_build_object('t', pg_temp.v('t'))));
select pg_temp.keep('gq14c', pg_temp.gql('authenticated', :'c_br',
    'mutation($a: UUID!) { sd_create_ticket(p_account_id: $a, p_service_code: "hcm_suporte", p_kind: "solicitacao", p_category: "licenca", p_subject: "Intrusão", p_description: "Tentativa na organização AO.", p_impact: "alto", p_urgency: "alta", p_idempotency_key: "00000000-0000-4000-8000-0000000006b1") }',
    jsonb_build_object('a', pg_temp.v('org_ao'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq14a'))
  and pg_temp.refused(pg_temp.r('gq14b'))
  and pg_temp.refused(pg_temp.r('gq14c'))
  and not exists (select 1 from private.sd_surveys where ticket_id = pg_temp.v('t')::uuid)
  and (select count(*) from private.sd_messages where ticket_id = pg_temp.v('t')::uuid) = 1
  and (select count(*) from private.sd_tickets where account_id = pg_temp.v('org_ao')::uuid) = 1,
  'GQ14: empresa BR não responde, não avalia nem abre pedidos na organização AO (sem efeito)');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_ao',
    'query($t: UUID!) { sd_staff_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_ao',
    'mutation($t: UUID!) { sd_add_note(p_ticket_id: $t, p_body: "cliente") }', jsonb_build_object('t', pg_temp.v('t'))))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_ao',
    'mutation($t: UUID!) { sd_triage(p_ticket_id: $t, p_impact: "baixo", p_urgency: "baixa", p_priority: "P4", p_reason: "cliente", p_expected_version: 1) }',
    jsonb_build_object('t', pg_temp.v('t')))),
  'GQ15: o cliente não usa funções do agente pelo GraphQL');
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_ao',
     'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))),
     'sd_client_ticket') ->> 'subject' = :'subject'
  and pg_temp.gql('authenticated', :'c_ao',
     'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t')))::text
     not like '%' || :'note' || '%'
  and pg_temp.gql('authenticated', :'c_ao',
     'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t')))::text
     not like '%70000000-0000-4000-8000-0000000000c1%'
  and not (pg_temp.payload(pg_temp.gql('authenticated', :'c_ao',
     'query($t: UUID!) { sd_client_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))),
     'sd_client_ticket') ?| array['team_id', 'assignee_id', 'support_level', 'version', 'internal_notes']),
  'GQ16: o cliente AO lê o seu pedido sem notas internas nem identidade do agente');

-- -----------------------------------------------------------------------------
-- GQ17 — revogação: papel de suporte revogado retira o acesso pelo GraphQL de imediato
-- -----------------------------------------------------------------------------
select pg_temp.as_user(:'c_adm', format(
  $$select public.admin_revoke_role_assignment(%L, 'Delta GQL M6 — revogação')::text$$, pg_temp.v('ra')));
select pg_temp.keep('gq17', pg_temp.gql('authenticated', :'c_ag',
    'mutation($t: UUID!) { sd_add_note(p_ticket_id: $t, p_body: "após revogação") }', jsonb_build_object('t', pg_temp.v('t'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_ag',
    'query($t: UUID!) { sd_staff_ticket(p_ticket_id: $t) }', jsonb_build_object('t', pg_temp.v('t'))))
  and pg_temp.refused(pg_temp.r('gq17'))
  and (select count(*) from private.sd_internal_notes where ticket_id = pg_temp.v('t')::uuid) = 2,
  'GQ17: após a revogação do papel sd_n1, o agente perde leitura e escrita pelo GraphQL');

-- -----------------------------------------------------------------------------
select case when ok then 'ok ' else 'not ok ' end || n || ' - ' || label
       || coalesce(' [' || nullif(detail, '') || ']', '')
from gq_result order by n;
select 'RESUMO: ' || count(*) filter (where ok) || '/' || count(*) || ' PASS' from gq_result;

rollback;
