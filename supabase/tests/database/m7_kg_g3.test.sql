-- =============================================================================
-- KILVORA GROUP — KILVORA PARTNER PORTAL — Testes pgTAP da M7 / KG-G3 (KG-B04)
-- Cobertura: estrutura e superfície (S), registo e aprovação PP01 (P), NDA/contrato PP02 (A),
-- carteira, deduplicação e conflitos PP03 (R), oportunidades PP03 (O), preçário e propostas PP04 (Q),
-- resolução de conflitos (K), suspensão e cessação PP08 (X), isolamento e defesa em profundidade (I),
-- equipas R-G3-01 (T) e auditoria (U).
-- Pressupõe base sem arranque concluído (CI ou instância local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm   '{"sub":"70000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"g3-adm@example.test"}'
\set c_adm1  '{"sub":"70000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal1","email":"g3-adm@example.test"}'
\set c_c1    '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"g3-c1@example.test"}'
\set c_c1a1  '{"sub":"70000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"g3-c1@example.test"}'
\set c_c2    '{"sub":"70000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"g3-c2@example.test"}'
\set c_op    '{"sub":"70000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal2","email":"g3-op@example.test"}'
\set c_pa    '{"sub":"70000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal2","email":"g3-pa@example.test"}'
\set c_pb    '{"sub":"70000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal2","email":"g3-pb@example.test"}'
\set c_pc    '{"sub":"70000000-0000-4000-8000-0000000000d1","role":"authenticated","aal":"aal2","email":"g3-pc@example.test"}'
\set c_cl    '{"sub":"70000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1","email":"g3-cl@example.test"}'

select plan(139);

create temp table ctx (k text primary key, v text);
grant all on ctx to public;

create function pg_temp.v(p_k text) returns text language sql volatile as $fn$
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

create function pg_temp.ver(p_table text, p_key text) returns integer language plpgsql volatile as $fn$
declare
  v integer;
begin
  execute format('select version from private.%I where id = %L', p_table, pg_temp.v(p_key)) into v;
  return v;
end
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: admin (D13), dois comerciais, um operador sem papel comercial, quatro clientes
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('g3-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('70000000-0000-4000-8000-0000000000ad', 'g3-adm@example.test', '{"full_name":"Admin G3"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', '70000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('70000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('70000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select is(
  pg_temp.mk_staff(:'c_adm', '70000000-0000-4000-8000-0000000000c1', 'g3-c1@example.test', 'Comercial Um') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '70000000-0000-4000-8000-0000000000c2', 'g3-c2@example.test', 'Comercial Dois') || ' ' ||
  pg_temp.mk_staff(:'c_adm', '70000000-0000-4000-8000-0000000000e1', 'g3-op@example.test', 'Operador sem comercial'),
  'ok/ok ok/ok ok/ok', 'fixture: três operadores provisionados');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Teste G3'),
         public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000c2', 'commercial_admin', null, 'Teste G3')
$$), 'ok', 'fixture: dois administradores comerciais (commercial_admin)');

select pg_temp.new_user('70000000-0000-4000-8000-0000000000a1', 'g3-pa@example.test', '{"company":"Org PA","full_name":"Parceira A"}');
select pg_temp.new_user('70000000-0000-4000-8000-0000000000b1', 'g3-pb@example.test', '{"company":"Org PB","full_name":"Parceiro B"}');
select pg_temp.new_user('70000000-0000-4000-8000-0000000000d1', 'g3-pc@example.test', '{"company":"Org PC","full_name":"Parceiro C"}');
select pg_temp.new_user('70000000-0000-4000-8000-0000000000f1', 'g3-cl@example.test', '{"company":"Org CL","full_name":"Cliente puro"}');
select is((select count(*)::int from public.profiles
           where id in ('70000000-0000-4000-8000-0000000000a1', '70000000-0000-4000-8000-0000000000b1',
                        '70000000-0000-4000-8000-0000000000d1', '70000000-0000-4000-8000-0000000000f1')
             and kind = 'cliente' and status = 'activo'), 4,
  'fixture: quatro clientes activos (contas individuais)');

-- =============================================================================
-- S — estrutura e superfície
-- =============================================================================
select is_empty($$
  select c.relname::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and (c.relname like 'pt\_%' or c.relname = 'team_status_changes')
    and (not c.relrowsecurity
         or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'))
$$, 'S1: as 10 tabelas novas são privadas, com RLS e sem privilégios para os papéis da API');

select is((select count(*)::int from pg_policies
           where schemaname in ('public', 'private')
             and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S2: políticas para papéis da API inalteradas (12): nenhuma tabela nova na REST/GraphQL');

select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active')
    and (not p.prosecdef or pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'))
$$, 'S3: RPCs pt_* e admin_set_team_active SECURITY DEFINER, dono portal_definer, search_path vazio, só authenticated');

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'pt\_%'), 29,
  'S4: exactamente 29 RPCs pt_* (sem sobrecargas)');

select is(left(pg_temp.try_as('anon', null, $$ select public.pt_my_partner() $$), 5), '42501',
  'S5: anon não executa RPCs do Partner Portal');

select set_eq($$
  select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname like 'pt\_%' and pg_get_userbyid(p.proowner) = 'portal_guard'
    and p.prorettype = 'boolean'::regtype and p.prosecdef
    and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
$$, array['pt_is_commercial', 'pt_owns_partner', 'pt_is_active_partner', 'pt_is_partner', 'pt_can_view',
          'pt_prospect_taken'],
  'S6: 6 auxiliares pt_* boolean, dono portal_guard, sem EXECUTE para authenticated');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind = 'r' and (c.relname like 'pt\_%' or c.relname = 'team_status_changes')
    and (has_table_privilege('portal_definer', c.oid, 'TRUNCATE')
         or (c.relname <> 'pt_proposal_lines' and has_table_privilege('portal_definer', c.oid, 'DELETE')))
$$, 'S7: portal_definer sem DELETE/TRUNCATE (salvo linhas de proposta em rascunho): o histórico não se apaga');

select ok((select pg_get_constraintdef(oid) like '%pt_proposal%' and pg_get_constraintdef(oid) like '%sd_kb_article%'
           from pg_constraint where conname = 'audit_log_entity_type_valid'),
  'S8: auditoria aceita as novas entidades do Partner Portal (mantendo as do suporte)');

select set_eq($$ select policyname::text from pg_policies
                 where schemaname = 'private' and tablename = 'role_assignments' and policyname like '%\_pt' $$,
  array['portal_definer_select_pt', 'portal_definer_insert_pt', 'portal_definer_update_pt'],
  'S9: 3 políticas aditivas em role_assignments, limitadas ao papel partner');

select is_empty($$
  select table_name || '.' || column_name from information_schema.columns
  where table_schema = 'private' and table_name like 'pt\_%'
    and (column_name like '%file%' or column_name like '%object%' or column_name like '%attachment%'
         or column_name like '%url%' or column_name like '%storage%')
$$, 'S10: anexos bloqueados — nenhuma coluna de ficheiro, objecto ou URL nas tabelas pt_*');

-- =============================================================================
-- P — PP01 registo e aprovação
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_pa', $$
  insert into ctx values ('pa', public.pt_apply('Parceira A Lda', 'AO', 'Tecnologia', 'Revenda e implementação HCM em Luanda.')::text)
$$), 'ok', 'P1: cliente activo candidata-se a parceiro (conta individual)');

