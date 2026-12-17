-- =============================================================================
-- KILVORA GROUP — PARTNER PORTAL — Delta GraphQL da M7 / KG-B04 (G3.INT)
-- Complementa o portão GQL da A6 e os deltas da M5 e da M6 só no que a M7 acrescenta:
-- RPCs pt_* e admin_set_team_active, 9 tabelas privadas pt_* e team_status_changes, e as
-- regras de MFA, permissões, isolamento parceiro/parceiro e parceiro/cliente, conflitos de
-- carteira, revogação (cessação) e integridade dos preços oficiais.
--
-- SÓ numa instância local ISOLADA e descartável com pg_graphql (ex.: kilvora_e2e_gql) e
-- M1–M5 aplicadas. A M6 e a M7 são aplicadas DENTRO da mesma transacção e tudo termina em
-- ROLLBACK: a instância fica exactamente como estava. Nunca na instância principal nem no
-- alojado. Dados exclusivamente sintéticos. Todas as consultas passam por
-- graphql_public.graphql (a entrada de /graphql/v1) com o papel e as claims de cada actor.
--
-- Execução (bash, na raiz do repositório):
--   ( printf 'begin;\n'; cat supabase/migrations/20261217120000_kg_g2_service_desk.sql \
--       supabase/migrations/20261219120000_kg_g3_partner_portal.sql \
--       e2e-portal-g3/graphql/m7-graphql-delta.sql ) \
--   | docker exec -i supabase_db_kilvora_e2e_gql psql -U postgres -X -tA -q -v ON_ERROR_STOP=1
-- Resultado: linhas «ok N - …» / «not ok N - …» e um resumo final.
-- =============================================================================

do $guard$
begin
  if to_regclass('private.pt_partners') is null
     or not exists (select 1 from pg_extension where extname = 'pg_graphql') then
    raise exception 'Delta GQL M7: exige pg_graphql e a M7 aplicada na mesma transacção';
  end if;
  if exists (select 1 from pg_catalog.pg_stat_activity where datname = current_database()
             and application_name ilike '%Kilvora_Group_Website%') then
    raise exception 'Delta GQL M7: não executar na instância principal';
  end if;
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261219120000') then
    raise exception 'Delta GQL M7: a M7 já está registada nesta instância (usar instância descartável)';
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

-- Funções da M7 (públicas e auxiliares privadas, snake e camel) presentes como campo de
-- Query ou Mutation para o papel indicado.
create function pg_temp.pt_fields(p_role text, p_claims text, p_type text) returns text[]
  language plpgsql as $fn$
declare
  f    text;
  form text;
  out  text[] := '{}';
begin
  for f in select distinct proname::text from pg_proc
           where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
             and (proname like 'pt\_%' or proname = 'admin_set_team_active') order by 1 loop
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
\set c_pa   '{"sub":"70000000-0000-4000-8000-00000000e7a1","role":"authenticated","aal":"aal1","email":"gql-pa@e2e.example.test"}'
\set c_pb   '{"sub":"70000000-0000-4000-8000-00000000e7b1","role":"authenticated","aal":"aal1","email":"gql-pb@e2e.example.test"}'

\set opp_title 'Oportunidade GQL M7 confidencial'

select pg_temp.new_user('70000000-0000-4000-8000-00000000e7a1', 'gql-pa@e2e.example.test',
  '{"company":"Org GQL PA","full_name":"Parceira GQL A"}', false);
select pg_temp.new_user('70000000-0000-4000-8000-00000000e7b1', 'gql-pb@e2e.example.test',
  '{"company":"Org GQL PB","full_name":"Parceiro GQL B"}', false);

