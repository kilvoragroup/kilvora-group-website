-- =============================================================================
-- KILVORA GROUP — MY KILVORA — Delta GraphQL da M5 / KG-G1 (G1.R)
-- Complementa o portão GQL G1–G8 da A6 (documentacao/engenharia/portal-m3-app.md §9.8)
-- só no que a M5 acrescenta: 32 RPCs, 10 tabelas privadas, colunas novas em
-- account_members e a regra de visibilidade de pedidos do membro.
--
-- SÓ numa instância local ISOLADA e descartável com pg_graphql (ex.: kilvora_e2e_gql) e
-- M1–M5 aplicadas. Nunca na instância principal nem no Supabase alojado.
-- Dados exclusivamente sintéticos, criados e descartados numa única transacção (ROLLBACK).
-- Todas as consultas passam por graphql_public.graphql (a entrada de /graphql/v1) com o
-- papel e as claims de cada actor.
--
-- Execução (bash):
--   docker exec -i supabase_db_kilvora_e2e_gql psql -U postgres -X -tA -v ON_ERROR_STOP=1 \
--     < e2e-portal-g1/graphql/m5-graphql-delta.sql
-- Resultado: linhas «ok N - …» / «not ok N - …» e um resumo final.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if to_regclass('private.account_invitations') is null
     or not exists (select 1 from pg_extension where extname = 'pg_graphql') then
    raise exception 'Delta GQL: exige pg_graphql e a M5 aplicada';
  end if;
  if exists (select 1 from pg_catalog.pg_stat_activity where datname = current_database()
             and application_name ilike '%Kilvora_Group_Website%') then
    raise exception 'Delta GQL: não executar na instância principal';
  end if;
end
$guard$;

create temp table gq_result (n serial, ok boolean, label text, detail text);
grant all on gq_result to public;
grant all on sequence gq_result_n_seq to public;
create temp table gq_ctx (k text primary key, v text);
grant all on gq_ctx to public;

-- Resposta GraphQL com o papel/claims indicados (a mesma entrada que /graphql/v1).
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

create function pg_temp.check(p_ok boolean, p_label text, p_detail text default null)
  returns void language sql as $fn$
  insert into gq_result (ok, label, detail) values (coalesce(p_ok, false), p_label, p_detail);
$fn$;

-- Campo (ou tipo) inexistente para o papel (o pg_graphql só expõe o que o papel pode usar).
create function pg_temp.unknown(p_res jsonb) returns boolean language sql as $fn$
  select p_res ? 'errors' and p_res -> 'data' = 'null'::jsonb
     and (p_res::text ilike '%Unknown field%' or p_res::text ilike '%Unknown type%');
$fn$;

create function pg_temp.camel(p text) returns text language sql immutable as $fn$
  select lower(left(x, 1)) || substr(x, 2)
  from (select replace(initcap(replace(p, '_', ' ')), ' ', '') as x) s;
$fn$;

-- -----------------------------------------------------------------------------
-- Actores sintéticos (as claims são as do JWT emitido pelo Auth local)
-- -----------------------------------------------------------------------------
\set c_ao   '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"gql-ao@e2e.example.test"}'
\set c_br   '{"sub":"70000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"gql-br@e2e.example.test"}'
\set c_mem  '{"sub":"70000000-0000-4000-8000-0000000000e9","role":"authenticated","aal":"aal1","email":"gql-g1-mem@e2e.example.test"}'
\set c_adm  '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2","email":"gql-adm@e2e.example.test"}'
\set c_adm1 '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal1","email":"gql-adm@e2e.example.test"}'

insert into auth.users (id, email, raw_user_meta_data)
  values ('70000000-0000-4000-8000-0000000000e9', 'gql-g1-mem@e2e.example.test', '{"company":"Membro G1"}');
set constraints all immediate;
set constraints all deferred;

insert into gq_ctx select 'org_ao', account_id::text from public.account_members
  where user_id = '70000000-0000-4000-8000-0000000000a1' and member_role = 'titular';
