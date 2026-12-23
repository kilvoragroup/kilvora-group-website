-- =============================================================================
-- KILVORA GROUP — WEBSITE COMERCIAL — Testes pgTAP da M9 / WC.INT-HCM
-- Cobertura: superfície (S), pedido de DEMO reutilizando o pedido G1 (D), ciclo e agendamento
-- (T), proposta com simulação (P), avaliação CSAT (F), cancelamento pelo pedido G1 (C) e
-- auditoria (U). Pressupõe base sem arranque concluído (CI ou instância local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm  '{"sub":"90000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"wc-adm@example.test"}'
\set c_com  '{"sub":"90000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"wc-com@example.test"}'
\set c_com1 '{"sub":"90000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"wc-com@example.test"}'
\set c_op   '{"sub":"90000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"wc-op@example.test"}'
\set c_a    '{"sub":"90000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"wc-a@example.test"}'
\set c_b    '{"sub":"90000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"wc-b@example.test"}'

select plan(44);

create temp table ctx (k text primary key, v text);
grant all on ctx to public;

create function pg_temp.v(p_k text) returns text language sql volatile as $fn$
  select v from ctx where k = p_k
$fn$;

create function pg_temp.keep(p_k text, p_v text) returns text language plpgsql as $fn$
begin
  insert into ctx values (p_k, p_v) on conflict (k) do update set v = excluded.v;
  return p_v;
end
$fn$;

create function pg_temp.new_user(p_id uuid, p_email text, p_meta jsonb default '{}'::jsonb, p_invited boolean default false)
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

create function pg_temp.val_as(p_role text, p_claims text, p_sql text)
  returns text language plpgsql as $fn$
declare
  v_res text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims, ''), true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql into v_res;
    v_res := coalesce(v_res, 'null');
  exception when others then
    v_res := sqlstate || ':' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_res;
end
$fn$;

create function pg_temp.rpc(p_claims text, p_sql text) returns text language sql as $fn$
  select pg_temp.val_as('authenticated', p_claims, p_sql)
$fn$;

create function pg_temp.mk_staff(p_id uuid, p_email text, p_name text) returns text language plpgsql as $fn$
declare
  c_adm text := '{"sub":"90000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2"}';
begin
  return pg_temp.rpc(c_adm, format('select public.admin_provision_staff(%L)::text', p_email))
      || '/' || (select 'u' from (select pg_temp.new_user(p_id, p_email, jsonb_build_object('full_name', p_name), true)) x)
      || '/' || pg_temp.rpc(c_adm, format('select public.grant_role(%L, ''operador'')::text', p_id));
end
$fn$;