select is(pg_temp.try_as('authenticated', :'c_pa', $$ select public.pt_apply('Parceira A Lda', 'AO', null, null) $$),
  'PT409:already_partner', 'P2: segunda candidatura recusada');

select is(pg_temp.try_as('authenticated', :'c_pb', $$ select public.pt_apply('AB', 'AO', null, null) $$),
  '22023:invalid_name', 'P3: nome comercial validado');

select is(pg_temp.try_as('authenticated', :'c_c1', $$ select public.pt_apply('Comercial X', 'AO', null, null) $$),
  '42501:not_a_client', 'P4: pessoal interno não se candidata');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_my_partner()->>'status' || '/' || (public.pt_my_partner()->>'active') $$),
  'pendente/false', 'P5: candidatura pendente e sem acesso comercial');

select is(left(pg_temp.try_as('authenticated', :'c_pa', $$ select * from public.pt_my_prospects() $$), 5), 'PT404',
  'P6: parceiro pendente não acede à carteira');

select is(pg_temp.val_as('authenticated', :'c_c1', $$ select count(*)::text from public.pt_admin_partners('pendente') $$),
  '1', 'P7: comercial vê a candidatura pendente');

select is(left(pg_temp.try_as('authenticated', :'c_op', $$ select * from public.pt_admin_partners() $$), 5), 'PT404',
  'P8: operador sem papel comercial não vê parceiros');

select is(left(pg_temp.try_as('authenticated', :'c_c1a1', $$ select * from public.pt_admin_partners() $$), 5), 'PT404',
  'P9: comercial sem aal2 (MFA) não vê parceiros');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, true, null, null)', pg_temp.v('pa'))),
  'PT422:nda_required', 'P10: aprovação exige NDA vigente');

-- =============================================================================
-- A — PP02 NDA e contrato (metadados; assinatura não presumida; segregação)
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_c1', format($$
  insert into ctx values ('nda_a', public.pt_admin_register_agreement(%L, 'nda', 'v1.0', 'NDA-2026-001',
    current_date - 1, null)::text) $$, pg_temp.v('pa'))), 'ok', 'A1: comercial regista o NDA (só metadados)');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_agreement(%L, true, true, null)', pg_temp.v('nda_a'))),
  'PT422:self_review_forbidden', 'A2: quem registou não aprova (segregação)');

select is(pg_temp.try_as('authenticated', :'c_c2',
  format('select public.pt_admin_decide_agreement(%L, true, false, null)', pg_temp.v('nda_a'))),
  'PT422:signature_not_confirmed', 'A3: a assinatura nunca é presumida');

select is(pg_temp.try_as('authenticated', :'c_c2',
  format('select public.pt_admin_decide_agreement(%L, true, true, null)', pg_temp.v('nda_a'))),
  'ok', 'A4: outro comercial aprova com assinatura confirmada');

select is(pg_temp.try_as('authenticated', :'c_c1', format($$
  select public.pt_admin_register_agreement(%L, 'contrato', 'v1', 'CT-001', current_date, current_date - 1) $$,
  pg_temp.v('pa'))), '22023:invalid_dates', 'A5: vigência inválida recusada');

