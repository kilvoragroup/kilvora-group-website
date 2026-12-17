-- =============================================================================
-- KILVORA GROUP — PARTNER PORTAL — Delta GraphQL da M8 / KG-B05 (PP05–PP07 + R-G3-05)
-- Complementa os deltas da M5, M6 e M7 só no que a M8 acrescenta: 38 RPCs pb_*, 10 tabelas
-- privadas pb_*, 4 auxiliares privadas, e as regras de MFA obrigatório do parceiro (aal2),
-- permissões (comercial vs admin), segregação preparação/aprovação, isolamento de comissões,
-- formação, demonstrações e suporte, ligações sem Storage e preservação após cessação.
--
-- SÓ numa instância local ISOLADA e descartável com pg_graphql (ex.: kilvora_e2e_gql) e
-- M1–M5 aplicadas. M6, M7 e M8 são aplicadas DENTRO da mesma transacção e tudo termina em
-- ROLLBACK. Nunca na instância principal nem no alojado. Dados exclusivamente sintéticos.
--
-- Execução (bash, na raiz do repositório):
--   ( printf 'begin;\n'; cat supabase/migrations/20261217120000_kg_g2_service_desk.sql \
--       supabase/migrations/20261219120000_kg_g3_partner_portal.sql \
--       supabase/migrations/20261221120000_kg_b05_partner_advanced.sql \
--       e2e-portal-b05/graphql/m8-graphql-delta.sql ) \
--   | docker exec -i supabase_db_kilvora_e2e_gql psql -U postgres -X -tA -q -v ON_ERROR_STOP=1
-- =============================================================================

do $guard$
begin
  if to_regclass('private.pb_commissions') is null
     or not exists (select 1 from pg_extension where extname = 'pg_graphql') then
    raise exception 'Delta GQL M8: exige pg_graphql e a M8 aplicada na mesma transacção';
  end if;
  if exists (select 1 from pg_catalog.pg_stat_activity where datname = current_database()
             and application_name ilike '%Kilvora_Group_Website%') then
    raise exception 'Delta GQL M8: não executar na instância principal';
  end if;
  if exists (select 1 from supabase_migrations.schema_migrations where version in ('20261219120000', '20261221120000')) then
    raise exception 'Delta GQL M8: M7/M8 já registadas nesta instância (usar instância descartável)';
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

-- RPC directa com as claims indicadas (fixtures, como a app pela /rest/v1/rpc).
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

-- Recusa: erro GraphQL com a mensagem neutra (PT404), ou campo/argumento inexistente.
create function pg_temp.refused(p_res jsonb) returns boolean language sql as $fn$
  select p_res ? 'errors' and (p_res::text ilike '%not_found_or_forbidden%'
                               or p_res::text ilike '%Unknown field%'
                               or p_res::text ilike '%Unknown type%');
$fn$;

-- Erro GraphQL com uma razão de domínio concreta.
create function pg_temp.failed(p_res jsonb, p_reason text) returns boolean language sql as $fn$
  select p_res ? 'errors' and p_res::text ilike '%' || p_reason || '%';
$fn$;

create function pg_temp.v(p_key text) returns text language sql volatile as $fn$
  select v from gq_ctx where k = p_key
$fn$;

create function pg_temp.unknown(p_res jsonb) returns boolean language sql as $fn$
  select p_res ? 'errors' and p_res -> 'data' = 'null'::jsonb
     and (p_res::text ilike '%Unknown field%' or p_res::text ilike '%Unknown type%');
$fn$;

-- Funções da M8 (públicas e auxiliares privadas, snake e camel) presentes como campo de
-- Query ou Mutation para o papel indicado.
create function pg_temp.pb_fields(p_role text, p_claims text, p_type text) returns text[]
  language plpgsql as $fn$
declare
  f    text;
  form text;
  out  text[] := '{}';
begin
  for f in select distinct proname::text from pg_proc
           where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
             and proname like 'pb\_%' order by 1 loop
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

create function pg_temp.keep(p_key text, p_res jsonb) returns void language sql as $fn$
  insert into gq_ctx values (p_key, p_res::text)
$fn$;

create function pg_temp.r(p_key text) returns jsonb language sql volatile as $fn$
  select v::jsonb from gq_ctx where k = p_key
$fn$;

create function pg_temp.payload(p_res jsonb, p_field text) returns jsonb language sql as $fn$
  select case when jsonb_typeof(p_res -> 'data' -> p_field) = 'string'
              then (p_res -> 'data' ->> p_field)::jsonb else p_res -> 'data' -> p_field end
$fn$;