create function pg_temp.sim(p_first bigint, p_amount integer default 85000) returns text language sql as $fn$
  select jsonb_build_object(
    'catalog_version', '3.1', 'market', 'ao', 'employees', 85, 'tier_id', 'professional-100', 'cycle', 'annual',
    'lines', jsonb_build_array(jsonb_build_object('label', 'Subscrição base · Professional 100',
                                                  'amount', p_amount, 'kind', 'recurring')),
    'monthly_recurring', 85000, 'one_off', 0, 'first_year', p_first, 'renewal', 918000)::text
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: admin (D13), comercial (commercial_admin), operador sem papel comercial, 2 clientes
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('wc-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('90000000-0000-4000-8000-0000000000ad', 'wc-adm@example.test', '{"full_name":"Admin WC"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', '90000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('90000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('90000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select pg_temp.mk_staff('90000000-0000-4000-8000-0000000000c1', 'wc-com@example.test', 'Comercial WC');
select pg_temp.mk_staff('90000000-0000-4000-8000-0000000000c2', 'wc-op@example.test', 'Operador WC');
select is(pg_temp.rpc(:'c_adm', $$
  select public.admin_grant_role_assignment('90000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Teste WC')::text
$$) ~ '^[0-9a-f-]{36}$', true, 'fixture: administrador comercial');

select pg_temp.new_user('90000000-0000-4000-8000-0000000000a1', 'wc-a@example.test', '{"company":"Org WC A","full_name":"Cliente A"}');
select pg_temp.new_user('90000000-0000-4000-8000-0000000000b1', 'wc-b@example.test', '{"company":"Org WC B","full_name":"Cliente B"}');
select pg_temp.keep('acc_a', (select account_id::text from public.account_members where user_id = '90000000-0000-4000-8000-0000000000a1'));
select pg_temp.keep('acc_b', (select account_id::text from public.account_members where user_id = '90000000-0000-4000-8000-0000000000b1'));

-- =============================================================================
-- S — superfície
-- =============================================================================
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'wc\_%' and p.prosecdef
             and pg_get_userbyid(p.proowner) = 'portal_definer'), 8,
  'S1: 8 RPCs wc_* SECURITY DEFINER, dono portal_definer');
select is_empty($$
  select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.proname like 'wc\_%'
    and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('service_role', p.oid, 'EXECUTE'))
$$, 'S2/C9: nenhuma função wc_* executável por anon ou service_role (sem RPC anónima)');
select is(left(pg_temp.val_as('anon', '{"role":"anon"}', $$
  select public.wc_request_demo(null, 'AO', 10, 'manha', null, 'Pedido anónimo de teste')::text $$), 5), '42501',
  'S3: anon não executa wc_request_demo');
select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'wc\_%'
    and (not c.relrowsecurity or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))
$$, 'S4: tabelas wc_* com RLS e sem privilégios para os papéis da API');
select is((select count(*)::int from pg_policies where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S5: as políticas dos papéis da API continuam 12');

-- =============================================================================
-- D — pedido de DEMO (reutiliza o pedido comercial G1)
-- =============================================================================
select is(pg_temp.keep('demo1', pg_temp.rpc(:'c_a', format($$
  select public.wc_request_demo(%L, 'AO', 85, 'manha', current_date + 7, 'Pretendemos conhecer o Kilvora HCM.')::text
$$, pg_temp.v('acc_a')))) ~ '"reference": "KG-[0-9]{4}-[0-9]{6}"', true,
  'D1: cliente A pede DEMO e recebe a referência do pedido G1');
select pg_temp.keep('t1', pg_temp.v('demo1')::jsonb ->> 'id');
select is((select type::text || '/' || status::text from public.tickets where id = pg_temp.v('t1')::uuid),
  'acesso_demo/recebido', 'D2: pedido G1 `acesso_demo` em `recebido` (sem estrutura duplicada)');
select is((select status || '/' || environment || '/' || reference from private.wc_demos where ticket_id = pg_temp.v('t1')::uuid),
  'pedido/sintetico/' || (pg_temp.v('demo1')::jsonb ->> 'reference'), 'D3: DEMO em `pedido`, ambiente sintético, mesma referência');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_request_demo(%L, 'PT', 85, 'manha', null, 'Mensagem válida de teste')::text $$,
  pg_temp.v('acc_a'))), 5), '22023', 'D4: país fora de AO/BR recusado');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_request_demo(%L, 'AO', 0, 'manha', null, 'Mensagem válida de teste')::text $$,
  pg_temp.v('acc_a'))), 5), '22023', 'D5: número de colaboradores inválido recusado');
select is(left(pg_temp.rpc(:'c_b', format($$ select public.wc_request_demo(%L, 'AO', 10, 'tarde', null, 'Tentativa noutra organização')::text $$,
  pg_temp.v('acc_a'))), 5), 'PT404', 'D6: cliente B não pede DEMO na organização de A');
select is(left(pg_temp.rpc(:'c_op', $$ select public.wc_admin_demos(null)::text $$), 5), 'PT404',
  'D7: operador sem papel comercial não acede à consola comercial');
select is(left(pg_temp.rpc(:'c_com1', $$ select public.wc_admin_demos(null)::text $$), 5), 'PT404',
  'D8: comercial sem MFA (aal1) recusado');