-- Comercial: op1 recebe commercial_admin (o admin aal2 também é comercial: segregação c1 ↔ adm).
select pg_temp.as_user(:'c_adm',
  $$select public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Delta GQL M7')::text$$);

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

-- -----------------------------------------------------------------------------
-- GQ1 — controlo positivo
-- -----------------------------------------------------------------------------
create function public.zz_gql_probe_m7() returns integer language sql stable as $$ select 42 $$;
revoke all on function public.zz_gql_probe_m7() from public;
grant execute on function public.zz_gql_probe_m7() to authenticated;
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_pa', '{ zz_gql_probe_m7 }') #>> '{data,zz_gql_probe_m7}' = '42'
  or pg_temp.gql('authenticated', :'c_pa', '{ zzGqlProbeM7 }') #>> '{data,zzGqlProbeM7}' = '42',
  'GQ1: controlo — uma função com EXECUTE aparece no GraphQL');
drop function public.zz_gql_probe_m7();

-- -----------------------------------------------------------------------------
-- GQ2–GQ7 — exposição: RPCs, tabelas privadas, auxiliares, anon
-- -----------------------------------------------------------------------------
do $gq2$
declare
  cl       constant text := '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1"}';
  q        text[] := pg_temp.pt_fields('authenticated', cl, 'query');
  m        text[] := pg_temp.pt_fields('authenticated', cl, 'mutation');
  pub      text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and (proname like 'pt\_%' or proname = 'admin_set_team_active'));
  stable_s text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and (proname like 'pt\_%' or proname = 'admin_set_team_active')
                             and provolatile <> 'v' and not proretset);
  vol_s    text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and (proname like 'pt\_%' or proname = 'admin_set_team_active')
                             and provolatile = 'v' and not proretset);
  setof_s  text[] := array(select proname::text from pg_proc where pronamespace = 'public'::regnamespace
                             and proname like 'pt\_%' and proretset);
  helpers  text[] := array(select proname::text from pg_proc where pronamespace = 'private'::regnamespace
                             and proname like 'pt\_%');
begin
  perform pg_temp.check(cardinality(pub) = 30,
    'GQ2: inventário — 29 RPCs pt_* + admin_set_team_active (' || cardinality(vol_s) || ' voláteis escalares, '
      || cardinality(stable_s) || ' estáveis escalares, ' || cardinality(setof_s) || ' TABLE)');
  perform pg_temp.check(vol_s @> m and cardinality(m) > 0,
    'GQ3: Mutation só com RPCs voláteis escalares (' || cardinality(m) || ')', array_to_string(m, ','));
  perform pg_temp.check(stable_s @> q and cardinality(q) > 0,
    'GQ4: Query só com RPCs estáveis escalares (' || cardinality(q) || '); nenhuma RPC TABLE',
    array_to_string(q, ','));
  perform pg_temp.check(not (q || m) && helpers and not (q || m) && setof_s,
    'GQ5: nenhuma das ' || cardinality(helpers) || ' auxiliares privadas nem das '
      || cardinality(setof_s) || ' RPCs TABLE (pt_price_list incluída) no GraphQL');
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
    '{"sub":"70000000-0000-4000-8000-00000000e7a1","role":"authenticated","aal":"aal1"}',
    '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2"}']
  loop
    foreach t in array array['pt_partners', 'pt_agreements', 'pt_prospects', 'pt_conflicts',
                             'pt_opportunities', 'pt_price_list', 'pt_proposals', 'pt_proposal_lines',
                             'pt_events', 'team_status_changes'] loop
      r := pg_temp.gql('authenticated', c, '{ ' || t || 'Collection { edges { node { __typename } } } }');
      if not pg_temp.refused(r) then bad := bad || t; end if;
      r := pg_temp.gql('authenticated', c, 'mutation { insertInto' || t || 'Collection(objects: [{}]) { affectedCount } }');
      if not pg_temp.refused(r) then bad := bad || ('insert:' || t); end if;
    end loop;
  end loop;
  perform pg_temp.check(cardinality(bad) = 0,
    'GQ6: as 10 tabelas da M7 não existem no GraphQL (leitura nem escrita; parceiro e admin aal2)',
    array_to_string(bad, ','));
end
$gq6$;