select is(pg_temp.try_as('authenticated', :'c_c1', format($$
  select public.pt_admin_register_agreement(%L, 'contrato', 'v 1', 'CT-001', current_date, null) $$,
  pg_temp.v('pa'))), '22023:invalid_version_label', 'A6: versão do acordo validada');

select is(pg_temp.val_as('authenticated', :'c_pa',
  $$ select string_agg(kind || ':' || status || ':' || in_force::text || ':' || signature_confirmed::text, ',') from public.pt_my_agreements() $$),
  'nda:aprovado:true:true', 'A7: o parceiro vê os metadados do seu NDA (vigente)');

-- P (continuação): aprovação central
select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, true, null, 999)', pg_temp.v('pa'))),
  'PT409:version_conflict', 'P11: aprovação com versão desactualizada recusada');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, true, null, null)', pg_temp.v('pa'))),
  'ok', 'P12: comercial aprova o parceiro A');

select ok(exists (select 1 from private.role_assignments
                  where user_id = '70000000-0000-4000-8000-0000000000a1' and role_code = 'partner'
                    and revoked_at is null and granted_by = '70000000-0000-4000-8000-0000000000c1'),
  'P13: a aprovação concede o papel partner (âmbito parceiro da M5), auditado');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_my_partner()->>'status' || '/' || (public.pt_my_partner()->>'active') $$),
  'activo/true', 'P14: parceiro A activo');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, false, ''Repetida'', null)', pg_temp.v('pa'))),
  'PT422:partner_not_pending', 'P15: decisão só sobre candidaturas pendentes');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  select public.admin_grant_role_assignment('70000000-0000-4000-8000-0000000000b1', 'partner', null, 'Directo') $$),
  'PT422:role_scope_unavailable', 'P16: G1 preservado — o papel partner não se concede fora do fluxo de parceiros');

-- Parceiro B (aprovado pelo segundo comercial) e parceiro C (recusado).
select is(pg_temp.try_as('authenticated', :'c_pb', $$
  insert into ctx values ('pb', public.pt_apply('Parceiro B SA', 'AO', null, null)::text) $$)
  || pg_temp.try_as('authenticated', :'c_c1', format($$
  insert into ctx values ('nda_b', public.pt_admin_register_agreement(%L, 'nda', 'v1.0', 'NDA-2026-002',
    current_date - 1, current_date + 365)::text) $$, pg_temp.v('pb')))
  || pg_temp.try_as('authenticated', :'c_c2', format('select public.pt_admin_decide_agreement(%L, true, true, null)', pg_temp.v('nda_b')))
  || pg_temp.try_as('authenticated', :'c_c2', format('select public.pt_admin_decide_partner(%L, true, ''Validado'', null)', pg_temp.v('pb'))),
  'okokokok', 'fixture: parceiro B com NDA aprovado e activo');

select is(pg_temp.try_as('authenticated', :'c_pc', $$
  insert into ctx values ('pc', public.pt_apply('Parceiro C Lda', 'BR', null, null)::text) $$), 'ok',
  'P17: parceiro C candidata-se');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, false, null, null)', pg_temp.v('pc'))),
  'PT422:reason_required', 'P18: recusa exige motivo');

select is(pg_temp.try_as('authenticated', :'c_c1',
  format('select public.pt_admin_decide_partner(%L, false, ''Sem enquadramento comercial'', null)', pg_temp.v('pc'))),
  'ok', 'P19: recusa com motivo');

select is(pg_temp.val_as('authenticated', :'c_pc', $$ select public.pt_my_partner()->>'status' || '/' || coalesce(public.pt_my_partner()->>'status_reason', '-') $$),
  'recusado/Sem enquadramento comercial', 'P20: o candidato vê a recusa e o motivo');

select is(pg_temp.try_as('authenticated', :'c_pc', $$ select public.pt_apply('Parceiro C Lda', 'BR', null, null) $$),
  'PT429:reapply_too_soon', 'P21: nova candidatura só 24 h depois da recusa');

-- =============================================================================
-- R — PP03 carteira, deduplicação e conflitos
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_pa', $$
  insert into ctx values ('alfa', public.pt_register_prospect('Empresa Alfa, Lda.', 'AO', '5000-123-456')->>'id') $$),
  'ok', 'R1: parceiro A regista um prospecto');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_register_prospect('EMPRESA ÁLFA LDA', 'AO', null)::text $$),
  jsonb_build_object('result', 'existente', 'id', pg_temp.v('alfa'))::text,
  'R2: variação de grafia na própria carteira devolve o existente');

select is(pg_temp.val_as('authenticated', :'c_pb', $$
  with r as (select public.pt_register_prospect('Empresa  Alfa Lda', 'AO', null) j)
  select (select string_agg(k, ',' order by k) from r, jsonb_object_keys(r.j) k) || '/' || (select j->>'result' from r) $$),
  'id,result/conflito', 'R3: duplicado de outra carteira gera conflito sem revelar o detentor');

select is(pg_temp.val_as('authenticated', :'c_pb', $$ select public.pt_register_prospect('Alfa Comercial', 'AO', '5000123456')->>'result' $$),
  'conflito', 'R4: deduplicação também por NIF/CNPJ normalizado');