insert into gq_ctx select 't_ao', id::text from public.tickets
  where requester_id = '70000000-0000-4000-8000-0000000000a1' order by created_at limit 1;
select pg_temp.check((select count(*) = 2 from gq_ctx), 'fixture: organização e pedido do cliente AO (A6)');

-- O titular AO convida; o membro aceita e cria um pedido próprio (tudo por RPC, como a app).
select set_config('request.jwt.claims', :'c_ao', true);
set local role authenticated;
insert into gq_ctx values ('inv', public.invite_account_member(
  (select v from gq_ctx where k = 'org_ao')::uuid, 'gql-g1-mem@e2e.example.test')::text);
reset role;
select set_config('request.jwt.claims', :'c_mem', true);
set local role authenticated;
select public.accept_account_invitation((select v from gq_ctx where k = 'inv')::uuid) is not null as accepted;
insert into gq_ctx values ('t_mem', public.create_account_ticket(
  (select v from gq_ctx where k = 'org_ao')::uuid, 'pedido_generico', 'Pedido do membro G1',
  'Pedido sintético do membro para o delta GraphQL.') ->> 'id');
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.check((select count(*) = 4 from gq_ctx), 'fixture: membro activo com um pedido próprio');

-- -----------------------------------------------------------------------------
-- GQ1 — controlo positivo: o pg_graphql expõe funções a quem tem EXECUTE
-- (sem isto, a ausência das RPCs da M5 não provaria nada).
-- -----------------------------------------------------------------------------
create function public.zz_gql_probe() returns integer language sql stable as $$ select 42 $$;
revoke all on function public.zz_gql_probe() from public;
grant execute on function public.zz_gql_probe() to authenticated;
select pg_temp.check(pg_temp.gql('authenticated', :'c_ao', '{ zz_gql_probe }') #>> '{data,zz_gql_probe}' = '42'
                     or pg_temp.gql('authenticated', :'c_ao', '{ zzGqlProbe }') #>> '{data,zzGqlProbe}' = '42',
  'GQ1: controlo — uma função com EXECUTE para authenticated aparece no GraphQL');
drop function public.zz_gql_probe();

-- -----------------------------------------------------------------------------
-- GQ2 — Query: nenhuma RPC da M5 nem auxiliar privada é campo de consulta.
-- Mutation: o pg_graphql publica as funções VOLÁTEIS com retorno escalar e EXECUTE para
-- authenticated (já acontecia com as RPCs da M2, p. ex. add_ticket_message). É a MESMA função
-- que /rest/v1/rpc, com as mesmas guardas: paridade verificada em GQ2b–GQ2e.
-- -----------------------------------------------------------------------------
do $gq2$
declare
  f      text;
  form   text;
  r      jsonb;
  bad    text[] := '{}';
  muts   text[] := '{}';
  claims text := '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"gql-ao@e2e.example.test"}';
  rpcs   text[] := array[
    'create_organization', 'my_organizations', 'account_members_overview', 'account_invitations_overview',
    'invite_account_member', 'revoke_account_invitation', 'my_account_invitations',
    'accept_account_invitation', 'decline_account_invitation', 'remove_account_member',
    'set_member_ticket_access', 'create_account_ticket', 'service_catalog_list',
    'account_subscriptions_list', 'request_capacity_increase', 'account_capacity_requests',
    'account_documents_list', 'my_notifications', 'mark_notifications_read', 'role_catalog_list',
    'admin_create_team', 'admin_set_team_member', 'admin_grant_role_assignment',
    'admin_revoke_role_assignment', 'admin_teams_overview', 'admin_staff_directory',
    'admin_role_assignments_list', 'admin_upsert_subscription', 'admin_capacity_requests',
    'admin_decide_capacity_request', 'admin_register_document', 'admin_withdraw_document'];
  helpers text[] := array['can_view_account_ticket', 'can_view_ticket', 'has_role', 'jwt_email', 'require_client'];
