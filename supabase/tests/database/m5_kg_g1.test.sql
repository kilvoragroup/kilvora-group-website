-- =============================================================================
-- KILVORA GROUP — MY KILVORA — Testes pgTAP da M5 / KG-G1
-- Cobertura: estrutura e superfície (S), organizações múltiplas (O), convites (I),
-- isolamento entre organizações (X), pedidos por organização (T), revogação e
-- reactivação (R), visibilidade de pedidos por membro (V, G1.R), catálogo/subscrições sintéticas (C), ampliação de capacidade (K),
-- documentos (D), notificações (N), equipas e papéis granulares (G).
-- Pressupõe base sem arranque concluído (CI ou instância local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm      '{"sub":"50000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"g1-adm@example.test"}'
\set c_adm1     '{"sub":"50000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal1","email":"g1-adm@example.test"}'
\set c_st       '{"sub":"50000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal2","email":"g1-st@example.test"}'
\set c_st1      '{"sub":"50000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal1","email":"g1-st@example.test"}'
\set c_a        '{"sub":"50000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"g1-a@example.test"}'
\set c_b        '{"sub":"50000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"g1-b@example.test"}'
\set c_c        '{"sub":"50000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"G1-C@Example.test"}'
\set c_c_noem   '{"sub":"50000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1"}'
\set c_d        '{"sub":"50000000-0000-4000-8000-0000000000dd","role":"authenticated","aal":"aal1","email":"g1-d@example.test"}'

select plan(164);

create temp table ctx (k text primary key, v text);
grant all on ctx to public;

create function pg_temp.v(p_k text) returns text language sql stable as $fn$
  select v from ctx where k = p_k
$fn$;

create function pg_temp.new_user(
  p_id uuid, p_email text, p_meta jsonb default '{}'::jsonb, p_invited boolean default false)
  returns void language plpgsql as $fn$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (p_id, p_email, p_meta);
  if p_invited then
    update auth.users set invited_at = now() where id = p_id;
  end if;
  set constraints all immediate;
  set constraints all deferred;
end
$fn$;

-- Executa SQL com o papel/claims indicados; devolve 'ok' ou 'SQLSTATE:mensagem'.
create function pg_temp.try_as(p_role text, p_claims text, p_sql text)
  returns text language plpgsql as $fn$
declare
  v_state text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims, ''), true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
    v_state := 'ok';
  exception when others then
    v_state := sqlstate || ':' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_state;
end
$fn$;

-- Devolve o valor escalar da consulta (ou 'SQLSTATE:mensagem').
create function pg_temp.val_as(p_role text, p_claims text, p_sql text)
  returns text language plpgsql as $fn$
declare
  v_res text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims, ''), true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql into v_res;
  exception when others then
    v_res := sqlstate || ':' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_res;
end
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: arranque do admin (D13), pessoal interno e quatro clientes
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('g1-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('50000000-0000-4000-8000-0000000000ad', 'g1-adm@example.test', '{}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', '50000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('50000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('50000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_provision_staff('g1-st@example.test')
$$), 'ok', 'fixture: o admin provisiona um operador');
select pg_temp.new_user('50000000-0000-4000-8000-0000000000e1', 'g1-st@example.test', '{"full_name":"Operador G1"}', true);
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.grant_role('50000000-0000-4000-8000-0000000000e1', 'operador')
$$), 'ok', 'fixture: papel operador');

select pg_temp.new_user('50000000-0000-4000-8000-0000000000a1', 'g1-a@example.test', '{"company":"Org A"}');
select pg_temp.new_user('50000000-0000-4000-8000-0000000000b1', 'g1-b@example.test', '{"company":"Org B"}');
select pg_temp.new_user('50000000-0000-4000-8000-0000000000c1', 'g1-c@example.test', '{"company":"Org C"}');
select pg_temp.new_user('50000000-0000-4000-8000-0000000000dd', 'g1-d@example.test', '{"company":"Org D"}');
insert into ctx
  select 'org' || upper(right(m.user_id::text, 2)), m.account_id::text
  from public.account_members m
  where m.user_id in ('50000000-0000-4000-8000-0000000000a1', '50000000-0000-4000-8000-0000000000b1',
                      '50000000-0000-4000-8000-0000000000c1', '50000000-0000-4000-8000-0000000000dd');
select is((select count(*)::int from ctx where k in ('orgA1', 'orgB1', 'orgC1', 'orgDD')), 4,
  'fixture: quatro clientes, cada um titular da sua organização');