select is(pg_temp.val_as('authenticated', :'c_pb', $$ select public.pt_register_prospect('Empresa Alfa Lda', 'AO', null)->>'result' $$),
  'conflito', 'R5: repetir o pedido devolve o conflito aberto (sem duplicar)');

select is((select count(*)::int from private.pt_conflicts where claimant_partner_id = pg_temp.v('pb')::uuid and status = 'aberto'), 2,
  'R6: dois conflitos abertos do parceiro B (chave e NIF)');

select is(pg_temp.try_as('authenticated', :'c_pb', $$
  insert into ctx values ('beta', public.pt_register_prospect('Beta Serviços SA', 'BR', null)->>'id') $$),
  'ok', 'R7: prospecto novo noutro país');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select string_agg(company_name, ',') from public.pt_my_prospects() $$),
  'Empresa Alfa, Lda.', 'R8: a carteira mostra só os prospectos do próprio');

select is(pg_temp.try_as('authenticated', :'c_pa', $$ select public.pt_register_prospect('Gama', 'AO', '12') $$),
  '22023:invalid_tax_id', 'R9: NIF/CNPJ validado');

select is(pg_temp.val_as('authenticated', :'c_pb', $$ select jsonb_array_length(public.pt_my_partner()->'claims')::text $$),
  '2', 'R10: o requerente acompanha os seus pedidos em conflito');

select is(pg_temp.val_as('authenticated', :'c_c1', $$ select string_agg(distinct holder_name, ',') from public.pt_admin_conflicts() $$),
  'Parceira A Lda', 'R11: o pessoal comercial vê o detentor do conflito');

-- =============================================================================
-- I — isolamento parceiro/parceiro e parceiro/cliente; defesa em profundidade
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_pb',
  format('select public.pt_create_opportunity(%L, ''hcm'', ''Intrusão'', null)', pg_temp.v('alfa'))),
  'PT404:not_found_or_forbidden', 'I1: parceiro B não cria oportunidades na carteira de A');

select is(pg_temp.val_as('portal_definer', :'c_pb', $$ select count(*)::text from private.pt_prospects where company_key = 'empresaalfalda' $$),
  '0', 'I2: RLS — mesmo dentro das RPCs, B não lê linhas da carteira de A');

select is(pg_temp.val_as('portal_definer', :'c_pb', $$ select count(*)::text from private.pt_conflicts where prospect_id is not null $$)
  || '/' || pg_temp.val_as('portal_definer', :'c_pa', $$ select count(*)::text from private.pt_conflicts $$),
  '0/0', 'I3: RLS — o detentor não vê os pedidos em conflito de terceiros');

select is(pg_temp.val_as('authenticated', :'c_cl', $$ select coalesce(public.pt_my_partner()::text, 'null') $$),
  'null', 'I4: cliente sem registo de parceiro: nenhum dado de parceiro');

select is(left(pg_temp.try_as('authenticated', :'c_cl', $$ select public.pt_register_prospect('Delta', 'AO', null) $$), 5)
  || left(pg_temp.try_as('authenticated', :'c_cl', $$ select * from public.pt_price_list() $$), 5)
  || left(pg_temp.try_as('authenticated', :'c_cl', $$ select * from public.pt_my_opportunities() $$), 5),
  'PT404PT404PT404', 'I5: cliente não acede à carteira, ao preçário nem às oportunidades');

select is(left(pg_temp.try_as('authenticated', :'c_pa', $$ select * from public.sd_queue('abertos', null, null, null) $$), 5)
  || left(pg_temp.try_as('authenticated', :'c_pa', $$ select * from public.admin_teams_overview() $$), 5),
  'PT404PT404', 'I6: parceiro não acede ao Agent Workspace nem à administração interna');

-- =============================================================================
-- O — PP03 oportunidades
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_pa', format($$
  insert into ctx values ('opp1', public.pt_create_opportunity(%L, 'hcm', 'Implementação HCM 200 colaboradores', 25000000)::text) $$,
  pg_temp.v('alfa'))), 'ok', 'O1: oportunidade na carteira própria');

select ok((select reference ~ '^OP-[0-9]{4}-[0-9]{6}$' and currency = 'AOA' and stage = 'identificada'
           from private.pt_opportunities where id = pg_temp.v('opp1')::uuid),
  'O2: referência OP-, moeda pelo país do prospecto (AOA) e estado inicial');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_create_opportunity(%L, ''hcm'', ''Duplicada'', null)', pg_temp.v('alfa'))),
  'PT409:opportunity_exists', 'O3: uma oportunidade aberta por prospecto e produto');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_create_opportunity(%L, ''erp'', ''Produto inválido'', null)', pg_temp.v('alfa'))),
  '22023:invalid_product', 'O4: produto validado');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_set_opportunity_stage(%L, ''em_negociacao'', null, null)', pg_temp.v('opp1'))),
  'PT422:transition_not_allowed', 'O5: transição fora de ordem recusada');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_set_opportunity_stage(%L, ''qualificada'', null, %s)', pg_temp.v('opp1'), pg_temp.ver('pt_opportunities', 'opp1'))),
  'ok', 'O6: identificada → qualificada (versão optimista)');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_set_opportunity_stage(%L, ''em_negociacao'', null, 1)', pg_temp.v('opp1'))),
  'PT409:version_conflict', 'O7: versão desactualizada recusada');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_set_opportunity_stage(%L, ''ganha'', null, null)', pg_temp.v('opp1'))),
  'PT422:transition_not_allowed', 'O8: não se ganha sem negociação');