begin
  foreach f in array rpcs || helpers loop
    foreach form in array array[f, pg_temp.camel(f)] loop
      r := pg_temp.gql('authenticated', claims, 'query { ' || form || ' }');
      if not pg_temp.unknown(r) then bad := bad || ('query:' || form); end if;
    end loop;
    r := pg_temp.gql('authenticated', claims, 'mutation { ' || f || ' }');
    if not pg_temp.unknown(r) then
      if f = any (helpers) then bad := bad || ('mutation:' || f); else muts := muts || f; end if;
    end if;
    r := pg_temp.gql('authenticated', claims, 'mutation { ' || pg_temp.camel(f) || ' }');
    if not pg_temp.unknown(r) then bad := bad || ('mutation:' || pg_temp.camel(f)); end if;
  end loop;
  perform pg_temp.check(cardinality(bad) = 0,
    'GQ2: nenhuma RPC da M5 nem auxiliar como campo de Query; auxiliares nunca em Mutation (148 sondas)',
    array_to_string(bad, ','));
  -- Só RPCs voláteis de retorno escalar podem aparecer como Mutation (inventário registado).
  perform pg_temp.check(
    not exists (select 1 from unnest(muts) m
                join pg_proc p on p.proname = m and p.pronamespace = 'public'::regnamespace
                where p.provolatile <> 'v' or p.proretset),
    'GQ2a: Mutation só com RPCs voláteis de retorno escalar (' || cardinality(muts) || ' de 32)',
    array_to_string(muts, ','));
end
$gq2$;

-- Paridade das mutações com /rest/v1/rpc (mesmas guardas, mesma recusa neutra).
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_br',
    'mutation($a: UUID!, $u: UUID!) { set_member_ticket_access(p_account_id: $a, p_user_id: $u, p_allowed: true) }',
    jsonb_build_object('a', (select v from gq_ctx where k = 'org_ao'), 'u', '70000000-0000-4000-8000-0000000000e9'))::text
    like '%not_found_or_forbidden%',
  'GQ2b: outra organização não autoriza membros pelo GraphQL');
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_mem',
    'mutation($a: UUID!, $u: UUID!) { set_member_ticket_access(p_account_id: $a, p_user_id: $u, p_allowed: true) }',
    jsonb_build_object('a', (select v from gq_ctx where k = 'org_ao'), 'u', '70000000-0000-4000-8000-0000000000e9'))::text
    like '%not_found_or_forbidden%'
  and not (select can_view_all_tickets from public.account_members
           where user_id = '70000000-0000-4000-8000-0000000000e9'
             and account_id = (select v from gq_ctx where k = 'org_ao')::uuid),
  'GQ2c: o membro não se autoriza pelo GraphQL (estado inalterado)');
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_ao',
    'mutation($a: UUID!) { admin_register_document(p_account_id: $a, p_title: "X", p_category: "outro", p_visibility: "organizacao") }',
    jsonb_build_object('a', (select v from gq_ctx where k = 'org_ao')))::text like '%not_found_or_forbidden%',
  'GQ2d: o cliente não usa RPCs de administração pelo GraphQL');
select pg_temp.check(
  pg_temp.gql('authenticated', :'c_adm1',
    'mutation { admin_create_team(p_code: "gql_t", p_name: "Equipa GQL", p_product: "hcm") }')::text
    like '%not_found_or_forbidden%'
  and not exists (select 1 from private.teams where code = 'gql_t'),
  'GQ2e: admin com aal1 não administra pelo GraphQL');

-- -----------------------------------------------------------------------------
-- GQ3 — tabelas privadas da M5 e colunas novas de account_members não expostas
-- -----------------------------------------------------------------------------
do $gq3$
declare
  t      text;
  r      jsonb;
  bad    text[] := '{}';
  claims text;