-- Pedido comercial legado (create_ticket, M2) de A na organização A.
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('t1', (public.create_ticket('pedido_generico', 'Pedido inicial A', 'Descrição do pedido inicial A.') ->> 'id'))
$$), 'ok', 'fixture: pedido legado de A');

-- =============================================================================
-- S — estrutura e superfície
-- =============================================================================
select is_empty($$
  select c.relname::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private'
    and c.relname in ('account_invitations', 'role_catalog', 'teams', 'team_members', 'role_assignments',
                      'service_catalog', 'account_subscriptions', 'capacity_requests',
                      'account_documents', 'notification_reads')
    and (not c.relrowsecurity
         or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'))
$$, 'S1: as 10 tabelas G1 são privadas, com RLS e sem privilégios para os papéis da API');

select is((select count(*)::int from pg_policies
           where schemaname in ('public', 'private')
             and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S2: políticas para papéis da API inalteradas (12): superfície REST/GraphQL igual à M4');

select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = any (array['create_organization', 'my_organizations', 'account_members_overview',
      'account_invitations_overview', 'invite_account_member', 'revoke_account_invitation',
      'my_account_invitations', 'accept_account_invitation', 'decline_account_invitation',
      'remove_account_member', 'create_account_ticket', 'service_catalog_list', 'account_subscriptions_list',
      'request_capacity_increase', 'account_capacity_requests', 'account_documents_list', 'my_notifications',
      'mark_notifications_read', 'role_catalog_list', 'admin_create_team', 'admin_set_team_member',
      'admin_grant_role_assignment', 'admin_revoke_role_assignment', 'admin_teams_overview',
      'admin_staff_directory', 'admin_role_assignments_list', 'admin_upsert_subscription',
      'admin_capacity_requests', 'admin_decide_capacity_request', 'admin_register_document',
      'admin_withdraw_document'])
    and (not p.prosecdef or pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'))
$$, 'S3: 31 RPCs G1 SECURITY DEFINER, dono portal_definer, search_path vazio, EXECUTE só authenticated');

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('create_organization', 'my_organizations',
             'account_members_overview', 'account_invitations_overview', 'invite_account_member',
             'revoke_account_invitation', 'my_account_invitations', 'accept_account_invitation',
             'decline_account_invitation', 'remove_account_member', 'create_account_ticket',
             'service_catalog_list', 'account_subscriptions_list', 'request_capacity_increase',
             'account_capacity_requests', 'account_documents_list', 'my_notifications',
             'mark_notifications_read', 'role_catalog_list', 'admin_create_team', 'admin_set_team_member',
             'admin_grant_role_assignment', 'admin_revoke_role_assignment', 'admin_teams_overview',
             'admin_staff_directory', 'admin_role_assignments_list', 'admin_upsert_subscription',
             'admin_capacity_requests', 'admin_decide_capacity_request', 'admin_register_document',
             'admin_withdraw_document')), 31,
  'S4: exactamente 31 RPCs G1 (sem sobrecargas)');

select ok((select bool_and(synthetic) and count(*) = 5 from private.service_catalog),
  'S5: catálogo de serviços só sintético (5 exemplos)');

select throws_ok($$
  insert into private.account_documents (account_id, title, category, visibility, published_by, storage_object_key)
  values ((select v::uuid from ctx where k = 'orgA1'), 'Doc', 'outro', 'organizacao',
          '50000000-0000-4000-8000-0000000000ad', 'bucket/obj')
$$, '23514', null, 'S6: D-4 — nenhum documento pode referir um objecto de Storage');

select is((select scope from private.role_catalog where code = 'partner'), 'parceiro',
  'S7: papel parceiro no catálogo (âmbito parceiro, activação no G3)');

select is(left(pg_temp.try_as('authenticated', :'c_a', $$
  update public.account_members set member_role = member_role
$$), 5), '42501', 'S8: a API não actualiza associações (revogação só por RPC)');

-- =============================================================================
-- O — organizações múltiplas (D-2)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('orgA2', public.create_organization('Org A Dois', 'ao', 'Retalho')::text)
$$), 'ok', 'O1: o cliente cria uma segunda organização');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select string_agg(member_role::text, ',' order by joined_at) from public.my_organizations()
$$), 'titular,titular', 'O2: my_organizations devolve as duas organizações (titular)');
select is((select country from public.accounts where id = pg_temp.v('orgA2')::uuid), 'AO',
  'O3: país normalizado (ISO-2 maiúsculas)');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.create_organization('x') $$),
  '22023:invalid_name', 'O4: nome inválido');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.create_organization('Org Z', 'Angola') $$),
  '22023:invalid_country', 'O5: país inválido');