select is(pg_temp.rpc(:'c_com', $$ select jsonb_array_length(public.wc_admin_demos('pedido'))::text $$), '1',
  'D9: comercial (aal2) vê a DEMO pendente');
select is(left(pg_temp.rpc(:'c_b', format($$ select public.wc_my_commercial(%L)::text $$, pg_temp.v('t1'))), 5), 'PT404',
  'D10: cliente B não lê o pedido de A');
select is(pg_temp.rpc(:'c_a', format($$ select public.wc_my_commercial(%L) -> 'demo' ->> 'status' $$, pg_temp.v('t1'))), 'pedido',
  'D11: cliente A acompanha a própria DEMO');

-- =============================================================================
-- T — aprovação, agendamento e realização
-- =============================================================================
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'agendado', null, now() + interval '2 days', null, 1)::text $$,
  pg_temp.v('t1'))), 5), 'PT422', 'T1: não agenda sem aprovação');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'recusado', null, null, null, 1)::text $$,
  pg_temp.v('t1'))), 5), 'PT422', 'T2: recusa exige motivo');
select is(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'aprovado', null, null, null, 1) ->> 'version' $$,
  pg_temp.v('t1'))), '2', 'T3: aprovação (versão 2)');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'agendado', null, now() + interval '2 days', null, 1)::text $$,
  pg_temp.v('t1'))), 5), 'PT409', 'T4: conflito de versão');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'agendado', null, now() - interval '1 hour', null, 2)::text $$,
  pg_temp.v('t1'))), 5), '22023', 'T5: agendamento no passado recusado');
select is(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'agendado', null, now() + interval '2 days', 'Sessão remota com dados fictícios', 2) ->> 'status' $$,
  pg_temp.v('t1'))), 'agendado', 'T6: DEMO agendada');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'agendado', null, now() + interval '3 days', null, 3)::text $$,
  pg_temp.v('t1'))), 5), 'PT422', 'T7: reagendamento exige motivo');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'realizado', null, null, null, 3)::text $$,
  pg_temp.v('t1'))), 5), 'PT422', 'T8: não marca como realizada antes da data');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_submit_feedback(%L, 5, 5, 5, null)::text $$, pg_temp.v('t1'))), 5), 'PT422',
  'F1: avaliação só depois da DEMO realizada');
update private.wc_demos set scheduled_at = now() - interval '1 hour' where ticket_id = pg_temp.v('t1')::uuid;
select is(pg_temp.rpc(:'c_com', format($$ select public.wc_admin_set_demo(%L, 'realizado', null, null, null, 3) ->> 'status' $$,
  pg_temp.v('t1'))), 'realizado', 'T9: DEMO realizada');
select is(pg_temp.rpc(:'c_a', format($$ select (public.wc_my_commercial(%L) ->> 'can_rate') $$, pg_temp.v('t1'))), 'true',
  'T10: cliente vê que pode avaliar');

-- =============================================================================
-- F — avaliação (padrão CSAT)
-- =============================================================================
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_submit_feedback(%L, 5, null, 4, null)::text $$, pg_temp.v('t1'))), 5), '22023',
  'F2: avaliação de DEMO exige a nota da demonstração');
select is(left(pg_temp.rpc(:'c_b', format($$ select public.wc_submit_feedback(%L, 5, 5, 5, null)::text $$, pg_temp.v('t1'))), 5), 'PT404',
  'F3: cliente B não avalia o pedido de A');
select is(pg_temp.rpc(:'c_a', format($$ select public.wc_submit_feedback(%L, 5, 4, 5, 'Demonstração clara.')::text $$, pg_temp.v('t1'))), '',
  'F4: cliente A avalia produto, demonstração e atendimento');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_submit_feedback(%L, 4, 4, 4, null)::text $$, pg_temp.v('t1'))), 5), 'PT409',
  'F5: uma avaliação por pedido');
