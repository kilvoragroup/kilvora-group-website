-- =============================================================================
-- KILVORA GROUP — KILVORA SERVICE DESK — Testes pgTAP da M6 / KG-G2
-- Cobertura: estrutura e superfície (S), tempo útil e calendários AO/BR (H), abertura pelo
-- cliente (C), isolamento e regra G1.R (X), fluxo do agente N1–N4 (A), validação P1 (P),
-- cancelamento (K), incidentes relacionados (L), monitorização SLA 80/100 (M), base de
-- conhecimento (B), notificações (N), configuração (G), indicadores e CSAT (D), revogação (R).
-- Pressupõe base sem arranque concluído (CI ou instância local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm   '{"sub":"60000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"g2-adm@example.test"}'
\set c_e1    '{"sub":"60000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal2","email":"g2-e1@example.test"}'
\set c_e1a1  '{"sub":"60000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal1","email":"g2-e1@example.test"}'
\set c_e2    '{"sub":"60000000-0000-4000-8000-0000000000e2","role":"authenticated","aal":"aal2","email":"g2-e2@example.test"}'
\set c_e3    '{"sub":"60000000-0000-4000-8000-0000000000e3","role":"authenticated","aal":"aal2","email":"g2-e3@example.test"}'
\set c_e4    '{"sub":"60000000-0000-4000-8000-0000000000e4","role":"authenticated","aal":"aal2","email":"g2-e4@example.test"}'
\set c_e5    '{"sub":"60000000-0000-4000-8000-0000000000e5","role":"authenticated","aal":"aal2","email":"g2-e5@example.test"}'
\set c_a     '{"sub":"60000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"g2-a@example.test"}'
\set c_b     '{"sub":"60000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"g2-b@example.test"}'
\set c_c     '{"sub":"60000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"g2-c@example.test"}'
\set c_d     '{"sub":"60000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal1","email":"g2-d@example.test"}'
\set c_f     '{"sub":"60000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1","email":"g2-f@example.test"}'

select plan(178);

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

-- Pessoal interno: provisionamento pelo admin, registo por convite e papel base operador.
create function pg_temp.mk_staff(p_admin text, p_id uuid, p_email text, p_name text)
  returns text language plpgsql as $fn$
declare
  r1 text;
  r2 text;
begin
  r1 := pg_temp.try_as('authenticated', p_admin, format('select public.admin_provision_staff(%L)', p_email));
  perform pg_temp.new_user(p_id, p_email, jsonb_build_object('full_name', p_name), true);
  r2 := pg_temp.try_as('authenticated', p_admin, format('select public.grant_role(%L, ''operador'')', p_id));
  return r1 || '/' || r2;
end
$fn$;

create function pg_temp.tk(p_key text) returns private.sd_tickets language sql stable as $fn$
  select * from private.sd_tickets where id = pg_temp.v(p_key)::uuid
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: admin (D13), cinco membros do pessoal, duas equipas e seis clientes
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('g2-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('60000000-0000-4000-8000-0000000000ad', 'g2-adm@example.test', '{"full_name":"Admin G2"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', '60000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('60000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('60000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select is(
  pg_temp.mk_staff(:'c_adm', '60000000-0000-4000-8000-0000000000e1', 'g2-e1@example.test', 'Agente N1 HCM') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '60000000-0000-4000-8000-0000000000e2', 'g2-e2@example.test', 'Agente N2 HCM') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '60000000-0000-4000-8000-0000000000e3', 'g2-e3@example.test', 'Agente N1 POS') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '60000000-0000-4000-8000-0000000000e4', 'g2-e4@example.test', 'Gestor Suporte') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '60000000-0000-4000-8000-0000000000e5', 'g2-e5@example.test', 'Operador sem suporte'),
  'ok/ok ok/ok ok/ok ok/ok ok/ok', 'fixture: cinco operadores provisionados');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('teamH', public.admin_create_team('sd-hcm', 'Suporte HCM', 'hcm')::text),
                         ('teamP', public.admin_create_team('sd-pos', 'Suporte POS', 'pos')::text)
$$), 'ok', 'fixture: equipas HCM e POS');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_set_team_member(pg_temp.v('teamH')::uuid, '60000000-0000-4000-8000-0000000000e1', true),
         public.admin_set_team_member(pg_temp.v('teamH')::uuid, '60000000-0000-4000-8000-0000000000e2', true),
         public.admin_set_team_member(pg_temp.v('teamP')::uuid, '60000000-0000-4000-8000-0000000000e3', true)
$$), 'ok', 'fixture: membros das equipas');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values
    ('ra_e1', public.admin_grant_role_assignment('60000000-0000-4000-8000-0000000000e1', 'sd_n1', pg_temp.v('teamH')::uuid, 'Teste G2')::text),
    ('ra_e2', public.admin_grant_role_assignment('60000000-0000-4000-8000-0000000000e2', 'sd_n2', pg_temp.v('teamH')::uuid, 'Teste G2')::text),
    ('ra_e3', public.admin_grant_role_assignment('60000000-0000-4000-8000-0000000000e3', 'sd_n1', pg_temp.v('teamP')::uuid, 'Teste G2')::text),
    ('ra_e4', public.admin_grant_role_assignment('60000000-0000-4000-8000-0000000000e4', 'sd_manager', null, 'Teste G2')::text)
$$), 'ok', 'fixture: papéis sd_n1/sd_n2/sd_manager');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_upsert_service('hcm_suporte', 'hcm', 'Kilvora HCM — Suporte',
    'Incidentes e solicitações do Kilvora HCM.', pg_temp.v('teamH')::uuid, true)
$$), 'ok', 'fixture: fila por omissão do serviço HCM = equipa HCM');

select pg_temp.new_user('60000000-0000-4000-8000-0000000000a1', 'g2-a@example.test', '{"company":"Org A","full_name":"Cliente A"}');
select pg_temp.new_user('60000000-0000-4000-8000-0000000000b1', 'g2-b@example.test', '{"company":"Org B","full_name":"Cliente B"}');
select pg_temp.new_user('60000000-0000-4000-8000-0000000000c1', 'g2-c@example.test', '{"company":"Org C","full_name":"Cliente C"}');
select pg_temp.new_user('60000000-0000-4000-8000-0000000000d1', 'g2-d@example.test', '{"company":"Org D","full_name":"Cliente D"}');
select pg_temp.new_user('60000000-0000-4000-8000-0000000000f1', 'g2-f@example.test', '{"company":"Org F","full_name":"Cliente F"}');
insert into ctx
  select 'org' || upper(left(right(m.user_id::text, 2), 1)), m.account_id::text
  from public.account_members m
  where m.user_id in ('60000000-0000-4000-8000-0000000000a1', '60000000-0000-4000-8000-0000000000b1',
                      '60000000-0000-4000-8000-0000000000c1', '60000000-0000-4000-8000-0000000000d1',
                      '60000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from ctx where k in ('orgA', 'orgB', 'orgC', 'orgD', 'orgF')), 5,
  'fixture: cinco clientes, cada um titular da sua organização');