select is(pg_temp.try_as('authenticated', :'c_st', $$ select public.create_organization('Org Staff') $$),
  '42501:not_a_client', 'O6: pessoal interno não cria organizações');
select is(left(pg_temp.try_as('anon', null, $$ select public.create_organization('Org Anon') $$), 5),
  '42501', 'O7: anon sem EXECUTE');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  do $d$ begin for i in 1..6 loop perform public.create_organization('Org Lim ' || i); end loop; end $d$
$$), 'PT429:too_many_organizations', 'O8: limite de criação de organizações (5 em 24 h)');
select is(pg_temp.val_as('authenticated', :'c_st', $$ select count(*) from public.my_organizations() $$),
  '42501:not_a_client', 'O9: my_organizations só para clientes');

-- =============================================================================
-- I — convites
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv1', public.invite_account_member(pg_temp.v('orgA1')::uuid, ' G1-C@example.TEST ')::text)
$$), 'ok', 'I1: o titular convida (e-mail normalizado)');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-c@example.test')
$$), 'PT409:invitation_pending', 'I2: convite pendente duplicado');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-a@example.test')
$$), '42501:self_action_forbidden', 'I3: auto-convite recusado');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.invite_account_member(pg_temp.v('orgA1')::uuid, 'nao-e-email')
$$), '22023:invalid_email', 'I4: e-mail inválido');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-x@example.test')
$$), 'PT404:not_found_or_forbidden', 'I5: quem não é titular não convida (recusa neutra)');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.account_invitations_overview(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'I6: o convidado não vê os convites da organização');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select string_agg(account_name, ',') from public.my_account_invitations()
$$), 'Org A', 'I7: o convidado vê o convite pelo e-mail verificado (sem distinção de maiúsculas)');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.tickets where account_id = pg_temp.v('orgA1')::uuid
$$), '0', 'I8: antes de aceitar, o convidado não vê pedidos da organização');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.accept_account_invitation(pg_temp.v('inv1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'I9: outro utilizador não aceita o convite');
select is(pg_temp.try_as('authenticated', :'c_c_noem', $$
  select public.accept_account_invitation(pg_temp.v('inv1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'I10: sem e-mail no JWT não há aceitação');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select public.accept_account_invitation(pg_temp.v('inv1')::uuid)::text
$$), pg_temp.v('orgA1'), 'I11: o convidado aceita e entra como membro');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.accept_account_invitation(pg_temp.v('inv1')::uuid)
$$), 'PT409:invitation_closed', 'I12: convite já aceite');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select string_agg(member_role::text, ',' order by joined_at) from public.my_organizations()
$$), 'titular,membro', 'I13: o membro passa a ter duas organizações (a sua + A como membro)');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.tickets where account_id = pg_temp.v('orgA1')::uuid
$$), '0', 'I14: sem autorização expressa, o membro não vê pedidos de outros membros (G1.R)');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-x@example.test')
$$), 'PT404:not_found_or_forbidden', 'I15: o membro não convida');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.account_members_overview(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'I16: o membro não lista membros');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) from public.account_members_overview(pg_temp.v('orgA1')::uuid)
$$), '2', 'I17: o titular lista os membros activos');
select ok(exists (select 1 from private.audit_log where action = 'invitation_accepted'
                  and entity_id = pg_temp.v('orgA1')),
  'I18: aceitação auditada');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv_x', public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-x@example.test')::text);
  select public.revoke_account_invitation(pg_temp.v('inv_x')::uuid);
$$), 'ok', 'I19: o titular revoga um convite pendente');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select state from public.account_invitations_overview(pg_temp.v('orgA1')::uuid) where id = pg_temp.v('inv_x')::uuid
$$), 'revogado', 'I20: estado revogado visível ao titular');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.revoke_account_invitation(pg_temp.v('inv_x')::uuid)
$$), 'PT409:invitation_closed', 'I21: convite já revogado');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv_b', public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-b@example.test')::text)
$$), 'ok', 'fixture: convite para B');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.decline_account_invitation(pg_temp.v('inv_b')::uuid)
$$), 'ok', 'I22: o convidado recusa');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.accept_account_invitation(pg_temp.v('inv_b')::uuid)
$$), 'PT409:invitation_closed', 'I23: convite recusado não pode ser aceite');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv_d', public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-d@example.test')::text)
$$), 'ok', 'fixture: convite para D');
update private.account_invitations
   set created_at = now() - interval '8 days', expires_at = now() - interval '1 day'
 where id = pg_temp.v('inv_d')::uuid;