create function pg_temp.new_user(p_id uuid, p_email text, p_meta jsonb, p_invited boolean)
  returns void language plpgsql as $fn$
begin
  insert into auth.users (id, email, raw_user_meta_data, invited_at)
    values (p_id, p_email, p_meta, case when p_invited then now() end);
  set constraints all immediate;
  set constraints all deferred;
end
$fn$;

create function pg_temp.ver(p_table text, p_key text) returns integer language plpgsql volatile as $fn$
declare
  v integer;
begin
  execute format('select version from private.%I where id = %L', p_table, pg_temp.v(p_key)) into v;
  return v;
end
$fn$;

-- -----------------------------------------------------------------------------
-- Actores sintéticos (claims como as do JWT do Auth local)
-- -----------------------------------------------------------------------------
\set c_cl   '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"gql-cliente-ao@e2e.example.test"}'
\set c_adm  '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2","email":"gql-adm@e2e.example.test"}'
\set c_adm1 '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal1","email":"gql-adm@e2e.example.test"}'
\set c_com  '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"gql-op1@e2e.example.test"}'
\set c_com1 '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"gql-op1@e2e.example.test"}'
\set c_op   '{"sub":"70000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"gql-op2@e2e.example.test"}'
-- R-G3-05 (M8): o parceiro activo só tem acesso comercial com aal2.
\set c_pa   '{"sub":"70000000-0000-4000-8000-00000000e7a1","role":"authenticated","aal":"aal2","email":"gql-pa@e2e.example.test"}'
\set c_pa1  '{"sub":"70000000-0000-4000-8000-00000000e7a1","role":"authenticated","aal":"aal1","email":"gql-pa@e2e.example.test"}'
\set c_pb   '{"sub":"70000000-0000-4000-8000-00000000e7b1","role":"authenticated","aal":"aal2","email":"gql-pb@e2e.example.test"}'

\set opp_title 'Oportunidade GQL M8 confidencial'

select pg_temp.new_user('70000000-0000-4000-8000-00000000e7a1', 'gql-pa@e2e.example.test',
  '{"company":"Org GQL PA","full_name":"Parceira GQL A"}', false);
select pg_temp.new_user('70000000-0000-4000-8000-00000000e7b1', 'gql-pb@e2e.example.test',
  '{"company":"Org GQL PB","full_name":"Parceiro GQL B"}', false);