-- C entra na organização A como membro (sem acesso a todos os pedidos: regra G1.R).
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('inv', public.invite_account_member(pg_temp.v('orgA')::uuid, 'g2-c@example.test')::text)
$$), 'ok', 'fixture: A convida C');
select is(pg_temp.try_as('authenticated', :'c_c', $$
  select public.accept_account_invitation(pg_temp.v('inv')::uuid)
$$), 'ok', 'fixture: C aceita e é membro de A');

-- =============================================================================
-- S — estrutura e superfície
-- =============================================================================
select is_empty($$
  select c.relname::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'sd\_%'
    and (not c.relrowsecurity
         or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'))
$$, 'S1: as 14 tabelas sd_* são privadas, com RLS e sem privilégios para os papéis da API');

select is((select count(*)::int from pg_policies
           where schemaname in ('public', 'private')
             and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S2: políticas para papéis da API inalteradas (12): nenhuma tabela nova na REST/GraphQL');

select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'sd\_%'
    and (not p.prosecdef or pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'))
$$, 'S3: RPCs sd_* SECURITY DEFINER, dono portal_definer, search_path vazio, EXECUTE só authenticated');

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'sd\_%'), 48,
  'S4: exactamente 48 RPCs sd_* (sem sobrecargas)');

select is(left(pg_temp.try_as('anon', null, $$ select * from public.sd_service_catalog() $$), 5), '42501',
  'S5: anon não executa RPCs do Service Desk');

select is_empty($$
  select table_name || '.' || column_name from information_schema.columns
  where table_schema = 'private' and table_name like 'sd\_%'
    and (column_name ilike '%attach%' or column_name ilike '%anexo%' or column_name ilike '%object%'
         or column_name ilike '%storage%' or column_name ilike '%file%')
$$, 'S6: anexos bloqueados — nenhuma coluna de anexo/objecto/ficheiro');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'sd\_%'
    and has_table_privilege('portal_definer', c.oid, 'DELETE,TRUNCATE')
$$, 'S7: portal_definer sem DELETE/TRUNCATE em tabelas sd_* (feriados por remoção lógica)');

select ok((select pg_get_constraintdef(oid) like '%sd_kb_article%' from pg_constraint
           where conname = 'audit_log_entity_type_valid'),
  'S8: auditoria aceita as novas entidades do suporte');

select ok((select count(*) from private.sd_calendars) = 2
          and (select count(*) from private.sd_sla_policies where version = 1) = 3
          and (select count(*) from private.sd_sla_targets) = 12
          and (select count(*) from private.sd_services) = 4,
  'S9: dados de referência — 2 calendários, 3 políticas v1 com 12 metas, 4 serviços');

select is(left(pg_temp.try_as('authenticated', :'c_a', $$ select count(*) from private.sd_tickets $$), 5), '42501',
  'S10: a API não lê tabelas privadas do suporte');

select is(pg_temp.try_as('authenticated', :'c_adm', $$ select public.sd_admin_remove_holiday('ao_luanda', '2026-01-01') $$),
  'PT422:past_holiday', 'S11: feriados passados não se removem (prazos já calculados preservados)');

-- =============================================================================
-- H — tempo útil (calendário de teste 09–17 UTC; AO/BR reais)
-- =============================================================================
insert into private.sd_calendars (code, name, timezone, work_start, work_end, work_days)
values ('teste_utc', 'Teste UTC 09–17', 'UTC', '09:00', '17:00', array[1, 2, 3, 4, 5]),
       ('teste_24x7', 'Teste contínuo', 'UTC', '00:00', '24:00', array[1, 2, 3, 4, 5, 6, 7]);

select is(private.sd_due(private.sd_current_policy('standard'), 'P2', 'primeira_resposta',
                         '2027-01-08 16:00+00', 'teste_utc'),
  '2027-01-11 16:00+00'::timestamptz, 'H1: P2 Standard aberto sexta 16h → segunda 16h (1 dia útil)');

insert into private.sd_calendar_holidays (calendar_code, day, name) values ('teste_utc', '2027-01-11', 'Feriado teste');
select is(private.sd_due(private.sd_current_policy('standard'), 'P2', 'primeira_resposta',
                         '2027-01-08 16:00+00', 'teste_utc'),
  '2027-01-12 16:00+00'::timestamptz, 'H2: segunda feriado → terça 16h');

update private.sd_calendar_holidays set active = false, removed_at = now()
  where calendar_code = 'teste_utc' and day = '2027-01-11';
select is(private.sd_add_business_minutes('2027-01-08 16:00+00', 480, 'teste_utc'),
  '2027-01-11 16:00+00'::timestamptz, 'H3: feriado removido logicamente deixa de contar');

select is(private.sd_add_business_minutes('2027-01-09 10:00+00', 60, 'teste_utc'),
  '2027-01-11 10:00+00'::timestamptz, 'H4: início ao sábado conta a partir de segunda 09h');

select is(private.sd_business_minutes_between('2027-01-08 16:00+00', '2027-01-11 10:00+00', 'teste_utc'), 120,
  'H5: minutos úteis entre sexta 16h e segunda 10h = 120');

select is(private.sd_due(private.sd_current_policy('standard'), 'P1', 'primeira_resposta',
                         '2027-01-11 09:00+00', 'ao_luanda'),
  '2027-01-12 08:00+00'::timestamptz, 'H6: Luanda 08–17 — P1 (8h úteis) seg. 10h → ter. 09h locais');

select is(private.sd_due(private.sd_current_policy('standard'), 'P2', 'primeira_resposta',
                         '2027-01-11 12:00+00', 'br_sao_paulo'),
  '2027-01-11 21:00+00'::timestamptz, 'H7: São Paulo 09–18 — 1 dia útil = 9h (seg. 09h → seg. 18h locais)');