select is(pg_temp.try_as('authenticated', :'c_d', $$
  select public.accept_account_invitation(pg_temp.v('inv_d')::uuid)
$$), 'PT409:invitation_expired', 'I24: convite expirado');
select is(pg_temp.val_as('authenticated', :'c_d', $$ select count(*) from public.my_account_invitations() $$),
  '0', 'I25: convite expirado não aparece ao convidado');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv_d2', public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-d@example.test')::text)
$$), 'ok', 'fixture: novo convite para D (o expirado fecha-se)');
select is(pg_temp.try_as('authenticated', :'c_d', $$
  select public.accept_account_invitation(pg_temp.v('inv_d2')::uuid)
$$), 'ok', 'I26: após expiração, novo convite aceite');

-- =============================================================================
-- X — isolamento entre organizações
-- =============================================================================
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.tickets where account_id = pg_temp.v('orgA1')::uuid
$$), '0', 'X1: B não lê pedidos de A');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.create_account_ticket(pg_temp.v('orgA1')::uuid, 'pedido_generico', 'Intruso', 'Tentativa de pedido alheio.')
$$), 'PT404:not_found_or_forbidden', 'X2: B não cria pedidos na organização de A');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.account_subscriptions_list(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'X3: B não lê subscrições de A');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.account_documents_list(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'X4: B não lê documentos de A');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.accounts where id = pg_temp.v('orgA1')::uuid
$$), '0', 'X5: B não vê a organização de A');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.mark_notifications_read(pg_temp.v('t1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'X6: B não marca notificações de pedidos alheios');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.account_capacity_requests(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'X7: B não lê pedidos de ampliação de A');

-- =============================================================================
-- T — pedidos comerciais por organização (CP03)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_c', $$
  insert into ctx values ('t_c', public.create_account_ticket(pg_temp.v('orgA1')::uuid, 'pedido_generico',
    'Pedido do membro', 'Pedido criado por um membro da organização A.') ->> 'id')
$$), 'ok', 'T1: o membro cria um pedido na organização escolhida');
select ok((select account_id = pg_temp.v('orgA1')::uuid and requester_id = '50000000-0000-4000-8000-0000000000c1'
           from public.tickets where id = pg_temp.v('t_c')::uuid),
  'T2: pedido associado à organização escolhida e ao requerente');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.create_account_ticket(pg_temp.v('orgA2')::uuid, 'pedido_generico', 'Pedido A2', 'Pedido na segunda organização.')
$$), 'ok', 'T3: o cliente cria pedidos na segunda organização');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.create_account_ticket(pg_temp.v('orgA2')::uuid, 'pedido_generico', 'x', 'Descrição suficiente.')
$$), '22023:invalid_subject', 'T4: assunto inválido');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.create_ticket('pedido_generico', 'Pedido legado B', 'Regressão do create_ticket da M2.')
$$), 'ok', 'T5: regressão — create_ticket (M2) continua a funcionar');

-- =============================================================================
-- V — visibilidade de pedidos do membro: só os próprios ou por autorização expressa (G1.R)
-- =============================================================================
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select string_agg(id::text, ',') from public.tickets where account_id = pg_temp.v('orgA1')::uuid
$$), pg_temp.v('t_c'), 'V1: o membro vê só o pedido que criou');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) from public.tickets where id in (pg_temp.v('t1')::uuid, pg_temp.v('t_c')::uuid)
$$), '2', 'V2: o titular vê todos os pedidos da organização');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.ticket_events where ticket_id = pg_temp.v('t1')::uuid
$$), '0', 'V3: o membro não lê eventos de pedidos alheios');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.add_ticket_message(pg_temp.v('t1')::uuid, 'Mensagem não autorizada.')
$$), 'PT404:not_found_or_forbidden', 'V4: o membro não escreve em pedidos alheios');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.change_ticket_status(pg_temp.v('t1')::uuid, 'cancelado')
$$), 'PT404:not_found_or_forbidden', 'V5: o membro não cancela pedidos alheios');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.mark_notifications_read(pg_temp.v('t1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'V6: o membro não marca notificações de pedidos alheios');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select private.can_view_ticket(pg_temp.v('t1')::uuid)::text
$$), 'false', 'V7: can_view_ticket aplica a mesma regra (mensagens e eventos)');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true)
$$), 'PT404:not_found_or_forbidden', 'V8: o membro não se autoriza a si próprio');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true)
$$), 'PT404:not_found_or_forbidden', 'V9: quem não é titular não autoriza (recusa neutra)');
select is(pg_temp.try_as('authenticated', :'c_st', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true)
$$), '42501:not_a_client', 'V10: o pessoal interno não autoriza');
select is(pg_temp.try_as('anon', null, $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true)
$$), '42501:permission denied for function set_member_ticket_access', 'V11: anon sem EXECUTE');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000a1', false)
$$), '42501:self_action_forbidden', 'V12: o titular não altera o próprio acesso');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000b1', true)
$$), 'PT404:not_found_or_forbidden', 'V13: só membros activos da organização');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', null)
$$), '22023:invalid_decision', 'V14: decisão obrigatória');
select is(left(pg_temp.try_as('authenticated', :'c_c', $$
  update public.account_members set can_view_all_tickets = true
   where user_id = '50000000-0000-4000-8000-0000000000c1'
$$), 6), '42501:', 'V15: a API não altera a autorização directamente');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true)
$$), 'ok', 'V16: o titular autoriza expressamente o membro');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select can_view_all_tickets::text from public.account_members_overview(pg_temp.v('orgA1')::uuid)
   where user_id = '50000000-0000-4000-8000-0000000000c1'