select is(pg_temp.rpc(:'c_com', $$ select (public.wc_admin_feedback_summary() ->> 'count') || '/' || (public.wc_admin_feedback_summary() ->> 'demo_avg') $$),
  '1/4.00', 'F6: resumo comercial das avaliações');

-- =============================================================================
-- P — proposta com simulação
-- =============================================================================
select is(pg_temp.keep('prop1', pg_temp.rpc(:'c_a', format($$
  select public.wc_request_proposal(%L, 'Pedimos proposta conforme a simulação.', %L::jsonb)::text $$,
  pg_temp.v('acc_a'), pg_temp.sim(918000)))) ~ '"reference": "KG-', true, 'P1: pedido de proposta com simulação');
select is((select t.type::text || '/' || s.first_year::text || '/' || s.catalog_version
           from private.wc_simulations s join public.tickets t on t.id = s.ticket_id
           where s.ticket_id = (pg_temp.v('prop1')::jsonb ->> 'id')::uuid), 'informacoes_hcm/918000/3.1',
  'P2: simulação guardada no pedido G1 `informacoes_hcm`');
select pg_temp.keep('n_hcm', (select count(*)::text from public.tickets where type = 'informacoes_hcm'));
select is(left(pg_temp.rpc(:'c_a', format($$
  select public.wc_request_proposal(%L, 'Totais incoerentes de teste.', %L::jsonb)::text $$,
  pg_temp.v('acc_a'), pg_temp.sim(999999))), 5) || '/' || (select count(*)::text from public.tickets where type = 'informacoes_hcm'),
  '22023/' || pg_temp.v('n_hcm'), 'P3: totais incoerentes recusados sem criar pedido');
select is(left(pg_temp.rpc(:'c_a', format($$
  select public.wc_request_proposal(%L, 'Linha negativa de teste.', %L::jsonb)::text $$,
  pg_temp.v('acc_a'), pg_temp.sim(918000, -1))), 5), '22023', 'P4: linha com montante negativo recusada');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.wc_submit_feedback(%L, 5, null, 5, null)::text $$,
  pg_temp.v('prop1')::jsonb ->> 'id')), 5), 'PT422', 'P5: avaliação da proposta só depois de enviada');
select is(pg_temp.rpc(:'c_com', format($$ select (public.wc_admin_commercial(%L) -> 'simulation' ->> 'tier_id') $$,
  pg_temp.v('prop1')::jsonb ->> 'id')), 'professional-100', 'P6: comercial vê a simulação do pedido');

-- =============================================================================
-- C — cancelamento do pedido G1 cancela a DEMO aberta
-- =============================================================================
select pg_temp.keep('t2', pg_temp.rpc(:'c_a', format($$
  select public.wc_request_demo(%L, 'BR', 40, 'indiferente', null, 'Segunda demonstração de teste.') ->> 'id' $$, pg_temp.v('acc_a'))));
select is(pg_temp.rpc(:'c_a', format($$ select public.change_ticket_status(%L, 'cancelado')::text $$, pg_temp.v('t2'))) ~ '^[0-9A-Z]{5}:', false,
  'C1: cliente cancela o pedido G1');
select is((select status || '/' || (select actor_role from private.wc_events e where e.ticket_id = d.ticket_id order by id desc limit 1)
           from private.wc_demos d where d.ticket_id = pg_temp.v('t2')::uuid), 'cancelado/sistema',
  'C2: DEMO cancelada pelo gatilho, com evento do sistema');

-- =============================================================================
-- U — auditoria e histórico
-- =============================================================================
select is((select count(*)::int from private.audit_log where action = 'wc_demo_requested'
           and after - 'country' = '{}'::jsonb), 2, 'U1: auditoria do pedido sem dados pessoais nem texto livre');
select ok(not has_table_privilege('portal_definer', 'private.wc_events', 'UPDATE')
          and not has_table_privilege('portal_definer', 'private.wc_events', 'DELETE')
          and not has_table_privilege('portal_definer', 'private.wc_feedback', 'UPDATE'),
  'U2: histórico e avaliações append-only');

select * from finish();
rollback;