select is(private.sd_add_business_minutes('2027-02-03 15:00+00', 480, 'ao_luanda'),
  '2027-02-05 14:00+00'::timestamptz, 'H8: feriado AO (4 de Fevereiro) é saltado');

select is(private.sd_priority('alto', 'alta') || private.sd_priority('alto', 'media') ||
          private.sd_priority('medio', 'media') || private.sd_priority('baixo', 'baixa'),
  'P1P2P3P4', 'H9: matriz impacto × urgência');

-- =============================================================================
-- C — abertura pelo cliente (RF03)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('t1', public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Erro no processamento salarial', 'O processamento de Janeiro falha ao fechar o período.', 'alto', 'media',
    '61000000-0000-4000-8000-000000000001') ->> 'id')
$$), 'ok', 'C1: o titular abre um incidente');

select is(pg_temp.val_as('authenticated', :'c_a', $$
  select (public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Erro no processamento salarial', 'O processamento de Janeiro falha ao fechar o período.', 'alto', 'media',
    '61000000-0000-4000-8000-000000000001') ->> 'id') = pg_temp.v('t1')
$$), 'true', 'C2: idempotência — a mesma chave devolve o mesmo pedido');

select ok((select reference ~ '^SD-[0-9]{4}-[0-9]{6}$' and priority = 'P2' and priority_validated
                  and tier = 'standard' and calendar_code = 'ao_luanda' and status = 'aberto'
                  and team_id = pg_temp.v('teamH')::uuid and first_response_due_at > created_at
           from pg_temp.tk('t1')),
  'C3: referência, prioridade pela matriz, SLA standard AO, fila por omissão e prazo calculado');

select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', 'licenca',
    'Assunto válido', 'Descrição suficientemente longa.', 'alto', 'media', gen_random_uuid())
$$), '22023:invalid_category', 'C4: incidente não tem categoria');

select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'solicitacao', null,
    'Assunto válido', 'Descrição suficientemente longa.', 'alto', 'media', gen_random_uuid())
$$), '22023:invalid_category', 'C5: solicitação exige categoria');

select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Assunto válido', 'Descrição suficientemente longa.', 'critico', 'media', gen_random_uuid())
$$), '22023:invalid_impact', 'C6: impacto inválido');

select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Assunto válido', 'Descrição suficientemente longa.', 'alto', 'media', null)
$$), '22023:invalid_idempotency_key', 'C7: chave de idempotência obrigatória');

select is(pg_temp.try_as('authenticated', :'c_b', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Assunto válido', 'Descrição suficientemente longa.', 'alto', 'media', gen_random_uuid())
$$), 'PT404:not_found_or_forbidden', 'C8: empresa B não abre pedidos na organização A');

select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Assunto válido', 'Descrição suficientemente longa.', 'alto', 'media', gen_random_uuid())
$$), '42501:not_a_client', 'C9: pessoal interno não abre pedidos como cliente');

select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('t2', public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Sistema indisponível', 'Ninguém consegue entrar no HCM desde as 08h.', 'alto', 'alta', gen_random_uuid()) ->> 'id'),
    ('t3', public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'pos_suporte', 'solicitacao', 'licenca',
    'Licença adicional POS', 'Precisamos de mais uma licença para a loja 2.', 'baixo', 'baixa', gen_random_uuid()) ->> 'id'),
    ('t4', public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Relatório lento', 'O relatório de férias demora vários minutos.', 'medio', 'media', gen_random_uuid()) ->> 'id')
$$), 'ok', 'C10: P1, solicitação POS sem fila e incidente P3');

select ok((select priority = 'P1' and not priority_validated from pg_temp.tk('t2'))
          and (select team_id is null and priority = 'P4' from pg_temp.tk('t3')),
  'C11: P1 aguarda validação do agente; serviço sem fila fica em triagem geral');

select is(pg_temp.try_as('authenticated', :'c_d', $$
  do $d$ begin
    for i in 1..5 loop
      perform public.sd_create_ticket(pg_temp.v('orgD')::uuid, 'hcm_suporte', 'incidente', null,
        'Pedido em série', 'Descrição suficientemente longa.', 'baixo', 'baixa', gen_random_uuid());
    end loop;
  end $d$
$$), 'ok', 'C12: cinco pedidos numa hora são aceites');
select is(pg_temp.try_as('authenticated', :'c_d', $$
  select public.sd_create_ticket(pg_temp.v('orgD')::uuid, 'hcm_suporte', 'incidente', null,
    'Pedido em série', 'Descrição suficientemente longa.', 'baixo', 'baixa', gen_random_uuid())
$$), 'PT429:rate_limited', 'C13: o sexto pedido na mesma hora é limitado');

select ok(not exists (select 1 from jsonb_object_keys(
            pg_temp.val_as('authenticated', :'c_a', $$ select public.sd_client_ticket(pg_temp.v('t1')::uuid)::text $$)::jsonb) k
          where k in ('team_id', 'assignee_id', 'support_level', 'version', 'first_response_breached', 'tier')),
  'C14: o detalhe do cliente não expõe equipa, responsável, nível, versão nem indicadores internos');