$$), 'true', 'V17: a autorização é visível ao titular');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.tickets where id = pg_temp.v('t1')::uuid
$$), '1', 'V18: com autorização, o membro vê os pedidos da organização');
select ok(exists (select 1 from private.audit_log where action = 'member_ticket_access_changed'
                  and entity_id = pg_temp.v('orgA1') and after ->> 'can_view_all_tickets' = 'true'),
  'V19: autorização auditada');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', false);
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1', true);
$$), 'ok', 'fixture: retirar e repor a autorização (antes da revogação)');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.tickets where id = pg_temp.v('t_c')::uuid
$$), '0', 'V20: outra organização continua sem acesso');

-- =============================================================================
-- R — revogação, saída e reactivação
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.remove_account_member(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000a1')
$$), 'PT404:not_found_or_forbidden', 'R1: o membro não remove o titular');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.remove_account_member(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000a1')
$$), 'PT409:titular_cannot_leave', 'R2: o titular não sai da organização');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.remove_account_member(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1')
$$), 'ok', 'R3: o titular revoga um membro');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.tickets where account_id = pg_temp.v('orgA1')::uuid
$$), '0', 'R4: revogado deixa de ver os pedidos da organização (incluindo os que criou)');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.create_account_ticket(pg_temp.v('orgA1')::uuid, 'pedido_generico', 'Depois', 'Tentativa após revogação.')
$$), 'PT404:not_found_or_forbidden', 'R5: revogado não cria pedidos');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  insert into ctx values ('t_c_legacy', public.create_ticket('pedido_generico', 'Pedido legado C',
    'Regressão: create_ticket após revogação.') ->> 'id')
$$), 'ok', 'fixture: pedido legado de C após a revogação');
select is((select account_id::text from public.tickets where id = pg_temp.v('t_c_legacy')::uuid), pg_temp.v('orgC1'),
  'R5b: regressão — create_ticket (M2) de um revogado nunca usa a organização revogada');
select is(pg_temp.val_as('authenticated', :'c_c', $$ select count(*) from public.my_organizations() $$),
  '1', 'R6: revogado deixa de ter a organização no selector');
select ok((select revoked_at is not null and revoked_by = '50000000-0000-4000-8000-0000000000a1'
           from public.account_members
           where account_id = pg_temp.v('orgA1')::uuid and user_id = '50000000-0000-4000-8000-0000000000c1'),
  'R7: associação revogada fica registada (não apagada)');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.accounts where id = pg_temp.v('orgA1')::uuid
$$), '0', 'R8: revogado deixa de ver a organização');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.remove_account_member(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1')
$$), 'PT404:not_found_or_forbidden', 'R9: revogação repetida recusada');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv_c2', public.invite_account_member(pg_temp.v('orgA1')::uuid, 'g1-c@example.test')::text)
$$), 'ok', 'fixture: novo convite para C');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.accept_account_invitation(pg_temp.v('inv_c2')::uuid)
$$), 'ok', 'R10: reactivação só por novo convite aceite');
select ok((select revoked_at is null from public.account_members
           where account_id = pg_temp.v('orgA1')::uuid and user_id = '50000000-0000-4000-8000-0000000000c1'),
  'R11: associação reactivada');
select is((select can_view_all_tickets from public.account_members
           where account_id = pg_temp.v('orgA1')::uuid and user_id = '50000000-0000-4000-8000-0000000000c1'), false,
  'R11b: a reentrada não herda a autorização anterior');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.tickets where id = pg_temp.v('t1')::uuid