-- Comercial: op1 recebe commercial_admin (o admin aal2 também é comercial: segregação c1 ↔ adm).
select pg_temp.as_user(:'c_adm',
  $$select public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Delta GQL M8')::text$$);

-- Parceiros A e B: candidatura, NDA e contrato (segregação), aprovação central.
insert into gq_ctx values ('pa', pg_temp.as_user(:'c_pa',
  $$select public.pt_apply('Parceira GQL A Lda', 'AO', null, null)::text$$));
insert into gq_ctx values ('pb', pg_temp.as_user(:'c_pb',
  $$select public.pt_apply('Parceiro GQL B SA', 'AO', null, null)::text$$));
do $fx$
declare
  p   text;
  ag  text;
  com constant text := '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2"}';
  adm constant text := '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2"}';
begin
  foreach p in array array[pg_temp.v('pa'), pg_temp.v('pb')] loop
    ag := pg_temp.as_user(com, format($$select public.pt_admin_register_agreement(%L, 'nda', 'v1', %L,
            current_date - 1, null)::text$$, p, 'NDA-GQL-' || left(p, 8)));
    perform pg_temp.as_user(adm, format($$select public.pt_admin_decide_agreement(%L, true, true, null)::text$$, ag));
    ag := pg_temp.as_user(com, format($$select public.pt_admin_register_agreement(%L, 'contrato', 'v1', %L,
            current_date - 1, null)::text$$, p, 'CT-GQL-' || left(p, 8)));
    perform pg_temp.as_user(adm, format($$select public.pt_admin_decide_agreement(%L, true, true, null)::text$$, ag));
    perform pg_temp.as_user(com, format($$select public.pt_admin_decide_partner(%L, true, null, null)::text$$, p));
  end loop;
end
$fx$;
insert into gq_ctx values ('price', pg_temp.as_user(:'c_com',
  $$select public.pt_admin_publish_price('hcm_starter', 'AOA', 1000.00)::text$$));
insert into gq_ctx values ('alfa', pg_temp.as_user(:'c_pa',
  $$select public.pt_register_prospect('Empresa GQL Alfa, Lda.', 'AO', '5000-777-111') ->> 'id'$$));
insert into gq_ctx values ('opp', pg_temp.as_user(:'c_pa', format(
  $$select public.pt_create_opportunity(%L, 'hcm', %L, 5000000)::text$$, pg_temp.v('alfa'), :'opp_title')));
select pg_temp.as_user(:'c_pa', format(
  $$select public.pt_set_opportunity_stage(%L, 'qualificada', null, null)::text$$, pg_temp.v('opp')));
insert into gq_ctx values ('prop', pg_temp.as_user(:'c_pa', format(
  $$select public.pt_create_proposal(%L)::text$$, pg_temp.v('opp'))));
select pg_temp.check(
  (select count(*) from private.pt_partners where id in (pg_temp.v('pa')::uuid, pg_temp.v('pb')::uuid)
     and status = 'activo') = 2
  and (select count(*) from private.pt_agreements where status = 'aprovado') = 4
  and pg_temp.v('price') is not null and pg_temp.v('prop') is not null,
  'fixture: dois parceiros activos (NDA e contrato), preço oficial, prospecto, oportunidade e proposta de A');


-- Proposta de A aprovada centralmente → comissão «por apurar» (gatilho da M8).
select pg_temp.as_user(:'c_pa', format($$select public.pt_set_proposal_line(%L, 'hcm_starter', 2, null)::text$$, pg_temp.v('prop')));
select pg_temp.as_user(:'c_pa', format($$select public.pt_submit_proposal(%L, null)::text$$, pg_temp.v('prop')));
select pg_temp.as_user(:'c_com', format($$select public.pt_admin_decide_proposal(%L, true, 'Conforme', null)::text$$, pg_temp.v('prop')));
insert into gq_ctx values ('comm', (select id::text from private.pb_commissions where proposal_id = pg_temp.v('prop')::uuid));

-- -----------------------------------------------------------------------------
-- GQ1 — controlo positivo
-- -----------------------------------------------------------------------------
create function public.zz_gql_probe_m8() returns integer language sql stable as $$ select 42 $$;
revoke all on function public.zz_gql_probe_m8() from public;
grant execute on function public.zz_gql_probe_m8() to authenticated;
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_pa', '{ zz_gql_probe_m8 }') #>> '{data,zz_gql_probe_m8}' = '42'
  or pg_temp.gql('authenticated', :'c_pa', '{ zzGqlProbeM8 }') #>> '{data,zzGqlProbeM8}' = '42',
  'GQ1: controlo — uma função com EXECUTE aparece no GraphQL');
drop function public.zz_gql_probe_m8();

-- -----------------------------------------------------------------------------
-- GQ2–GQ7 — exposição
-- -----------------------------------------------------------------------------
do $gq2$
declare
  cl       constant text := '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1"}';
  q        text[] := pg_temp.pb_fields('authenticated', cl, 'query');
  m        text[] := pg_temp.pb_fields('authenticated', cl, 'mutation');
  pub      text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pb\_%');
  stable_s text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and proname like 'pb\_%' and provolatile <> 'v' and not proretset);
  vol_s    text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and proname like 'pb\_%' and provolatile = 'v' and not proretset);
  helpers  text[] := array(select proname::text from pg_proc where pronamespace = 'private'::regnamespace
                             and proname like 'pb\_%');
begin
  perform pg_temp.check(cardinality(pub) = 38 and cardinality(vol_s) + cardinality(stable_s) = 38,
    'GQ2: inventário — 38 RPCs pb_* escalares (' || cardinality(vol_s) || ' voláteis, '
      || cardinality(stable_s) || ' estáveis)');
  perform pg_temp.check(vol_s @> m and cardinality(m) > 0,
    'GQ3: Mutation só com RPCs pb_* voláteis (' || cardinality(m) || ')', array_to_string(m, ','));
  perform pg_temp.check(stable_s @> q and cardinality(q) > 0,
    'GQ4: Query só com RPCs pb_* estáveis (' || cardinality(q) || ')', array_to_string(q, ','));
  perform pg_temp.check(not (q || m) && helpers,
    'GQ5: nenhuma das ' || cardinality(helpers) || ' auxiliares privadas pb_* no GraphQL');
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
    '{"sub":"70000000-0000-4000-8000-00000000e7a1","role":"authenticated","aal":"aal2"}',
    '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2"}']
  loop
    foreach t in array array['pb_mfa_recoveries', 'pb_rule_sets', 'pb_rule_lines', 'pb_commissions',
                             'pb_materials', 'pb_quiz_questions', 'pb_training', 'pb_demo_envs',
                             'pb_demos', 'pb_support_links'] loop
      r := pg_temp.gql('authenticated', c, '{ ' || t || 'Collection { edges { node { __typename } } } }');
      if not pg_temp.refused(r) then bad := bad || t; end if;
      r := pg_temp.gql('authenticated', c, 'mutation { insertInto' || t || 'Collection(objects: [{}]) { affectedCount } }');
      if not pg_temp.refused(r) then bad := bad || ('insert:' || t); end if;
    end loop;
  end loop;
  perform pg_temp.check(cardinality(bad) = 0,
    'GQ6: as 10 tabelas da M8 não existem no GraphQL (leitura nem escrita; parceiro e admin aal2)',
    array_to_string(bad, ','));