select is(pg_temp.try_as('authenticated', :'c_pb', format('select public.pt_opportunity(%L)', pg_temp.v('opp1')))
  || ' ' || pg_temp.try_as('authenticated', :'c_cl', format('select public.pt_opportunity(%L)', pg_temp.v('opp1'))),
  'PT404:not_found_or_forbidden PT404:not_found_or_forbidden', 'O9: outro parceiro e cliente não vêem a oportunidade');

select is(pg_temp.val_as('authenticated', :'c_c1', format('select public.pt_opportunity(%L)->>''partner_name''', pg_temp.v('opp1')))
  || '/' || coalesce(pg_temp.val_as('authenticated', :'c_pa', format('select public.pt_opportunity(%L)->>''partner_name''', pg_temp.v('opp1'))), 'null'),
  'Parceira A Lda/null', 'O10: o pessoal comercial vê o parceiro; o parceiro não recebe dados internos');

select is(pg_temp.try_as('authenticated', :'c_pa', format($$
  insert into ctx values ('opp2', public.pt_create_opportunity(%L, 'core', 'Core contabilidade', null)::text) $$,
  pg_temp.v('alfa'))), 'ok', 'O11: segunda oportunidade (outro produto) no mesmo prospecto');

select is(pg_temp.try_as('authenticated', :'c_pa',
  format('select public.pt_set_opportunity_stage(%L, ''perdida'', null, null)', pg_temp.v('opp2'))),
  'PT422:reason_required', 'O12: perda exige motivo');

-- =============================================================================
-- Q — PP04 preçário oficial (só leitura) e propostas com aprovação central
-- =============================================================================
select is(left(pg_temp.try_as('authenticated', :'c_pa', $$ select public.pt_admin_publish_price('hcm_starter', 'AOA', 1000) $$), 5),
  'PT404', 'Q1: o parceiro não publica preços');

select is(pg_temp.try_as('authenticated', :'c_c1', $$
  insert into ctx values ('price1', public.pt_admin_publish_price('hcm_starter', 'AOA', 1000.00)::text) $$),
  'ok', 'Q2: comercial publica o preço oficial (versão 1)');

select is(pg_temp.try_as('authenticated', :'c_c1', $$ select public.pt_admin_publish_price('hcm_starter', 'AOA', 1000) $$),
  'PT409:no_change', 'Q3: mesmo preço não cria versão');

select is(pg_temp.try_as('authenticated', :'c_c1', $$ select public.pt_admin_publish_price('hcm_starter', 'AOA', 10.005) $$),
  '22023:invalid_price', 'Q4: preço com mais de 2 casas decimais recusado');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select string_agg(service_code || ':' || currency || ':' || unit_price::text || ':v' || version, ',') from public.pt_price_list() $$),
  'hcm_starter:AOA:1000.00:v1', 'Q5: o parceiro activo lê o preçário oficial em vigor');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_create_proposal(%L)', pg_temp.v('opp1'))),
  'PT422:contract_required', 'Q6: propostas exigem contrato vigente');

select is(pg_temp.try_as('authenticated', :'c_c2', format($$
  insert into ctx values ('ct_a', public.pt_admin_register_agreement(%L, 'contrato', 'v1', 'CT-2026-010', current_date, null)::text) $$,
  pg_temp.v('pa')))
  || pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_decide_agreement(%L, true, true, ''Assinado'')', pg_temp.v('ct_a'))),
  'okok', 'fixture: contrato do parceiro A aprovado (segregação c2 → c1)');

select is(pg_temp.try_as('authenticated', :'c_pa', format($$
  insert into ctx values ('prop1', public.pt_create_proposal(%L)::text) $$, pg_temp.v('opp1'))),
  'ok', 'Q7: proposta em rascunho');

select ok((select reference ~ '^PP-[0-9]{4}-[0-9]{6}$' and status = 'rascunho' and currency = 'AOA'
           from private.pt_proposals where id = pg_temp.v('prop1')::uuid), 'Q8: referência PP- e moeda da oportunidade');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_create_proposal(%L)', pg_temp.v('opp1'))),
  'PT409:proposal_exists', 'Q9: uma proposta activa por oportunidade');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_set_proposal_line(%L, ''pos_loja'', 1, null)', pg_temp.v('prop1'))),
  'PT422:service_product_mismatch', 'Q10: só serviços do produto da oportunidade');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_set_proposal_line(%L, ''hcm_business'', 1, null)', pg_temp.v('prop1'))),
  'PT422:price_unavailable', 'Q11: sem preço oficial publicado não há linha');

select is(pg_temp.val_as('authenticated', :'c_pa', format('select public.pt_set_proposal_line(%L, ''hcm_starter'', 10, null)::text', pg_temp.v('prop1'))),
  '10000.00', 'Q12: linha ao preço oficial (o parceiro nunca indica preços)');