-- =============================================================================
-- X — isolamento (empresa A vs B, utilizador sem vínculo, membro G1.R, equipa alheia)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_b', $$ select public.sd_client_ticket(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X1: empresa B não lê o pedido de A');
select is(pg_temp.try_as('authenticated', :'c_b', $$ select * from public.sd_my_tickets(pg_temp.v('orgA')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X2: empresa B não lista pedidos de A');
select is(pg_temp.try_as('authenticated', :'c_b', $$ select * from public.sd_public_messages(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X3: empresa B não lê mensagens de A');
select is(pg_temp.try_as('authenticated', :'c_b', $$ select public.sd_client_reply(pg_temp.v('t1')::uuid, 'Intrusão') $$),
  'PT404:not_found_or_forbidden', 'X4: empresa B não responde em pedidos de A');
select is(pg_temp.try_as('authenticated', :'c_f', $$ select public.sd_client_ticket(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X5: utilizador sem vínculo não lê o pedido');
select is(pg_temp.try_as('authenticated', :'c_c', $$ select public.sd_client_ticket(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X6: G1.R — o membro não vê pedidos de outros membros');
select is(pg_temp.val_as('authenticated', :'c_c', $$ select count(*) from public.sd_my_tickets(pg_temp.v('orgA')::uuid) $$),
  '0', 'X7: G1.R — a lista do membro só tem os seus pedidos');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.set_member_ticket_access(pg_temp.v('orgA')::uuid, '60000000-0000-4000-8000-0000000000c1', true)
$$), 'ok', 'X8: o titular autoriza C a ver todos os pedidos');
select is(pg_temp.val_as('authenticated', :'c_c', $$
  select (public.sd_client_ticket(pg_temp.v('t1')::uuid) ->> 'can_cancel')
$$), 'false', 'X9: com autorização C vê o pedido, mas não o pode cancelar');
select is(pg_temp.try_as('authenticated', :'c_c', $$ select public.sd_client_cancel(pg_temp.v('t1')::uuid, 'Sem motivo real') $$),
  'PT422:transition_not_allowed', 'X10: o membro autorizado não cancela pedidos de outros');
select is(pg_temp.try_as('authenticated', :'c_e3', $$ select public.sd_staff_ticket(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X11: técnico de outra equipa não vê o pedido');
select is(pg_temp.val_as('authenticated', :'c_e3', $$
  select string_agg(reference, ',') filter (where id = pg_temp.v('t1')::uuid) is null
     and bool_or(id = pg_temp.v('t3')::uuid) from public.sd_queue('abertos')
$$), 'true', 'X12: a fila do técnico POS tem a triagem geral e não tem pedidos HCM');
select is(pg_temp.try_as('authenticated', :'c_e5', $$ select * from public.sd_queue('abertos') $$),
  'PT404:not_found_or_forbidden', 'X13: operador sem papel de suporte não entra no Agent Workspace');
select is(pg_temp.try_as('authenticated', :'c_e1a1', $$ select * from public.sd_queue('abertos') $$),
  'PT404:not_found_or_forbidden', 'X14: agente sem MFA (aal1) recusado');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_staff_ticket(pg_temp.v('t1')::uuid) $$),
  'PT404:not_found_or_forbidden', 'X15: cliente não usa RPCs do agente');
select is(left(pg_temp.try_as('authenticated', :'c_a', $$
  update private.sd_tickets set account_id = pg_temp.v('orgB')::uuid where id = pg_temp.v('t1')::uuid
$$), 5), '42501', 'X16: mudança de organização pela API recusada');
select is(pg_temp.try_as('postgres', null, $$
  update private.sd_tickets set account_id = pg_temp.v('orgB')::uuid where id = pg_temp.v('t1')::uuid
$$), '42501:sd_ticket_immutable_column', 'X17: a organização de um pedido é imutável mesmo para o dono');
select is(pg_temp.try_as('authenticated', :'c_e1', $$ select public.sd_queue('todos') $$),
  '22023:invalid_view', 'X18: vista de fila inválida');

-- =============================================================================
-- A — fluxo do agente (triagem, atribuição, nível, espera, resolução, reabertura, CSAT)
-- =============================================================================
select is(pg_temp.val_as('authenticated', :'c_e1', $$
  select (public.sd_agent_context() ->> 'level') || '/' || (public.sd_agent_context() -> 'teams' -> 0 ->> 'code')
$$), '1/sd-hcm', 'A1: contexto do agente — nível N1, equipa HCM');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_triage(pg_temp.v('t1')::uuid, 'alto', 'media', null, null, 99)
$$), 'PT409:version_conflict', 'A2: concorrência optimista — versão desactualizada recusada');
select is(pg_temp.val_as('authenticated', :'c_e1', $$
  select public.sd_triage(pg_temp.v('t1')::uuid, 'alto', 'media', null, null, 1)
$$), '2', 'A3: triagem pela matriz');
select is((select status from pg_temp.tk('t1')), 'triagem', 'A4: aberto → triagem');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_triage(pg_temp.v('t1')::uuid, 'alto', 'media', 'P1', null, null)
$$), 'PT422:reason_required', 'A5: prioridade fora da matriz exige motivo');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_assign(pg_temp.v('t1')::uuid, null, '60000000-0000-4000-8000-0000000000e2', null, null)
$$), 'PT422:assign_others_forbidden', 'A6: um agente não atribui pedidos a outros');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_assign(pg_temp.v('t1')::uuid, pg_temp.v('teamP')::uuid, null, 'Transferência indevida', null)
$$), 'PT422:team_product_mismatch', 'A7: transferência para equipa de outro produto recusada');
select is(pg_temp.val_as('authenticated', :'c_e1', $$
  select public.sd_assign(pg_temp.v('t1')::uuid, null, '60000000-0000-4000-8000-0000000000e1', null, 2)
$$), '3', 'A8: o agente assume o pedido');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_set_status(pg_temp.v('t1')::uuid, 'em_tratamento', null, 3)
$$), 'ok', 'A9: atribuido → em_tratamento');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_add_note(pg_temp.v('t1')::uuid, 'Nota interna confidencial sobre a base de dados.')
$$), 'ok', 'A10: nota interna');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) from public.sd_public_messages(pg_temp.v('t1')::uuid) where body like '%confidencial%'
$$), '0', 'A11: o cliente não lê notas internas');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select count(*) from public.sd_client_events(pg_temp.v('t1')::uuid)
  where event_type in ('note_added', 'triaged', 'assigned', 'first_response')
$$), '0', 'A12: o cliente não vê eventos internos');
select is(left(pg_temp.try_as('authenticated', :'c_a', $$ select count(*) from private.sd_internal_notes $$), 5), '42501',
  'A13: notas internas inacessíveis pela API');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_agent_reply(pg_temp.v('t1')::uuid, 'Estamos a analisar o fecho do período.')
$$), 'ok', 'A14: primeira resposta pública do agente');
select ok((select first_responded_at is not null and not first_response_breached from pg_temp.tk('t1')),
  'A15: a primeira resposta humana encerra o relógio, dentro do prazo');
select is(pg_temp.try_as('postgres', null, $$
  update private.sd_tickets set first_responded_at = now() + interval '1 hour' where id = pg_temp.v('t1')::uuid
$$), '42501:sd_first_response_preserved', 'A16: a primeira resposta nunca é reescrita');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select coalesce(author_name, '(oculto)') from public.sd_public_messages(pg_temp.v('t1')::uuid) where from_staff
$$), '(oculto)', 'A17: o cliente não vê a identidade do agente');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_resolve(pg_temp.v('t1')::uuid, 'Solução aplicada ao período.', null)
$$), 'PT422:level_insufficient', 'A18: N1 não resolve (resolução exige N2+)');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_escalate(pg_temp.v('t1')::uuid, 2, null, null)
$$), 'PT422:reason_required', 'A19: escalonamento exige motivo');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_escalate(pg_temp.v('t1')::uuid, 1, 'Motivo qualquer', null)
$$), '22023:invalid_level', 'A20: escalonamento só para nível superior');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_escalate(pg_temp.v('t1')::uuid, 2, 'Exige análise de N2 ao motor salarial', null)
$$), 'ok', 'A21: escalonamento N1 → N2');
select ok((select support_level = 2 and assignee_id is null and status = 'triagem' from pg_temp.tk('t1')),
  'A22: responsável sem nível suficiente é retirado; pedido volta à triagem');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_agent_reply(pg_temp.v('t1')::uuid, 'Tentativa após escalonamento.')