$$), '0', 'R11c: após a reentrada, o membro volta a ver só os seus pedidos');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.remove_account_member(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000c1')
$$), 'ok', 'R12: o membro sai voluntariamente');
select ok(exists (select 1 from private.audit_log where action = 'member_left' and entity_id = pg_temp.v('orgA1'))
          and exists (select 1 from private.audit_log where action = 'member_removed' and entity_id = pg_temp.v('orgA1')),
  'R13: revogação e saída auditadas');

-- =============================================================================
-- C — catálogo e subscrições sintéticas (CP04)
-- =============================================================================
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) filter (where synthetic) || '/' || count(*) from public.service_catalog_list()
$$), '5/5', 'C1: o cliente vê o catálogo sintético');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('sub1', public.admin_upsert_subscription(pg_temp.v('orgA1')::uuid, 'hcm_starter', 'Exemplo', 10, 8, 'activa')::text)
$$), 'ok', 'C2: o admin (aal2) define uma subscrição sintética');
select is(pg_temp.try_as('authenticated', :'c_adm1', $$
  select public.admin_upsert_subscription(pg_temp.v('orgA1')::uuid, 'pos_loja', 'Exemplo', 1, 0, 'activa')
$$), 'PT404:not_found_or_forbidden', 'C3: admin sem aal2 recusado');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.admin_upsert_subscription(pg_temp.v('orgA1')::uuid, 'pos_loja', 'Exemplo', 1, 0, 'activa')
$$), 'PT404:not_found_or_forbidden', 'C4: cliente não define subscrições');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_upsert_subscription(pg_temp.v('orgA1')::uuid, 'pos_loja', 'Exemplo', 1, 2, 'activa')
$$), '22023:invalid_quantity', 'C5: ocupação acima do total recusada');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select licenses_total || '/' || licenses_used || '/' || synthetic || '/' || pending_request
  from public.account_subscriptions_list(pg_temp.v('orgA1')::uuid)
$$), '10/8/true/false', 'C6: o titular vê a subscrição (sintética, sem pedido pendente)');
select is(pg_temp.val_as('authenticated', :'c_d', $$
  select count(*) from public.account_subscriptions_list(pg_temp.v('orgA1')::uuid)
$$), '1', 'C7: o membro também vê as subscrições da organização');

-- =============================================================================
-- K — pedido de ampliação de capacidade (CP04 → pedido comercial)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_d', $$
  select public.request_capacity_increase(pg_temp.v('sub1')::uuid, 15, 'Novas contratações previstas.')
$$), 'PT404:not_found_or_forbidden', 'K1: só o titular pede ampliação');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('cap1', public.request_capacity_increase(pg_temp.v('sub1')::uuid, 15, 'Novas contratações previstas.') ->> 'ticket_id')
$$), 'ok', 'K2: o titular pede ampliação');
select ok((select type = 'pedido_generico' and account_id = pg_temp.v('orgA1')::uuid
           from public.tickets where id = pg_temp.v('cap1')::uuid),
  'K3: a ampliação gera um pedido comercial na organização (sem estrutura duplicada)');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.request_capacity_increase(pg_temp.v('sub1')::uuid, 20, 'Outro pedido de ampliação.')
$$), 'PT409:request_pending', 'K4: um pedido pendente por subscrição');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.request_capacity_increase(pg_temp.v('sub1')::uuid, 10, 'Quantidade sem aumento.')
$$), '22023:invalid_quantity', 'K5: a quantidade tem de aumentar');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.request_capacity_increase(pg_temp.v('sub1')::uuid, 30, 'curta')
$$), '22023:invalid_justification', 'K6: justificação obrigatória');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select pending_request::text from public.account_subscriptions_list(pg_temp.v('orgA1')::uuid)
$$), 'true', 'K7: a subscrição mostra o pedido pendente');
select is(pg_temp.val_as('authenticated', :'c_adm', $$
  select count(*) from public.admin_capacity_requests(true)
$$), '1', 'K8: o admin vê o pedido pendente');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.admin_decide_capacity_request((select id from public.account_capacity_requests(pg_temp.v('orgA1')::uuid) limit 1), 'aprovado', null)
$$), 'PT404:not_found_or_forbidden', 'K9: o cliente não decide');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_decide_capacity_request((select id from public.admin_capacity_requests(true) limit 1), 'talvez', null)
$$), '22023:invalid_decision', 'K10: decisão inválida');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('cap_req', (select id from public.admin_capacity_requests(true) limit 1)::text);
  select public.admin_decide_capacity_request(pg_temp.v('cap_req')::uuid, 'aprovado', 'Exemplo sintético.');