select is(pg_temp.try_as('authenticated', :'c_pb', format('select public.pt_set_proposal_line(%L, ''hcm_starter'', 1, null)', pg_temp.v('prop1'))),
  'PT404:not_found_or_forbidden', 'Q13: outro parceiro não altera a proposta');

select is(pg_temp.try_as('authenticated', :'c_c1', $$ select public.pt_admin_publish_price('hcm_starter', 'AOA', 1200) $$),
  'ok', 'Q14: nova versão de preço substitui a anterior');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_submit_proposal(%L, null)', pg_temp.v('prop1'))),
  'PT422:price_outdated', 'Q15: submissão com preço substituído recusada');

select is(pg_temp.val_as('authenticated', :'c_pa', format('select public.pt_set_proposal_line(%L, ''hcm_starter'', 10, null)::text', pg_temp.v('prop1'))),
  '12000.00', 'Q16: a linha é actualizada para o preço em vigor');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_submit_proposal(%L, %s)', pg_temp.v('prop1'), pg_temp.ver('pt_proposals', 'prop1'))),
  'ok', 'Q17: proposta submetida para aprovação central');

select is((select stage from private.pt_opportunities where id = pg_temp.v('opp1')::uuid), 'em_negociacao',
  'Q18: a submissão coloca a oportunidade em negociação');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_set_proposal_line(%L, ''hcm_starter'', 5, null)', pg_temp.v('prop1'))),
  'PT422:proposal_not_editable', 'Q19: proposta submetida não se edita');

select is(left(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_admin_decide_proposal(%L, true, null, null)', pg_temp.v('prop1'))), 5),
  'PT404', 'Q20: o parceiro não aprova propostas');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_decide_proposal(%L, false, null, null)', pg_temp.v('prop1'))),
  'PT422:reason_required', 'Q21: recusa de proposta exige motivo');

select is(pg_temp.val_as('authenticated', :'c_c1', $$ select count(*)::text from public.pt_admin_proposals('submetida') $$),
  '1', 'Q22: fila de aprovação central');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_decide_proposal(%L, true, ''Conforme preçário'', null)', pg_temp.v('prop1'))),
  'ok', 'Q23: aprovação central da proposta');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_set_opportunity_stage(%L, ''ganha'', null, null)', pg_temp.v('opp1'))),
  'ok', 'Q24: oportunidade ganha com proposta aprovada');

select is(pg_temp.try_as('authenticated', :'c_pa', format('select public.pt_set_opportunity_stage(%L, ''perdida'', ''Erro'', null)', pg_temp.v('opp1'))),
  'PT422:opportunity_closed', 'Q25: estados finais são terminais');

select throws_ok(format($$ update private.pt_price_list set unit_price = 1 where id = %L $$, pg_temp.v('price1')),
  '42501', 'pt_immutable_column', 'Q26: versões de preço imutáveis (mesmo fora das RPCs)');

select is(pg_temp.val_as('authenticated', :'c_pa', format('select public.pt_proposal(%L)->>''status'' || ''/'' || (public.pt_proposal(%L)->>''can_decide'')', pg_temp.v('prop1'), pg_temp.v('prop1'))),
  'aprovada/false', 'Q27: o parceiro vê a decisão, sem poder decidir');

-- =============================================================================
-- K — resolução de conflitos
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_pb', format('select public.pt_admin_resolve_conflict(%L, ''mantido'', ''x'')',
  (select id from private.pt_conflicts where company_key = 'empresaalfalda')))::text,
  'PT404:not_found_or_forbidden', 'K1: o parceiro não decide conflitos');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_resolve_conflict(%L, ''mantido'', ''Carteira registada primeiro por A'')',
  (select id from private.pt_conflicts where company_key = 'empresaalfalda'))),
  'ok', 'K2: conflito mantido com o detentor');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_resolve_conflict(%L, ''transferido'', ''Relação comercial anterior de B'')',
  (select id from private.pt_conflicts where company_key = 'alfacomercial'))),
  'ok', 'K3: conflito transferido para o requerente');

select is((select partner_id::text from private.pt_prospects where id = pg_temp.v('alfa')::uuid) || '/'
          || (select stage from private.pt_opportunities where id = pg_temp.v('opp2')::uuid) || '/'
          || (select stage from private.pt_opportunities where id = pg_temp.v('opp1')::uuid),
  pg_temp.v('pb') || '/cancelada/ganha',
  'K4: o prospecto passa para B; o trabalho aberto de A é cancelado; o ganho mantém-se');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select count(*)::text from public.pt_my_prospects() $$)
  || '/' || pg_temp.val_as('authenticated', :'c_pb', $$ select count(*)::text from public.pt_my_prospects() $$),
  '0/2', 'K5: as carteiras reflectem a transferência');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_resolve_conflict(%L, ''mantido'', ''Outra vez'')',
  (select id from private.pt_conflicts where company_key = 'alfacomercial'))),
  'PT422:conflict_decided', 'K6: conflitos decididos não se reabrem');

select is(pg_temp.val_as('authenticated', :'c_pa', format('select public.pt_opportunity(%L)->>''stage''', pg_temp.v('opp1'))),
  'ganha', 'K7: o histórico ganho de A continua visível a A');