begin
  foreach claims in array array[
    '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"gql-ao@e2e.example.test"}',
    '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2","email":"gql-adm@e2e.example.test"}']
  loop
    foreach t in array array['account_invitations', 'role_catalog', 'teams', 'team_members',
                             'role_assignments', 'service_catalog', 'account_subscriptions',
                             'capacity_requests', 'account_documents', 'notification_reads'] loop
      r := pg_temp.gql('authenticated', claims, '{ ' || t || 'Collection { edges { node { __typename } } } }');
      if not pg_temp.unknown(r) then bad := bad || t; end if;
      r := pg_temp.gql('authenticated', claims, '{ ' || pg_temp.camel(t) || 'Collection { edges { node { __typename } } } }');
      if not pg_temp.unknown(r) then bad := bad || pg_temp.camel(t); end if;
    end loop;
  end loop;
  perform pg_temp.check(cardinality(bad) = 0,
    'GQ3: as 10 tabelas privadas da M5 não existem no GraphQL (cliente e admin aal2)', array_to_string(bad, ','));
end
$gq3$;

-- account_members tem SELECT de tabela para authenticated desde a M3 (todas as colunas, por
-- desenho), com RLS «só as próprias linhas; admin todas». As colunas novas seguem essa regra.
select pg_temp.check(
  (select string_agg(e #>> '{node,user_id}', ',')
   from jsonb_array_elements(pg_temp.gql('authenticated', :'c_ao',
     '{ account_membersCollection { edges { node { user_id can_view_all_tickets } } } }')
     #> '{data,account_membersCollection,edges}') e) = '70000000-0000-4000-8000-0000000000a1',
  'GQ4: o titular só vê a própria associação (não as autorizações dos membros)');
select pg_temp.check(
  (select string_agg(e #>> '{node,user_id}', ',')
   from jsonb_array_elements(pg_temp.gql('authenticated', :'c_br',
     '{ account_membersCollection { edges { node { user_id revoked_at invited_by } } } }')
     #> '{data,account_membersCollection,edges}') e) = '70000000-0000-4000-8000-0000000000b1',
  'GQ5: outra organização não vê associações, revogações nem convites alheios');
select pg_temp.check(pg_temp.unknown(pg_temp.gql('authenticated', :'c_ao',
  'mutation { updateaccount_membersCollection(set: {member_role: titular}, atMost: 1) { affectedCount } }')),
  'GQ6: sem mutação de account_members (autorização só por RPC)');

-- -----------------------------------------------------------------------------
-- GQ7–GQ14 — visibilidade de pedidos do membro pelo GraphQL (regra G1.R)
-- -----------------------------------------------------------------------------
create function pg_temp.ticket_ids(p_claims text) returns text language sql as $fn$
  select coalesce(string_agg(e #>> '{node,id}', ',' order by e #>> '{node,id}'), '')
  from jsonb_array_elements(pg_temp.gql('authenticated', p_claims,
         '{ ticketsCollection { edges { node { id } } } }') #> '{data,ticketsCollection,edges}') e;
$fn$;

select pg_temp.check(pg_temp.ticket_ids(:'c_mem') = (select v from gq_ctx where k = 't_mem'),
  'GQ7: sem autorização, o membro vê só o seu pedido', pg_temp.ticket_ids(:'c_mem'));
select pg_temp.check(pg_temp.ticket_ids(:'c_ao') like '%' || (select v from gq_ctx where k = 't_mem') || '%'
                     and pg_temp.ticket_ids(:'c_ao') like '%' || (select v from gq_ctx where k = 't_ao') || '%',
  'GQ8: o titular vê o pedido próprio e o do membro');

-- nodeId global do pedido do titular, obtido pelo titular e reutilizado pelo membro.
insert into gq_ctx values ('node_ao', (
  select e #>> '{node,nodeId}'
  from jsonb_array_elements(pg_temp.gql('authenticated', :'c_ao',
         '{ ticketsCollection(filter: {id: {eq: "' || (select v from gq_ctx where k = 't_ao') || '"}}) { edges { node { nodeId } } } }')
         #> '{data,ticketsCollection,edges}') e));
select pg_temp.check(
  (select v from gq_ctx where k = 'node_ao') is not null
  and pg_temp.gql('authenticated', :'c_mem',
        'query($id: ID!) { node(nodeId: $id) { nodeId } }',
        jsonb_build_object('id', (select v from gq_ctx where k = 'node_ao'))) #> '{data,node}' = 'null'::jsonb,
  'GQ9: o membro não obtém o pedido do titular por nodeId');
select pg_temp.check(
  jsonb_array_length(pg_temp.gql('authenticated', :'c_mem',
    '{ ticket_eventsCollection(filter: {ticket_id: {eq: "' || (select v from gq_ctx where k = 't_ao') || '"}}) { edges { node { id } } } }')
    #> '{data,ticket_eventsCollection,edges}') = 0
  and jsonb_array_length(pg_temp.gql('authenticated', :'c_mem',
    '{ ticket_messagesCollection(filter: {ticket_id: {eq: "' || (select v from gq_ctx where k = 't_ao') || '"}}) { edges { node { id } } } }')
    #> '{data,ticket_messagesCollection,edges}') = 0,
  'GQ10: o membro não lê eventos nem mensagens do pedido alheio');

-- Autorização expressa do titular (RPC) → o GraphQL acompanha.
select set_config('request.jwt.claims', :'c_ao', true);
set local role authenticated;
select public.set_member_ticket_access((select v from gq_ctx where k = 'org_ao')::uuid,
                                       '70000000-0000-4000-8000-0000000000e9', true);
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.check(pg_temp.ticket_ids(:'c_mem') like '%' || (select v from gq_ctx where k = 't_ao') || '%',
  'GQ11: com autorização expressa, o membro vê o pedido do titular');
select pg_temp.check(pg_temp.ticket_ids(:'c_br') not like '%' || (select v from gq_ctx where k = 't_ao') || '%'
                     and pg_temp.ticket_ids(:'c_br') not like '%' || (select v from gq_ctx where k = 't_mem') || '%',
  'GQ12: isolamento AO/BR mantém-se');

-- Revogação → nada da organização.
select set_config('request.jwt.claims', :'c_ao', true);
set local role authenticated;
select public.remove_account_member((select v from gq_ctx where k = 'org_ao')::uuid,
                                    '70000000-0000-4000-8000-0000000000e9');
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.check(pg_temp.ticket_ids(:'c_mem') = '',
  'GQ13: revogado deixa de ver todos os pedidos da organização (incluindo o próprio)', pg_temp.ticket_ids(:'c_mem'));
select pg_temp.check(
  jsonb_array_length(pg_temp.gql('authenticated', :'c_mem',
    '{ accountsCollection(filter: {id: {eq: "' || (select v from gq_ctx where k = 'org_ao') || '"}}) { edges { node { id } } } }')
    #> '{data,accountsCollection,edges}') = 0,
  'GQ14: revogado deixa de ver a organização');

-- -----------------------------------------------------------------------------
-- GQ15–GQ16 — anon e staff aal1
-- -----------------------------------------------------------------------------
select pg_temp.check(pg_temp.unknown(pg_temp.gql('anon', null, '{ ticketsCollection { edges { node { id } } } }'))
                     and pg_temp.unknown(pg_temp.gql('anon', null, 'mutation { create_organization }'))
                     and pg_temp.unknown(pg_temp.gql('anon', null, '{ my_organizations }')),
  'GQ15: anon sem tabelas e sem RPCs da M5');
select pg_temp.check(pg_temp.ticket_ids(:'c_adm1') = '',
  'GQ16: admin com aal1 não vê pedidos (regra A6 mantém-se com a M5)');

-- -----------------------------------------------------------------------------
select case when ok then 'ok ' else 'not ok ' end || n || ' - ' || label
       || coalesce(' [' || nullif(detail, '') || ']', '')
from gq_result order by n;
select 'RESUMO: ' || count(*) filter (where ok) || '/' || count(*) || ' PASS' from gq_result;

rollback;