$$), 'PT404:not_found_or_forbidden', 'A23: N1 deixa de tratar o pedido escalonado');
select ok(exists (select 1 from private.sd_notifications
                  where recipient_id = '60000000-0000-4000-8000-0000000000e4' and kind = 'escalonado'
                    and ticket_id = pg_temp.v('t1')::uuid),
  'A24: a gestão é notificada do escalonamento');
select is(pg_temp.try_as('authenticated', :'c_e4', $$
  select public.sd_assign(pg_temp.v('t1')::uuid, null, '60000000-0000-4000-8000-0000000000e1', null, null)
$$), 'PT422:assignee_not_eligible', 'A25: atribuição a agente sem nível recusada');
select is(pg_temp.try_as('authenticated', :'c_e4', $$
  select public.sd_assign(pg_temp.v('t1')::uuid, null, '60000000-0000-4000-8000-0000000000e2', null, null)
$$), 'ok', 'A26: a gestão atribui ao agente N2 da equipa');
select ok(exists (select 1 from private.sd_notifications
                  where recipient_id = '60000000-0000-4000-8000-0000000000e2' and kind = 'atribuido'),
  'A27: o agente atribuído é notificado');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_set_status(pg_temp.v('t1')::uuid, 'em_tratamento', null, null)
$$), 'ok', 'A28: N2 inicia o tratamento');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_set_status(pg_temp.v('t1')::uuid, 'em_espera', null, null)
$$), 'PT422:reason_required', 'A29: espera exige motivo');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_set_status(pg_temp.v('t1')::uuid, 'em_espera', 'Aguarda exportação do período', null)
$$), 'ok', 'A30: em_tratamento → em_espera');
select ok((select status = 'em_espera' and paused_at is null from pg_temp.tk('t1')),
  'A31: sem pausa do relógio (a política v1 não o permite)');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_set_status(pg_temp.v('t1')::uuid, 'resolvido', null, null)
$$), 'PT422:transition_not_allowed', 'A32: transições fora do fluxo recusadas');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_client_reply(pg_temp.v('t1')::uuid, 'Segue a exportação pedida.')
$$), 'ok', 'A33: o cliente responde');
select is((select status from pg_temp.tk('t1')), 'em_tratamento', 'A34: a resposta do cliente retoma o tratamento');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_resolve(pg_temp.v('t1')::uuid, '   ', null)
$$), 'PT422:solution_required', 'A35: resolução exige solução registada');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_resolve(pg_temp.v('t1')::uuid, 'Parâmetro de fecho corrigido no módulo salarial.', null)
$$), 'ok', 'A36: N2 resolve');
select ok(exists (select 1 from private.sd_notifications
                  where recipient_id = '60000000-0000-4000-8000-0000000000a1' and kind = 'resolvido'),
  'A37: o cliente é notificado da resolução');
select is(pg_temp.try_as('authenticated', :'c_b', $$ select public.sd_submit_survey(pg_temp.v('t1')::uuid, 5, null) $$),
  'PT404:not_found_or_forbidden', 'A38: outra empresa não avalia');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_submit_survey(pg_temp.v('t1')::uuid, 6, null) $$),
  '22023:invalid_rating', 'A39: avaliação 1–5');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_submit_survey(pg_temp.v('t1')::uuid, 5, 'Rápido') $$),
  'ok', 'A40: CSAT registado');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_submit_survey(pg_temp.v('t1')::uuid, 4, null) $$),
  'PT409:already_rated', 'A41: uma avaliação por ciclo de resolução');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_client_reopen(pg_temp.v('t1')::uuid, null) $$),
  'PT422:reason_required', 'A42: reabertura exige motivo');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_client_reopen(pg_temp.v('t1')::uuid, 'O erro voltou no fecho de Fevereiro')
$$), 'ok', 'A43: o cliente reabre');
select ok((select cycle = 2 and status = 'em_tratamento' and first_responded_at is not null
                  and resolution_summary is null and resolved_at is null from pg_temp.tk('t1')),
  'A44: reabertura cria novo ciclo; primeira resposta preservada');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_resolve(pg_temp.v('t1')::uuid, 'Correcção definitiva aplicada a todos os períodos.', null)
$$), 'ok', 'A45: nova resolução no ciclo 2');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_submit_survey(pg_temp.v('t1')::uuid, 2, null) $$),
  'ok', 'A46: nova avaliação no novo ciclo');
select is(pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_close(pg_temp.v('t1')::uuid, null) $$),
  'ok', 'A47: resolvido → encerrado');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_client_reply(pg_temp.v('t1')::uuid, 'Mais uma coisa') $$),
  'PT409:ticket_closed', 'A48: pedido encerrado não aceita mensagens');
select is(pg_temp.val_as('authenticated', :'c_e2', $$
  select count(*) from public.sd_staff_timeline(pg_temp.v('t1')::uuid) where entry = 'nota'
$$), '1', 'A49: o agente vê a nota interna na cronologia');

-- =============================================================================
-- P — validação de P1 pelo agente
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_triage(pg_temp.v('t2')::uuid, 'alto', 'alta', null, null, null)
$$), 'ok', 'P1: o agente valida a P1');
select ok((select priority = 'P1' and priority_validated and status = 'triagem' from pg_temp.tk('t2')),
  'P2: P1 validada');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_triage(pg_temp.v('t2')::uuid, 'alto', 'alta', 'P3', null, null)
$$), 'PT422:reason_required', 'P3: baixar uma prioridade validada exige motivo');

-- =============================================================================
-- K — cancelamento
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_client_cancel(pg_temp.v('t3')::uuid, null) $$),
  'PT422:reason_required', 'K1: cancelamento exige motivo');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.sd_client_cancel(pg_temp.v('t3')::uuid, 'Licença já não é necessária')