-- =============================================================================
-- X — PP01/PP08 suspensão, reactivação e cessação
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_set_partner_status(%L, ''suspenso'', null, null)', pg_temp.v('pa'))),
  'PT422:reason_required', 'X1: suspensão exige motivo');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_set_partner_status(%L, ''suspenso'', ''Revisão de conformidade'', null)', pg_temp.v('pa'))),
  'ok', 'X2: suspensão');

select is(left(pg_temp.try_as('authenticated', :'c_pa', $$ select * from public.pt_my_opportunities() $$), 5)
  || '/' || pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_my_partner()->>'status' $$)
  || '/' || pg_temp.val_as('authenticated', :'c_pa', $$ select count(*)::text from public.pt_my_agreements() $$),
  'PT404/suspenso/2', 'X3: suspenso perde o acesso comercial, mas vê o estado e os acordos');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_set_partner_status(%L, ''activo'', ''Conformidade validada'', null)', pg_temp.v('pa'))),
  'ok', 'X4: reactivação (NDA vigente)');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select count(*)::text from public.pt_my_opportunities() $$),
  '2', 'X5: acesso restabelecido após reactivação');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_register_prospect('Beta Servicos S.A.', 'BR', null)->>'result' $$)
  || '/' || pg_temp.try_as('authenticated', :'c_pb', format($$
       insert into ctx values ('opp3', public.pt_create_opportunity(%L, 'pos', 'POS 12 lojas', null)::text) $$, pg_temp.v('beta'))),
  'conflito/ok', 'fixture: A disputa Beta (de B) e B abre uma oportunidade em Beta');

select is(pg_temp.val_as('authenticated', :'c_c1', format(
  'select public.pt_admin_set_partner_status(%L, ''cessado'', ''Fim da parceria'', null)::text', pg_temp.v('pb'))),
  jsonb_build_object('status', 'cessado', 'opportunities_cancelled', 1, 'prospects_released', 2,
                     'conflicts_voided', 1, 'role_revoked', true)::text,
  'X6: cessação cancela o trabalho aberto, liberta a carteira, anula conflitos e revoga o papel');

select is(pg_temp.val_as('authenticated', :'c_pb', $$ select public.pt_my_partner()->>'status' $$)
  || '/' || left(pg_temp.try_as('authenticated', :'c_pb', $$ select * from public.pt_my_prospects() $$), 5)
  || '/' || left(pg_temp.try_as('authenticated', :'c_pb', format('select public.pt_opportunity(%L)', pg_temp.v('opp3'))), 5),
  'cessado/PT404/PT404', 'X7: parceiro cessado sem qualquer acesso comercial');

select ok(exists (select 1 from private.role_assignments where user_id = '70000000-0000-4000-8000-0000000000b1'
                  and role_code = 'partner' and revoked_at is not null)
          and not exists (select 1 from private.role_assignments where user_id = '70000000-0000-4000-8000-0000000000b1'
                          and role_code = 'partner' and revoked_at is null),
  'X8: papel partner revogado (registo preservado)');

select ok((select count(*) from private.pt_prospects where partner_id = pg_temp.v('pb')::uuid and status = 'libertado') = 2
          and (select count(*) from private.pt_events where partner_id = pg_temp.v('pb')::uuid) >= 8
          and (select status from private.pt_agreements where id = pg_temp.v('nda_b')::uuid) = 'aprovado',
  'X9: histórico preservado — carteira libertada (não apagada), eventos e NDA mantidos');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_set_partner_status(%L, ''activo'', ''Regresso'', null)', pg_temp.v('pb'))),
  'PT422:transition_not_allowed', 'X10: a cessação é terminal');

select throws_ok(format($$ update private.pt_partners set status = 'activo', ceased_at = null, ceased_by = null where id = %L $$, pg_temp.v('pb')),
  '42501', 'pt_terminal_status', 'X11: cessação terminal também fora das RPCs');

select is(pg_temp.try_as('authenticated', :'c_pb', $$ select public.pt_apply('Parceiro B SA', 'AO', null, null) $$),
  'PT409:already_partner', 'X12: o cessado não se recandidata sozinho');

select is(pg_temp.val_as('authenticated', :'c_pa', $$ select public.pt_register_prospect('Beta Serviços SA', 'BR', null)->>'result' $$),
  'registado', 'X13: prospecto libertado pode ser registado por outro parceiro');

select throws_ok($$ delete from private.pt_events $$, '42501', null, 'X14: histórico append-only (sem DELETE)');

-- Atribuição central de prospecto libertado (com conflito resolvido automaticamente).
select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_assign_prospect(%L, %L, ''Carteira atribuída a A'')',
  pg_temp.v('alfa'), pg_temp.v('pa'))),
  'ok', 'X15: atribuição central de um prospecto libertado à carteira de A');

select is(pg_temp.try_as('authenticated', :'c_c1', format('select public.pt_admin_assign_prospect(%L, %L, ''Para B'')',
  pg_temp.v('alfa'), pg_temp.v('pb'))),
  'PT422:partner_inactive', 'X16: não se atribui carteira a parceiro inactivo');