select pg_temp.check(
  cardinality(pg_temp.pt_fields('anon', null, 'query')) = 0
  and cardinality(pg_temp.pt_fields('anon', null, 'mutation')) = 0,
  'GQ7: anon não vê nenhuma RPC da M7 no GraphQL');

-- -----------------------------------------------------------------------------
-- GQ8–GQ11 — MFA e permissões
-- -----------------------------------------------------------------------------
select pg_temp.keep('gq8', pg_temp.gql('authenticated', :'c_com1',
  'mutation($p: UUID!, $v: Int!) { pt_admin_set_partner_status(p_id: $p, p_to: "suspenso", p_reason: "aal1", p_expected_version: $v) }',
  jsonb_build_object('p', pg_temp.v('pa'), 'v', pg_temp.ver('pt_partners', 'pa'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq8'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_com1',
    'query($p: UUID!) { pt_admin_partner(p_id: $p) }', jsonb_build_object('p', pg_temp.v('pa'))))
  and (select status from private.pt_partners where id = pg_temp.v('pa')::uuid) = 'activo',
  'GQ8: comercial com aal1 recusado no GraphQL (Query e Mutation), sem efeito');
select pg_temp.keep('gq9', pg_temp.gql('authenticated', :'c_op',
  'mutation { pt_admin_publish_price(p_service_code: "hcm_starter", p_currency: "AOA", p_unit_price: "1") }'));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq9'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_op',
    'query($p: UUID!) { pt_admin_partner(p_id: $p) }', jsonb_build_object('p', pg_temp.v('pa'))))
  and (select count(*) from private.pt_price_list where service_code = 'hcm_starter') = 1,
  'GQ9: pessoal aal2 sem papel comercial não lê parceiros nem publica preços');
select pg_temp.keep('gq10', pg_temp.gql('authenticated', :'c_pa',
  'mutation($p: UUID!) { pt_admin_decide_proposal(p_id: $p, p_approve: true, p_reason: "auto", p_expected_version: 1) }',
  jsonb_build_object('p', pg_temp.v('prop'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq10'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pa',
    'query($p: UUID!) { pt_admin_partner(p_id: $p) }', jsonb_build_object('p', pg_temp.v('pa'))))
  and (select status from private.pt_proposals where id = pg_temp.v('prop')::uuid) = 'rascunho',
  'GQ10: o parceiro não usa funções de administração comercial pelo GraphQL');
select pg_temp.keep('gq11', pg_temp.gql('authenticated', :'c_cl',
  'mutation { pt_register_prospect(p_company_name: "Intrusão Cliente", p_country: "AO", p_tax_id: "5000999888") }'));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq11'))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_cl',
    'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp'))))
  and not exists (select 1 from private.pt_prospects where company_name = 'Intrusão Cliente'),
  'GQ11: cliente que não é parceiro não usa o Partner Portal pelo GraphQL (parceiro/cliente)');

-- -----------------------------------------------------------------------------
-- GQ12–GQ14 — paridade positiva e isolamento parceiro/parceiro
-- -----------------------------------------------------------------------------
select pg_temp.check(
  pg_temp.payload(pg_temp.gql('authenticated', :'c_pa',
    'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp'))),
    'pt_opportunity')::text like '%' || :'opp_title' || '%',
  'GQ12: o parceiro A lê a sua oportunidade pelo GraphQL');
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_pb',
    'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp'))))
  and pg_temp.refused(pg_temp.gql('authenticated', :'c_pb',
    'query($p: UUID!) { pt_proposal(p_id: $p) }', jsonb_build_object('p', pg_temp.v('prop'))))
  and pg_temp.gql('authenticated', :'c_pb',
    'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp')))::text
    not like '%' || :'opp_title' || '%',
  'GQ13: o parceiro B não lê a oportunidade nem a proposta de A (recusa neutra, sem fuga)');
select pg_temp.keep('gq14a', pg_temp.gql('authenticated', :'c_pb',
  'mutation($o: UUID!) { pt_set_opportunity_stage(p_id: $o, p_to: "perdida", p_reason: "intrusão", p_expected_version: 1) }',
  jsonb_build_object('o', pg_temp.v('opp'))));