$$), 'ok', 'K11: o admin regista a decisão');
select is((select licenses_total from private.account_subscriptions where id = pg_temp.v('sub1')::uuid), 10,
  'K12: a decisão não altera a subscrição (sem efeito comercial automático)');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_decide_capacity_request(pg_temp.v('cap_req')::uuid, 'recusado', null)
$$), 'PT409:request_decided', 'K13: decisão única');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_upsert_subscription(pg_temp.v('orgA1')::uuid, 'hcm_starter', 'Exemplo', 10, 8, 'suspensa')
$$), 'ok', 'fixture: subscrição suspensa');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.request_capacity_increase(pg_temp.v('sub1')::uuid, 15, 'Pedido sobre subscrição suspensa.')
$$), 'PT422:subscription_inactive', 'K14: sem ampliação de subscrições suspensas');
select is(pg_temp.val_as('authenticated', :'c_d', $$
  select count(*) from public.account_capacity_requests(pg_temp.v('orgA1')::uuid)
$$), 'PT404:not_found_or_forbidden', 'K15: o membro não lê os pedidos de ampliação (são pedidos do titular)');

-- =============================================================================
-- D — documentos (registo; D-4 sem ficheiros)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values
    ('doc_org', public.admin_register_document(pg_temp.v('orgA1')::uuid, 'Proposta exemplo', 'proposta', 'organizacao')::text),
    ('doc_tit', public.admin_register_document(pg_temp.v('orgA1')::uuid, 'Contrato exemplo', 'contrato', 'titular')::text)
$$), 'ok', 'D1: o admin regista documentos (organização e só titular)');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) filter (where not file_available) || '/' || count(*) from public.account_documents_list(pg_temp.v('orgA1')::uuid)
$$), '2/2', 'D2: o titular vê os dois registos, sem ficheiro disponível');
select is(pg_temp.val_as('authenticated', :'c_d', $$
  select string_agg(visibility, ',') from public.account_documents_list(pg_temp.v('orgA1')::uuid)
$$), 'organizacao', 'D3: o membro só vê documentos de visibilidade «organização»');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_register_document(pg_temp.v('orgA1')::uuid, 'Doc', 'outro', 'publico')
$$), '22023:invalid_visibility', 'D4: visibilidade inválida');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.admin_register_document(pg_temp.v('orgA1')::uuid, 'Doc do cliente', 'outro', 'organizacao')
$$), 'PT404:not_found_or_forbidden', 'D5: o cliente não regista documentos');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_withdraw_document(pg_temp.v('doc_tit')::uuid)
$$), 'ok', 'D6: o admin retira um documento');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) from public.account_documents_list(pg_temp.v('orgA1')::uuid)
$$), '1', 'D7: documento retirado deixa de ser listado');

-- =============================================================================
-- N — notificações derivadas (sem duplicação de dados)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.add_ticket_message(pg_temp.v('t1')::uuid, 'Resposta da equipa ao pedido inicial.')
$$), 'ok', 'fixture: mensagem da equipa no pedido de A');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select string_agg(kind || ':' || unread, ',') from public.my_notifications(30) where ticket_id = pg_temp.v('t1')::uuid
$$), 'mensagem:true', 'N1: o titular recebe uma notificação não lida (sem duplicar o evento message_added)');
select is(pg_temp.val_as('authenticated', :'c_d', $$
  select count(*) from public.my_notifications(30) where ticket_id = pg_temp.v('t1')::uuid
$$), '0', 'N2: sem autorização expressa, o membro não é notificado de pedidos alheios');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA1')::uuid, '50000000-0000-4000-8000-0000000000dd', true);
  select 'ok'
$$), 'ok', 'fixture: o titular autoriza D');
select is(pg_temp.val_as('authenticated', :'c_d', $$
  select count(*) from public.my_notifications(30) where ticket_id = pg_temp.v('t1')::uuid
$$), '1', 'N2b: com autorização, o membro é notificado');
select is(pg_temp.val_as('authenticated', :'c_b', $$
  select count(*) from public.my_notifications(30) where ticket_id = pg_temp.v('t1')::uuid
$$), '0', 'N3: outra organização não recebe a notificação');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select count(*) from public.my_notifications(30) where ticket_id = pg_temp.v('t1')::uuid
$$), '0', 'N4: quem saiu da organização deixa de ser notificado');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select public.mark_notifications_read(null);
  select count(*) from public.my_notifications(30) where unread
$$), '0', 'N5: marcar tudo como lido');
update private.notification_reads set last_read_at = now() - interval '1 hour'
 where user_id = '50000000-0000-4000-8000-0000000000a1';
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select public.mark_notifications_read(pg_temp.v('t1')::uuid);
  select count(*) from public.my_notifications(30) where unread and ticket_id = pg_temp.v('t1')::uuid