-- =============================================================================
-- T — R-G3-01 desactivação/reactivação controlada de equipas
-- =============================================================================
select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('team', public.admin_create_team('pt-comercial', 'Comercial parceiros', 'geral')::text) $$)
  || pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_member(%L, %L, true)',
       pg_temp.v('team'), '70000000-0000-4000-8000-0000000000c1')),
  'okok', 'fixture: equipa com um membro');

select is(left(pg_temp.try_as('authenticated', :'c_c1', format('select public.admin_set_team_active(%L, false, ''Teste'')', pg_temp.v('team'))), 5),
  'PT404', 'T1: só o admin (comercial não) gere a activação de equipas');

select is(left(pg_temp.try_as('authenticated', :'c_adm1', format('select public.admin_set_team_active(%L, false, ''Teste'')', pg_temp.v('team'))), 5),
  'PT404', 'T2: admin sem aal2 (MFA) recusado');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, false, ''Equipa extinta'')', pg_temp.v('team'))),
  'PT422:team_has_members', 'T3: dependência — membros activos');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_member(%L, %L, false)',
  pg_temp.v('team'), '70000000-0000-4000-8000-0000000000c1'))
  || pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, false, ''  '')', pg_temp.v('team'))),
  'ok22023:invalid_reason', 'T4: motivo obrigatório');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, false, ''Equipa extinta'')', pg_temp.v('team'))),
  'ok', 'T5: desactivação sem dependências');

select ok((select not active from private.teams where id = pg_temp.v('team')::uuid)
          and (select count(*) from private.team_status_changes where team_id = pg_temp.v('team')::uuid and not active
               and reason = 'Equipa extinta' and changed_by = '70000000-0000-4000-8000-0000000000ad') = 1
          and exists (select 1 from private.audit_log where action = 'team_deactivated' and entity_id = pg_temp.v('team')),
  'T6: estado, motivo (histórico próprio) e auditoria registados');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, false, ''De novo'')', pg_temp.v('team'))),
  'PT409:no_change', 'T7: sem alteração');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_member(%L, %L, true)',
  pg_temp.v('team'), '70000000-0000-4000-8000-0000000000c2')),
  'PT422:team_inactive', 'T8: G1 preservado — equipa inactiva não recebe membros');

select is(pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, true, ''Reabertura'')', pg_temp.v('team'))),
  'ok', 'T9: reactivação simétrica com motivo');

select is(pg_temp.try_as('authenticated', :'c_adm', $$
  insert into ctx values ('team_hcm', public.admin_create_team('pt-hcm', 'Suporte HCM parceiros', 'hcm')::text) $$)
  || pg_temp.try_as('authenticated', :'c_adm', format($$ select public.sd_admin_upsert_service('hcm_suporte', 'hcm',
       'Kilvora HCM — Suporte', 'Incidentes e solicitações do Kilvora HCM.', %L, true) $$, pg_temp.v('team_hcm')))
  || pg_temp.try_as('authenticated', :'c_adm', format('select public.admin_set_team_active(%L, false, ''Extinção'')', pg_temp.v('team_hcm'))),
  'okokPT422:team_in_use', 'T10: dependência — fila por omissão de um serviço de suporte');

-- =============================================================================
-- U — auditoria (sem dados pessoais nem textos livres)
-- =============================================================================
select set_eq($$ select distinct action from private.audit_log
                 where entity_type in ('partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                                       'pt_proposal', 'pt_price') $$,
  array['partner_applied', 'partner_approved', 'partner_refused', 'partner_suspended', 'partner_reactivated',
        'partner_ceased', 'pt_agreement_registered', 'pt_agreement_approved', 'pt_prospect_registered',
        'pt_prospect_assigned', 'pt_conflict_opened', 'pt_conflict_resolved', 'pt_opportunity_created',
        'pt_opportunity_stage', 'pt_proposal_created', 'pt_proposal_submitted', 'pt_proposal_approved',
        'pt_price_published'],
  'U1: acções do Partner Portal auditadas');

select is_empty($$
  select id::text from private.audit_log
  where entity_type in ('partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity', 'pt_proposal', 'pt_price')
    and (coalesce(after::text, '') || coalesce(before::text, '')) similar to
        '%(Parceira A|Parceiro B|Empresa Alfa|Beta Servi|Fim da parceria|Revisão de conformidade|NDA-2026)%'
$$, 'U2: a auditoria não contém nomes, empresas, motivos nem referências de documentos');

select ok(not exists (select 1 from private.audit_log a
                      where a.entity_type in ('partner', 'pt_agreement', 'pt_prospect', 'pt_conflict',
                                              'pt_opportunity', 'pt_proposal', 'pt_price')
                        and a.actor_aal is distinct from 'aal2'
                        and a.action not in ('partner_applied', 'pt_prospect_registered', 'pt_conflict_opened',
                                             'pt_opportunity_created', 'pt_opportunity_stage',
                                             'pt_proposal_created', 'pt_proposal_submitted', 'pt_proposal_cancelled')),
  'U3: todas as decisões comerciais foram feitas com aal2');

select is((select count(*)::int from private.pt_events where actor_role = 'comercial'
           and actor_id not in ('70000000-0000-4000-8000-0000000000c1', '70000000-0000-4000-8000-0000000000c2')), 0,
  'U4: eventos comerciais atribuídos ao pessoal comercial que actuou');

select * from finish();
rollback;