$$), 'ok', 'K2: o requerente cancela');
select is(pg_temp.try_as('authenticated', :'c_e4', $$
  select public.sd_staff_cancel(pg_temp.v('t3')::uuid, 'Duplicado')
$$), 'PT422:transition_not_allowed', 'K3: pedido cancelado não volta a ser cancelado');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_staff_cancel(pg_temp.v('t4')::uuid, 'Sem fundamento')
$$), 'PT404:not_found_or_forbidden', 'K4: só a gestão cancela pelo lado interno');

-- =============================================================================
-- L — incidentes relacionados (um nível)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_link_incident(pg_temp.v('t4')::uuid, pg_temp.v('t2')::uuid, null)
$$), 'ok', 'L1: incidente ligado ao incidente principal');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_link_incident(pg_temp.v('t2')::uuid, pg_temp.v('t4')::uuid, null)
$$), 'PT422:link_depth', 'L2: sem cadeias nem ciclos');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_link_incident(pg_temp.v('t4')::uuid, pg_temp.v('t3')::uuid, null)
$$), 'PT422:not_incident', 'L3: só incidentes se relacionam');

-- =============================================================================
-- M — monitorização SLA (80% e 100%, deduplicada; violações preservadas)
-- =============================================================================
insert into private.sd_tickets (id, reference, account_id, requester_id, service_code, product, kind, subject,
  description, impact, urgency, priority, status, team_id, tier, calendar_code, sla_policy_id,
  first_response_due_at, created_at, cycle_started_at, idempotency_key)
values
  ('62000000-0000-4000-8000-000000000005', 'SD-2027-900005', pg_temp.v('orgA')::uuid,
   '60000000-0000-4000-8000-0000000000a1', 'hcm_suporte', 'hcm', 'incidente', 'Prazo a 90%',
   'Pedido sintético para o limiar de 80%.', 'medio', 'media', 'P3', 'aberto', pg_temp.v('teamH')::uuid,
   'standard', 'teste_24x7', private.sd_current_policy('standard'), now() + interval '1 hour',
   now() - interval '9 hours', now() - interval '9 hours', gen_random_uuid()),
  ('62000000-0000-4000-8000-000000000006', 'SD-2027-900006', pg_temp.v('orgA')::uuid,
   '60000000-0000-4000-8000-0000000000a1', 'hcm_suporte', 'hcm', 'incidente', 'Prazo vencido',
   'Pedido sintético para o limiar de 100%.', 'medio', 'media', 'P3', 'aberto', pg_temp.v('teamH')::uuid,
   'standard', 'teste_24x7', private.sd_current_policy('standard'), now() - interval '1 minute',
   now() - interval '2 hours', now() - interval '2 hours', gen_random_uuid());
insert into ctx values ('t5', '62000000-0000-4000-8000-000000000005'), ('t6', '62000000-0000-4000-8000-000000000006');

select is(pg_temp.try_as('authenticated', :'c_e1', $$ select public.sd_sla_scan() $$),
  'PT404:not_found_or_forbidden', 'M1: só a gestão executa a monitorização');
select is(pg_temp.val_as('authenticated', :'c_e4', $$ select public.sd_sla_scan() $$), '2',
  'M2: um alerta de 80% e um de 100%');
select ok((select first_response_breached from pg_temp.tk('t6'))
          and not (select first_response_breached from pg_temp.tk('t5')),
  'M3: a 100% a violação fica registada');
select is(pg_temp.val_as('authenticated', :'c_e4', $$ select public.sd_sla_scan() $$), '0',
  'M4: alertas deduplicados por pedido, métrica, limiar e ciclo');
select is(pg_temp.try_as('postgres', null, $$
  update private.sd_tickets set first_response_breached = false where id = pg_temp.v('t6')::uuid
$$), '42501:sd_sla_breach_preserved', 'M5: uma violação nunca se apaga');
select is(pg_temp.val_as('authenticated', :'c_e4', $$
  select string_agg(sla_state, ',' order by reference) from public.sd_queue('abertos')
  where id in (pg_temp.v('t5')::uuid, pg_temp.v('t6')::uuid)
$$), 'aviso,vencido', 'M6: estado SLA na fila (aviso a 80%, vencido a 100%)');
select is((select count(*)::int from private.sd_notifications
           where kind = 'sla_100' and ticket_id = pg_temp.v('t6')::uuid
             and recipient_id in ('60000000-0000-4000-8000-0000000000e1', '60000000-0000-4000-8000-0000000000e2',
                                  '60000000-0000-4000-8000-0000000000e4')), 2,
  'M7: alerta de 100% notifica a equipa uma vez (o gestor que executa não se notifica a si próprio)');
select is(pg_temp.val_as('authenticated', :'c_e1', $$
  select (public.sd_staff_ticket(pg_temp.v('t6')::uuid) ->> 'first_response_remaining_minutes')::int < 0
$$), 'true', 'M8: minutos úteis restantes negativos quando vencido');

-- =============================================================================
-- B — base de conhecimento (rascunho → revisão → publicação; visibilidade)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  insert into ctx values ('kb1', public.sd_kb_save(null, 'como-repor-senha', 'Como repor a senha',
    'Abra o portal, escolha Esqueci a senha e siga as instruções enviadas.', 'geral', 'publico')::text)
$$), 'ok', 'B1: o agente cria um rascunho');
select is(pg_temp.val_as('authenticated', :'c_a', $$ select count(*) from public.sd_kb_search('senha', null) $$),
  '0', 'B2: rascunhos não são visíveis');
select is(pg_temp.try_as('authenticated', :'c_e1', $$ select public.sd_kb_submit(pg_temp.v('kb1')::uuid) $$),
  'ok', 'B3: submissão para revisão');
select ok(exists (select 1 from private.sd_notifications
                  where recipient_id = '60000000-0000-4000-8000-0000000000e4' and kind = 'kb_revisao'),
  'B4: a gestão é notificada da revisão pendente');
select is(pg_temp.try_as('authenticated', :'c_e1', $$ select public.sd_kb_review(pg_temp.v('kb1')::uuid, true, null) $$),
  'PT404:not_found_or_forbidden', 'B5: N1 não revê artigos');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  insert into ctx values ('kb2', public.sd_kb_save(null, 'diagnostico-interno-hcm', 'Diagnóstico interno HCM',
    'Consultar os registos do motor salarial antes de escalar para N3.', 'hcm', 'interno')::text)