end
$gq6$;

select pg_temp.check(
  cardinality(pg_temp.pb_fields('anon', null, 'query')) = 0
  and cardinality(pg_temp.pb_fields('anon', null, 'mutation')) = 0,
  'GQ7: anon não vê nenhuma RPC da M8 no GraphQL');

-- -----------------------------------------------------------------------------
-- GQ8–GQ10 — R-G3-05: MFA obrigatório do parceiro
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_pa1', '{ pb_my_commissions }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pa1', '{ pt_my_prospects }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pa1',
        'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp')))),
  'GQ8: parceiro activo com aal1 — RPCs pt_* e pb_* recusadas (neutro)');
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_pa1', '{ pb_mfa_status }'), 'pb_mfa_status')
    @> '{"entitled": true, "aal2": false}',
  'GQ9: com aal1 só o estado do MFA (orientação para a verificação TOTP)');
select pg_temp.check(
  jsonb_array_length(pg_temp.payload(pg_temp.gql('authenticated', :'c_pa', '{ pb_my_commissions }'), 'pb_my_commissions')) = 1,
  'GQ10: com aal2 o parceiro lê as suas comissões');

-- -----------------------------------------------------------------------------
-- GQ11–GQ13 — permissões (comercial aal2; MFA de parceiros e ambientes: só admin)
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_com1', 'query { pb_admin_commissions(p_status: "por_apurar") }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_op', 'query { pb_admin_commissions(p_status: "por_apurar") }')),
  'GQ11: comercial sem aal2 e pessoal sem papel comercial não lêem comissões');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_pa',
    'mutation { pb_admin_rule_set_create(p_currency: "AOA", p_notes: "x") }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_cl',
    'mutation { pb_admin_rule_set_create(p_currency: "AOA", p_notes: "x") }')),
  'GQ12: parceiro e cliente não criam regras de comissão');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_com',
    'mutation { pb_admin_demo_env_upsert(p_code: "gql-env", p_name: "Env GQL", p_product: "hcm", p_url: "https://demo.example.org", p_active: true) }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_com', 'query { pb_admin_mfa_recoveries(p_only_open: true) }')),
  'GQ13: o comercial não autoriza ambientes nem vê reposições de MFA (só admin)');

-- -----------------------------------------------------------------------------
-- GQ14–GQ16 — PP05: visibilidade própria e segregação
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_pa', '{ pb_my_commissions }'), 'pb_my_commissions') -> 0 ->> 'amount' is null
  and pg_temp.payload(pg_temp.gql('authenticated', :'c_pa', '{ pb_my_commissions }'), 'pb_my_commissions') -> 0 ->> 'status' = 'por_apurar'
  and jsonb_array_length(pg_temp.payload(pg_temp.gql('authenticated', :'c_pb', '{ pb_my_commissions }'), 'pb_my_commissions')) = 0,
  'GQ14: «por apurar» sem valor; o parceiro B não vê a comissão de A');
select pg_temp.keep('set', pg_temp.payload(pg_temp.gql('authenticated', :'c_com',
  'mutation { pb_admin_rule_set_create(p_currency: "AOA", p_notes: "Regras GQL fictícias") }'), 'pb_admin_rule_set_create'));
-- pg_graphql trata todos os argumentos como NonNull: a regra genérica (produto e serviço NULL)
-- é preparada pela RPC directa (como a app, /rest/v1/rpc); as decisões passam pelo GraphQL.
select pg_temp.as_user(:'c_com', format($$select public.pb_admin_rule_line_add(%L, null, null, 0, 10)::text$$,
  pg_temp.r('set') ->> 'id'));