select pg_temp.keep('gq14b', pg_temp.gql('authenticated', :'c_pb',
  'mutation($p: UUID!) { pt_set_proposal_line(p_proposal_id: $p, p_service_code: "hcm_starter", p_quantity: 1, p_expected_version: 1) }',
  jsonb_build_object('p', pg_temp.v('prop'))));
select pg_temp.keep('gq14c', pg_temp.gql('authenticated', :'c_pb',
  'mutation($a: UUID!) { pt_create_opportunity(p_prospect_id: $a, p_product: "hcm", p_title: "Intrusão B", p_estimated_value: "1000") }',
  jsonb_build_object('a', pg_temp.v('alfa'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq14a')) and pg_temp.refused(pg_temp.r('gq14b'))
  and pg_temp.refused(pg_temp.r('gq14c'))
  and (select stage from private.pt_opportunities where id = pg_temp.v('opp')::uuid) <> 'perdida'
  and not exists (select 1 from private.pt_proposal_lines where proposal_id = pg_temp.v('prop')::uuid)
  and not exists (select 1 from private.pt_opportunities where title = 'Intrusão B'),
  'GQ14: o parceiro B não altera a oportunidade, a proposta nem a carteira de A (sem efeito)');

-- -----------------------------------------------------------------------------
-- GQ15–GQ16 — conflitos de carteira
-- -----------------------------------------------------------------------------
select pg_temp.keep('gq15', pg_temp.gql('authenticated', :'c_pb',
  'mutation { pt_register_prospect(p_company_name: "EMPRESA GQL ALFA LDA", p_country: "AO", p_tax_id: "5000777111") }'));
select pg_temp.check(
  pg_temp.payload(pg_temp.r('gq15'), 'pt_register_prospect') ->> 'result' = 'conflito'
  and pg_temp.r('gq15')::text not like '%' || pg_temp.v('pa') || '%'
  and pg_temp.r('gq15')::text not like '%Parceira GQL A%'
  and (select count(*) from private.pt_conflicts where claimant_partner_id = pg_temp.v('pb')::uuid
         and status = 'aberto') = 1
  and (select partner_id from private.pt_prospects where id = pg_temp.v('alfa')::uuid) = pg_temp.v('pa')::uuid,
  'GQ15: duplicado pelo GraphQL gera conflito sem revelar o detentor nem mudar a carteira');
insert into gq_ctx select 'conf', id::text from private.pt_conflicts
  where claimant_partner_id = pg_temp.v('pb')::uuid and status = 'aberto';
select pg_temp.keep('gq16a', pg_temp.gql('authenticated', :'c_pb',
  'mutation($c: UUID!) { pt_admin_resolve_conflict(p_id: $c, p_decision: "transferido", p_reason: "auto") }',
  jsonb_build_object('c', pg_temp.v('conf'))));
select pg_temp.keep('gq16b', pg_temp.gql('authenticated', :'c_com',
  'mutation($c: UUID!) { pt_admin_resolve_conflict(p_id: $c, p_decision: "mantido", p_reason: "Registado primeiro por A") }',
  jsonb_build_object('c', pg_temp.v('conf'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq16a'))
  and not (pg_temp.r('gq16b') ? 'errors')
  and (select status from private.pt_conflicts where id = pg_temp.v('conf')::uuid) = 'mantido'
  and (select partner_id from private.pt_prospects where id = pg_temp.v('alfa')::uuid) = pg_temp.v('pa')::uuid,
  'GQ16: só o comercial aal2 resolve o conflito pelo GraphQL (mantido com o detentor)');

-- -----------------------------------------------------------------------------
-- GQ17–GQ19 — integridade dos preços oficiais
-- -----------------------------------------------------------------------------
select pg_temp.keep('gq17a', pg_temp.gql('authenticated', :'c_pa',
  'mutation($p: UUID!) { pt_set_proposal_line(p_proposal_id: $p, p_service_code: "hcm_starter", p_quantity: 3, p_unit_price: "1", p_expected_version: 1) }',
  jsonb_build_object('p', pg_temp.v('prop'))));
select pg_temp.keep('gq17b', pg_temp.gql('authenticated', :'c_pa',
  'mutation { pt_admin_publish_price(p_service_code: "hcm_starter", p_currency: "AOA", p_unit_price: "1") }'));
select pg_temp.check(
  pg_temp.r('gq17a') ? 'errors' and pg_temp.refused(pg_temp.r('gq17b'))
  and not exists (select 1 from private.pt_proposal_lines where proposal_id = pg_temp.v('prop')::uuid)
  and (select count(*) from private.pt_price_list where service_code = 'hcm_starter') = 1,
  'GQ17: o parceiro não indica nem publica preços pelo GraphQL (argumento inexistente, recusa)');
select pg_temp.keep('gq18', pg_temp.gql('authenticated', :'c_pa',
  'mutation($p: UUID!, $v: Int!) { pt_set_proposal_line(p_proposal_id: $p, p_service_code: "hcm_starter", p_quantity: 3, p_expected_version: $v) }',
  jsonb_build_object('p', pg_temp.v('prop'), 'v', pg_temp.ver('pt_proposals', 'prop'))));
select pg_temp.check(
  not (pg_temp.r('gq18') ? 'errors')
  and (select unit_price = 1000.00 and quantity = 3 from private.pt_proposal_lines
       where proposal_id = pg_temp.v('prop')::uuid and service_code = 'hcm_starter'),
  'GQ18: a linha criada pelo GraphQL usa o preço oficial em vigor');
select pg_temp.keep('gq19a', pg_temp.gql('authenticated', :'c_com',
  'mutation { pt_admin_publish_price(p_service_code: "hcm_starter", p_currency: "AOA", p_unit_price: "1200") }'));
select pg_temp.keep('gq19b', pg_temp.gql('authenticated', :'c_pa',
  'mutation($p: UUID!, $v: Int!) { pt_submit_proposal(p_id: $p, p_expected_version: $v) }',
  jsonb_build_object('p', pg_temp.v('prop'), 'v', pg_temp.ver('pt_proposals', 'prop'))));
select pg_temp.check(
  not (pg_temp.r('gq19a') ? 'errors')
  and pg_temp.failed(pg_temp.r('gq19b'), 'price_outdated')
  and (select unit_price from private.pt_price_list where id = pg_temp.v('price')::uuid) = 1000.00
  and (select status from private.pt_proposals where id = pg_temp.v('prop')::uuid) = 'rascunho',
  'GQ19: nova versão de preço não altera a anterior; submissão com preço substituído recusada');

-- -----------------------------------------------------------------------------
-- GQ20–GQ21 — revogação: cessação retira o acesso de imediato; histórico preservado
-- -----------------------------------------------------------------------------
select pg_temp.keep('gq20', pg_temp.gql('authenticated', :'c_com',
  'mutation($p: UUID!, $v: Int!) { pt_admin_set_partner_status(p_id: $p, p_to: "cessado", p_reason: "Fim da parceria GQL", p_expected_version: $v) }',
  jsonb_build_object('p', pg_temp.v('pa'), 'v', pg_temp.ver('pt_partners', 'pa'))));
select pg_temp.check(
  not (pg_temp.r('gq20') ? 'errors')
  and (select status from private.pt_partners where id = pg_temp.v('pa')::uuid) = 'cessado'
  and not exists (select 1 from private.role_assignments where user_id = '70000000-0000-4000-8000-00000000e7a1'
                    and role_code = 'partner' and revoked_at is null)
  and not exists (select 1 from private.pt_agreements where partner_id = pg_temp.v('pa')::uuid
                    and kind = 'contrato' and status = 'aprovado'),
  'GQ20: cessação pelo GraphQL revoga o papel partner e o contrato');
select pg_temp.keep('gq21', pg_temp.gql('authenticated', :'c_pa',
  'mutation { pt_register_prospect(p_company_name: "Após cessação", p_country: "AO", p_tax_id: "5000999777") }'));
select pg_temp.check(
  pg_temp.refused(pg_temp.gql('authenticated', :'c_pa',
    'query($o: UUID!) { pt_opportunity(p_id: $o) }', jsonb_build_object('o', pg_temp.v('opp'))))
  and pg_temp.refused(pg_temp.r('gq21'))
  and not exists (select 1 from private.pt_prospects where company_name = 'Após cessação')
  and exists (select 1 from private.pt_opportunities where id = pg_temp.v('opp')::uuid)
  and exists (select 1 from private.pt_events where partner_id = pg_temp.v('pa')::uuid),
  'GQ21: o parceiro cessado perde leitura e escrita pelo GraphQL; histórico preservado');

-- -----------------------------------------------------------------------------
-- GQ22–GQ23 — R-G3-01: activação de equipas (só admin aal2, dependências, motivo)
-- -----------------------------------------------------------------------------
insert into gq_ctx values ('team', pg_temp.as_user(:'c_adm',
  $$select public.admin_create_team('gql-pt-m7', 'Equipa GQL M7', 'hcm')::text$$));
select pg_temp.keep('gq22a', pg_temp.gql('authenticated', :'c_adm1',
  'mutation($t: UUID!) { admin_set_team_active(p_team_id: $t, p_active: false, p_reason: "aal1") }',
  jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.keep('gq22b', pg_temp.gql('authenticated', :'c_com',
  'mutation($t: UUID!) { admin_set_team_active(p_team_id: $t, p_active: false, p_reason: "comercial") }',
  jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.check(
  pg_temp.refused(pg_temp.r('gq22a')) and pg_temp.refused(pg_temp.r('gq22b'))
  and (select active from private.teams where id = pg_temp.v('team')::uuid),
  'GQ22: admin aal1 e comercial não desactivam equipas pelo GraphQL');
select pg_temp.as_user(:'c_adm', format(
  $$select public.admin_set_team_member(%L, '70000000-0000-4000-8000-0000000000c2', true)::text$$, pg_temp.v('team')));
select pg_temp.keep('gq23a', pg_temp.gql('authenticated', :'c_adm',
  'mutation($t: UUID!) { admin_set_team_active(p_team_id: $t, p_active: false, p_reason: "Extinção") }',
  jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.as_user(:'c_adm', format(
  $$select public.admin_set_team_member(%L, '70000000-0000-4000-8000-0000000000c2', false)::text$$, pg_temp.v('team')));
select pg_temp.keep('gq23b', pg_temp.gql('authenticated', :'c_adm',
  'mutation($t: UUID!) { admin_set_team_active(p_team_id: $t, p_active: false, p_reason: "  ") }',
  jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.keep('gq23c', pg_temp.gql('authenticated', :'c_adm',
  'mutation($t: UUID!) { admin_set_team_active(p_team_id: $t, p_active: false, p_reason: "Extinção controlada") }',
  jsonb_build_object('t', pg_temp.v('team'))));
select pg_temp.check(
  pg_temp.failed(pg_temp.r('gq23a'), 'team_has_members')
  and pg_temp.failed(pg_temp.r('gq23b'), 'invalid_reason')
  and not (pg_temp.r('gq23c') ? 'errors')
  and not (select active from private.teams where id = pg_temp.v('team')::uuid)
  and exists (select 1 from private.team_status_changes where team_id = pg_temp.v('team')::uuid),
  'GQ23: admin aal2 — dependências e motivo verificados; desactivação registada no histórico');

-- -----------------------------------------------------------------------------
select case when ok then 'ok ' else 'not ok ' end || n || ' - ' || label
       || coalesce(' [' || nullif(detail, '') || ']', '')
from gq_result order by n;
select 'RESUMO: ' || count(*) filter (where ok) || '/' || count(*) || ' PASS' from gq_result;

rollback;