$$), 'ok', 'B6: N2 cria um artigo interno');
select is(pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_kb_submit(pg_temp.v('kb2')::uuid) $$),
  'ok', 'B7: submissão do artigo interno');
select is(pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_kb_review(pg_temp.v('kb2')::uuid, true, null) $$),
  'PT422:self_review_forbidden', 'B8: o autor não revê o próprio artigo');
select is(pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_kb_review(pg_temp.v('kb1')::uuid, true, null) $$),
  'ok', 'B9: N2 aprova o artigo de outro autor');
select is(pg_temp.try_as('authenticated', :'c_e4', $$ select public.sd_kb_review(pg_temp.v('kb2')::uuid, true, null) $$),
  'ok', 'B10: a gestão aprova o artigo interno');
select is(pg_temp.val_as('authenticated', :'c_a', $$
  select string_agg(slug, ',' order by slug) from public.sd_kb_search(null, null)
$$), 'como-repor-senha', 'B11: o cliente só vê artigos públicos publicados');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select * from public.sd_kb_article('diagnostico-interno-hcm') $$),
  'PT404:not_found_or_forbidden', 'B12: artigo interno inacessível ao cliente');
select is(pg_temp.val_as('authenticated', :'c_e3', $$ select count(*) from public.sd_kb_search(null, null) $$),
  '2', 'B13: agentes vêem artigos públicos e internos');
select is(pg_temp.try_as('authenticated', :'c_e3', $$
  select public.sd_kb_save(pg_temp.v('kb1')::uuid, 'como-repor-senha', 'Título alterado',
    'Conteúdo alterado por quem não é autor.', 'geral', 'publico')
$$), 'PT404:not_found_or_forbidden', 'B14: só o autor ou a gestão editam');
select is(pg_temp.try_as('authenticated', :'c_e3', $$
  select public.sd_kb_save(null, 'como-repor-senha', 'Duplicado', 'Conteúdo duplicado com slug repetido.', 'geral', 'publico')
$$), 'PT409:slug_in_use', 'B15: slug único');
select is(pg_temp.try_as('authenticated', :'c_e1', $$
  select public.sd_kb_save(pg_temp.v('kb1')::uuid, 'como-repor-senha', 'Como repor a senha (v2)',
    'Abra o portal, escolha Esqueci a senha e confirme o código recebido.', 'geral', 'publico')
$$), 'ok', 'B16: editar um artigo publicado cria nova versão');
select ok((select status = 'rascunho' and version = 2 and reviewer_id is null from private.sd_kb_articles
           where id = pg_temp.v('kb1')::uuid),
  'B17: a nova versão volta a rascunho e exige nova revisão');
select is(pg_temp.try_as('authenticated', :'c_e1', $$ select public.sd_kb_submit(pg_temp.v('kb1')::uuid) $$)
          || ' ' ||
          pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_kb_review(pg_temp.v('kb1')::uuid, false, null) $$),
  'ok PT422:reason_required', 'B18: rejeição exige nota');
select is(pg_temp.try_as('postgres', null, $$
  update private.sd_kb_articles set status = 'publicado', reviewer_id = author_id, published_at = now()
  where id = pg_temp.v('kb1')::uuid
$$), '23514:new row for relation "sd_kb_articles" violates check constraint "sd_kb_articles_published_reviewed"',
  'B19: segregação de funções garantida pela tabela');

-- =============================================================================
-- N — notificações internas
-- =============================================================================
select ok(pg_temp.val_as('authenticated', :'c_e1', $$
  select count(*) from public.sd_my_notifications(100) where kind = 'novo' and unread
$$)::int >= 1, 'N1: o agente recebe novos pedidos da sua fila');
select ok(pg_temp.val_as('authenticated', :'c_e1', $$ select public.sd_mark_notifications_read(null) $$)::int >= 1
          and pg_temp.val_as('authenticated', :'c_e1', $$
                select count(*) from public.sd_my_notifications(100) where unread $$) = '0',
  'N2: marcar como lidas');
select is(pg_temp.val_as('authenticated', :'c_b', $$ select count(*) from public.sd_my_notifications(100) $$), '0',
  'N3: cada utilizador só vê as suas notificações');
select is(left(pg_temp.try_as('authenticated', :'c_a', $$ select count(*) from private.sd_notifications $$), 5), '42501',
  'N4: caixa de notificações inacessível pela API');

-- =============================================================================
-- G — configuração (sd_admin ou admin)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_e1', $$ select * from public.sd_admin_services() $$),
  'PT404:not_found_or_forbidden', 'G1: agente não configura');
select is(pg_temp.try_as('authenticated', :'c_e4', $$ select public.sd_admin_add_holiday('ao_luanda', '2027-06-01', 'Feriado teste') $$),
  'PT404:not_found_or_forbidden', 'G2: a gestão operacional não altera calendários');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_add_holiday('ao_luanda', (current_date + 200), 'Feriado contratual')
$$), 'ok', 'G3: o admin acrescenta um feriado');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_add_holiday('ao_luanda', (current_date + 200), 'Feriado contratual')
$$), 'PT409:holiday_exists', 'G4: feriado duplicado');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_remove_holiday('ao_luanda', (current_date + 200))
$$), 'ok', 'G5: remoção de feriado futuro');
select ok((select not active and removed_by = '60000000-0000-4000-8000-0000000000ad' from private.sd_calendar_holidays
           where calendar_code = 'ao_luanda' and day = current_date + 200),
  'G6: remoção lógica (sem DELETE), com autor');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_add_holiday('ao_luanda', (current_date + 200), 'Feriado reposto')
$$) || ' ' || pg_temp.val_as('postgres', null, $$
  select active::text from private.sd_calendar_holidays where calendar_code = 'ao_luanda' and day = current_date + 200
$$),
  'ok true', 'G7: reactivação do feriado');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_publish_sla_policy('standard', '{"P1":{"first_response":{"amount":0,"unit":"horas_uteis"}}}', false, null)