select pg_temp.check(
  pg_temp.failed(pg_temp.gql('authenticated', :'c_com',
    'mutation($s: UUID!) { pb_admin_rule_set_approve(p_rule_set_id: $s, p_reason: "Auto") }',
    jsonb_build_object('s', pg_temp.r('set') ->> 'id')), 'segregation_required')
  and not pg_temp.gql('authenticated', :'c_adm',
    'mutation($s: UUID!) { pb_admin_rule_set_approve(p_rule_set_id: $s, p_reason: "Conferido") }',
    jsonb_build_object('s', pg_temp.r('set') ->> 'id')) ? 'errors',
  'GQ15: quem prepara as regras não as aprova; outra pessoa (admin aal2) aprova');
select pg_temp.gql('authenticated', :'c_com',
  'mutation($c: UUID!) { pb_admin_commission_calculate(p_id: $c, p_expected_version: 1) }',
  jsonb_build_object('c', pg_temp.v('comm')));
select pg_temp.check(
  pg_temp.failed(pg_temp.gql('authenticated', :'c_com',
    'mutation($c: UUID!) { pb_admin_commission_approve(p_id: $c, p_reason: "Auto", p_expected_version: 2) }',
    jsonb_build_object('c', pg_temp.v('comm'))), 'segregation_required')
  and (select status || '|' || amount::text from private.pb_commissions where id = pg_temp.v('comm')::uuid) = 'apurada|200.00',
  'GQ16: apuramento demonstrativo (10 % de 2000) e quem apurou não aprova');
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_pa', '{ pb_my_commission_terms }'), 'pb_my_commission_terms')
    -> 0 -> 'lines' -> 0 ->> 'rate_pct' = '10.00'
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pa1', '{ pb_my_commission_terms }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_cl', '{ pb_my_commission_terms }'))
  and pg_temp.gql('anon', null, '{ pb_my_commission_terms }') ? 'errors',
  'GQ16b: condições de comissão só para parceiro com contrato e aal2 (aal1, cliente e anon recusados)');

-- -----------------------------------------------------------------------------
-- GQ17–GQ19 — PP06/PP07: ligações sem Storage e isolamento
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.failed(pg_temp.gql('authenticated', :'c_com',
    'mutation { pb_admin_material_create(p_kind: "curso", p_title: "Kit", p_summary: "Resumo", p_url: "https://x.supabase.co/storage/v1/object/public/a.pdf", p_products: [], p_audience: "todos", p_pass_pct: 50) }'),
    'invalid_url'),
  'GQ17: materiais só com ligações externas (Storage recusado; anexos bloqueados)');
select pg_temp.keep('demo', pg_temp.payload(pg_temp.gql('authenticated', :'c_pa',
  'mutation($t: Datetime!, $o: UUID!) { pb_request_demo(p_product: "hcm", p_opportunity_id: $o, p_preferred_at: $t, p_notes: "Demo GQL") }',
  jsonb_build_object('t', now() + interval '7 days', 'o', pg_temp.v('opp'))), 'pb_request_demo'));
select pg_temp.check(
  pg_temp.r('demo') ->> 'status' = 'pedido'
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pb',
    'mutation($d: UUID!) { pb_cancel_demo(p_id: $d, p_reason: "Intromissão", p_expected_version: 1) }',
    jsonb_build_object('d', pg_temp.r('demo') ->> 'id')))
  and jsonb_array_length(pg_temp.payload(pg_temp.gql('authenticated', :'c_pb', '{ pb_my_demos }'), 'pb_my_demos')) = 0,
  'GQ18: pedido de demonstração próprio; B não vê nem cancela o de A');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_cl', '{ pb_my_support }'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_cl', '{ pb_my_demos }')),
  'GQ19: cliente sem parceria não acede ao suporte nem às demonstrações de parceiros');

-- -----------------------------------------------------------------------------
-- GQ20 — cessação: acesso retirado de imediato; histórico preservado
-- -----------------------------------------------------------------------------
select pg_temp.as_user(:'c_com', format($$select public.pt_admin_set_partner_status(%L, 'cessado', 'Fim de parceria GQL', null)::text$$, pg_temp.v('pa')));
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_pa', '{ pb_my_commissions }'))
  and (select count(*) from private.pb_commissions where partner_id = pg_temp.v('pa')::uuid) = 1
  and (select status from private.pb_demos where id = (pg_temp.r('demo') ->> 'id')::uuid) = 'cancelado',
  'GQ20: cessado — sem acesso pelo GraphQL; comissão preservada; demonstração aberta cancelada');

-- -----------------------------------------------------------------------------
select case when ok then 'ok ' else 'not ok ' end || n || ' - ' || label
       || coalesce(' [' || nullif(detail, '') || ']', '')
from gq_result order by n;
select 'RESUMO: ' || count(*) filter (where ok) || '/' || count(*) || ' PASS' from gq_result;

rollback;