$$), '0', 'N6: marcar um pedido como lido');
select is(pg_temp.val_as('authenticated', :'c_st', $$ select count(*) from public.my_notifications(30) $$),
  '42501:not_a_client', 'N7: notificações MY KILVORA só para clientes');

-- =============================================================================
-- G — equipas e papéis granulares (D-3)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('team1', public.admin_create_team('suporte-hcm', 'Suporte HCM', 'hcm')::text),
                         ('team2', public.admin_create_team('suporte-pos', 'Suporte POS', 'pos')::text)
$$), 'ok', 'G1: o admin cria equipas');
select is(pg_temp.try_as('authenticated', :'c_adm', $$ select public.admin_create_team('suporte-hcm', 'Outra', 'hcm') $$),
  'PT409:code_in_use', 'G2: código de equipa único');
select is(pg_temp.try_as('authenticated', :'c_adm', $$ select public.admin_create_team('suporte-x', 'Suporte X', 'erp') $$),
  '22023:invalid_product', 'G3: produto inválido');
select is(pg_temp.try_as('authenticated', :'c_adm1', $$ select public.admin_create_team('suporte-y', 'Suporte Y', 'hcm') $$),
  'PT404:not_found_or_forbidden', 'G4: admin sem aal2 recusado');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_set_team_member(pg_temp.v('team1')::uuid, '50000000-0000-4000-8000-0000000000a1', true)
$$), '22023:invalid_target', 'G5: clientes não entram em equipas internas');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_set_team_member(pg_temp.v('team1')::uuid, '50000000-0000-4000-8000-0000000000e1', true)
$$), 'ok', 'G6: o admin adiciona um operador à equipa');
select is(pg_temp.val_as('authenticated', :'c_adm', $$
  select member_count from public.admin_teams_overview() where id = pg_temp.v('team1')::uuid
$$), '1', 'G7: contagem de membros da equipa');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000e1', 'sd_n1', pg_temp.v('team2')::uuid, 'Teste G1')
$$), '22023:invalid_team_member', 'G8: papel por equipa exige pertença activa');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('ra1', public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000e1', 'sd_n1', pg_temp.v('team1')::uuid, 'Teste G1')::text)
$$), 'ok', 'G9: o admin atribui um papel granular');
select is(pg_temp.val_as('authenticated', :'c_st', $$ select private.has_role('sd_n1')::text $$),
  'true', 'G10: has_role verdadeiro para o operador com aal2');
select is(pg_temp.val_as('authenticated', :'c_st1', $$ select private.has_role('sd_n1')::text $$),
  'false', 'G11: has_role falso sem aal2');
select is(pg_temp.val_as('authenticated', :'c_a', $$ select private.has_role('sd_n1')::text $$),
  'false', 'G12: has_role falso para clientes');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000ad', 'sd_admin', null, 'Auto')
$$), '42501:self_grant_forbidden', 'G13: sem auto-atribuição');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000e1', 'partner', null, 'Parceiro')
$$), 'PT422:role_scope_unavailable', 'G14: âmbito parceiro indisponível até ao G3');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000e1', 'sd_n1', pg_temp.v('team1')::uuid, 'Repetido')
$$), 'PT409:role_already_active', 'G15: papel já activo');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000e1', 'sd_inexistente', null, 'Teste')
$$), '22023:invalid_role', 'G16: papel inexistente');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('50000000-0000-4000-8000-0000000000a1', 'sd_n2', null, 'Cliente')
$$), '22023:invalid_target', 'G17: papéis internos só para pessoal interno');
select is(pg_temp.val_as('authenticated', :'c_a', $$ select count(*) from public.role_catalog_list() $$),
  'PT404:not_found_or_forbidden', 'G18: catálogo de papéis só para pessoal');
select is(pg_temp.val_as('authenticated', :'c_st', $$ select count(*) from public.role_catalog_list() $$),
  '9', 'G19: o pessoal vê o catálogo de papéis (9)');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_revoke_role_assignment(pg_temp.v('ra1')::uuid, 'Fim do teste')
$$), 'ok', 'G20: o admin revoga o papel');
select is(pg_temp.val_as('authenticated', :'c_st', $$ select private.has_role('sd_n1')::text $$),
  'false', 'G21: revogação efectiva de imediato');
select is(pg_temp.try_as('authenticated', :'c_st', $$
  select public.admin_revoke_role_assignment(pg_temp.v('ra1')::uuid, 'Tentativa')
$$), 'PT404:not_found_or_forbidden', 'G22: operador não administra papéis');

select * from finish();
rollback;