$$), '22023:invalid_targets', 'G8: metas inválidas recusadas');
select is(pg_temp.val_as('authenticated', :'c_adm', $$
  select public.sd_admin_publish_sla_policy('standard', '{
    "P1":{"first_response":{"amount":4,"unit":"horas_uteis"},"resolution":{"amount":2,"unit":"dias_uteis"}},
    "P2":{"first_response":{"amount":8,"unit":"horas_uteis"},"resolution":{"amount":3,"unit":"dias_uteis"}},
    "P3":{"first_response":{"amount":2,"unit":"dias_uteis"},"resolution":null},
    "P4":{"first_response":{"amount":3,"unit":"dias_uteis"}}}', true, 'Versão de teste') ->> 'version'
$$), '2', 'G9: publicação cria a versão 2');
select is(pg_temp.try_as('authenticated', :'c_a', $$
  insert into ctx values ('t7', public.sd_create_ticket(pg_temp.v('orgA')::uuid, 'hcm_suporte', 'incidente', null,
    'Pedido após nova política', 'Descrição suficientemente longa.', 'alto', 'media', gen_random_uuid()) ->> 'id')
$$), 'ok', 'G10: pedido aberto após a nova versão');
select ok((select sla_policy_id = private.sd_current_policy('standard') and resolution_due_at is not null from pg_temp.tk('t7'))
          and (select sla_policy_id <> private.sd_current_policy('standard') from pg_temp.tk('t2')),
  'G11: a política fica fixada na abertura; pedidos anteriores mantêm a v1');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_set_account_support(pg_temp.v('orgB')::uuid, 'premium', 'br_sao_paulo')
$$), 'ok', 'G12: nível contratual premium com calendário BR');
select is(pg_temp.try_as('authenticated', :'c_b', $$
  insert into ctx values ('t8', public.sd_create_ticket(pg_temp.v('orgB')::uuid, 'hcm_suporte', 'incidente', null,
    'Pedido premium', 'Descrição suficientemente longa.', 'medio', 'media', gen_random_uuid()) ->> 'id')
$$), 'ok', 'G13: pedido da organização premium');
select ok((select tier = 'premium' and calendar_code = 'br_sao_paulo' from pg_temp.tk('t8')),
  'G14: nível e calendário da organização aplicados');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_upsert_service('hcm_suporte', 'hcm', 'Kilvora HCM — Suporte', 'Incidentes HCM.',
    pg_temp.v('teamP')::uuid, true)
$$), 'PT422:team_product_mismatch', 'G15: fila por omissão tem de ser do mesmo produto');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.sd_admin_upsert_service('core_suporte', 'core', 'Kilvora Core — Suporte', 'Incidentes do Core.', null, false)
$$) || ' ' || pg_temp.try_as('authenticated', :'c_b', $$
  select public.sd_create_ticket(pg_temp.v('orgB')::uuid, 'core_suporte', 'incidente', null,
    'Serviço inactivo', 'Descrição suficientemente longa.', 'medio', 'media', gen_random_uuid())
$$), 'ok PT422:service_inactive', 'G16: serviço desactivado não recebe pedidos');

-- =============================================================================
-- D — indicadores e CSAT (denominadores explícitos; âmbito do agente)
-- =============================================================================
select is(pg_temp.val_as('authenticated', :'c_e4', $$
  select (d -> 'csat' ->> 'responses') || '/' || (d -> 'csat' ->> 'positive') || '/' ||
         (d -> 'csat' ->> 'eligible_resolutions') || '/' || (d -> 'csat' ->> 'response_rate_pct')
  from public.sd_dashboard(null, null, 30) d
$$), '2/1/2/100.0', 'D1: CSAT — respostas, positivas e taxa de resposta por ciclo resolvido');
select is(pg_temp.val_as('authenticated', :'c_e4', $$
  select (public.sd_dashboard(null, null, 30) ->> 'backlog')
$$), (select count(*)::text from private.sd_tickets where status not in ('encerrado', 'cancelado')),
  'D2: backlog da gestão = pedidos não encerrados nem cancelados');
select is(pg_temp.val_as('authenticated', :'c_e3', $$
  select (public.sd_dashboard(null, null, 30) ->> 'backlog')
$$), (select count(*)::text from private.sd_tickets
      where status not in ('encerrado', 'cancelado') and (team_id is null or team_id = pg_temp.v('teamP')::uuid)),
  'D3: o agente só mede os pedidos que pode ver');
select is(pg_temp.val_as('authenticated', :'c_e4', $$
  select (d -> 'sla' ->> 'eligible') || '/' || (d -> 'sla' ->> 'met') from public.sd_dashboard('hcm', null, 30) d
$$), '1/1', 'D4: cumprimento SLA = cumpridos / elegíveis concluídos');
select is(pg_temp.try_as('authenticated', :'c_a', $$ select public.sd_dashboard(null, null, 30) $$),
  'PT404:not_found_or_forbidden', 'D5: clientes não acedem a indicadores');

-- =============================================================================
-- R — revogação efectiva (associação, papel de suporte, perfil)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_a', $$
  select public.remove_account_member(pg_temp.v('orgA')::uuid, '60000000-0000-4000-8000-0000000000c1')
$$) || ' ' || pg_temp.try_as('authenticated', :'c_c', $$ select public.sd_client_ticket(pg_temp.v('t1')::uuid) $$),
  'ok PT404:not_found_or_forbidden', 'R1: membro removido perde o acesso de imediato');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_revoke_role_assignment(pg_temp.v('ra_e2')::uuid, 'Fim de funções')
$$) || ' ' || pg_temp.try_as('authenticated', :'c_e2', $$ select public.sd_staff_ticket(pg_temp.v('t1')::uuid) $$),
  'ok PT404:not_found_or_forbidden', 'R2: papel de suporte revogado retira o acesso');
select is(pg_temp.val_as('authenticated', :'c_e2', $$
  select count(*) from public.sd_my_notifications(100) where ticket_id is not null
$$), '0', 'R3: notificações de pedidos deixam de ser visíveis após a revogação');
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_set_profile_status('60000000-0000-4000-8000-0000000000e1', 'suspenso')
$$) || ' ' || pg_temp.try_as('authenticated', :'c_e1', $$ select * from public.sd_queue('abertos') $$),
  'ok PT404:not_found_or_forbidden', 'R4: perfil suspenso perde o Agent Workspace');
select is(pg_temp.try_as('authenticated', :'c_e2', $$
  select public.sd_assign(pg_temp.v('t4')::uuid, null, '60000000-0000-4000-8000-0000000000e2', null, null)
$$), 'PT404:not_found_or_forbidden', 'R5: agente revogado não se atribui pedidos');
select is(pg_temp.try_as('authenticated', :'c_e4', $$
  select public.sd_assign(pg_temp.v('t4')::uuid, null, '60000000-0000-4000-8000-0000000000e1', null, null)
$$), 'PT422:assignee_not_eligible', 'R6: perfil suspenso deixa de ser elegível para atribuição');

select * from finish();
rollback;
