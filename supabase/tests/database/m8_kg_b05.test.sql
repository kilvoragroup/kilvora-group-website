-- =============================================================================
-- KILVORA GROUP — KILVORA PARTNER PORTAL — Testes pgTAP da M8 / KG-B05 (PP05–PP07 + R-G3-05)
-- Cobertura: estrutura e superfície (S), MFA obrigatório e recuperação/revogação (M), regras de
-- comissão (C), comissões demonstrativas (K), biblioteca e formação (L), demonstrações (D),
-- suporte pelo Service Desk G2 (H), cessação (X) e auditoria (U).
-- Pressupõe base sem arranque concluído (CI ou instância local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm   '{"sub":"80000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"b5-adm@example.test"}'
\set c_adm1  '{"sub":"80000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal1","email":"b5-adm@example.test"}'
\set c_c1    '{"sub":"80000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"b5-c1@example.test"}'
\set c_c2    '{"sub":"80000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"b5-c2@example.test"}'
\set c_pa    '{"sub":"80000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal2","email":"b5-pa@example.test"}'
\set c_pa1   '{"sub":"80000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"b5-pa@example.test"}'
\set c_pb    '{"sub":"80000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal2","email":"b5-pb@example.test"}'
\set c_cl    '{"sub":"80000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal2","email":"b5-cl@example.test"}'

select plan(86);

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

-- Executa SQL com o papel/claims indicados; devolve o valor (texto) ou 'SQLSTATE:mensagem'.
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
  c_adm text := '{"sub":"80000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2"}';
begin
  return pg_temp.rpc(c_adm, format('select public.admin_provision_staff(%L)::text', p_email))
      || '/' || (select 'u' from (select pg_temp.new_user(p_id, p_email, jsonb_build_object('full_name', p_name), true)) x)
      || '/' || pg_temp.rpc(c_adm, format('select public.grant_role(%L, ''operador'')::text', p_id));
end
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: admin (D13), dois comerciais, dois parceiros activos (A com contrato), um cliente
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('b5-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('80000000-0000-4000-8000-0000000000ad', 'b5-adm@example.test', '{"full_name":"Admin B5"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', '80000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('80000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('80000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select pg_temp.mk_staff('80000000-0000-4000-8000-0000000000c1', 'b5-c1@example.test', 'Comercial Um');
select pg_temp.mk_staff('80000000-0000-4000-8000-0000000000c2', 'b5-c2@example.test', 'Comercial Dois');
select is(pg_temp.rpc(:'c_adm', $$
  select public.admin_grant_role_assignment('80000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Teste B5')::text
      || public.admin_grant_role_assignment('80000000-0000-4000-8000-0000000000c2', 'commercial_admin', null, 'Teste B5')::text
$$) ~ '^[0-9a-f-]{72}$', true, 'fixture: dois administradores comerciais');

select pg_temp.new_user('80000000-0000-4000-8000-0000000000a1', 'b5-pa@example.test', '{"company":"Org B5A","full_name":"Parceira A"}');
select pg_temp.new_user('80000000-0000-4000-8000-0000000000b1', 'b5-pb@example.test', '{"company":"Org B5B","full_name":"Parceiro B"}');
select pg_temp.new_user('80000000-0000-4000-8000-0000000000f1', 'b5-cl@example.test', '{"company":"Org B5C","full_name":"Cliente"}');

insert into private.pt_partners (id, user_id, display_name, country, status, decided_at, decided_by) values
  ('81000000-0000-4000-8000-0000000000a1', '80000000-0000-4000-8000-0000000000a1', 'Parceira A B5', 'AO', 'activo', now(), '80000000-0000-4000-8000-0000000000c1'),
  ('81000000-0000-4000-8000-0000000000b1', '80000000-0000-4000-8000-0000000000b1', 'Parceiro B B5', 'AO', 'activo', now(), '80000000-0000-4000-8000-0000000000c1');
insert into private.role_assignments (user_id, role_code, team_id, reason, granted_by) values
  ('80000000-0000-4000-8000-0000000000a1', 'partner', null, 'Teste B5', '80000000-0000-4000-8000-0000000000c1'),
  ('80000000-0000-4000-8000-0000000000b1', 'partner', null, 'Teste B5', '80000000-0000-4000-8000-0000000000c1');
insert into private.pt_agreements (partner_id, kind, version_label, reference, valid_from, status, registered_by,
                                   decided_by, decided_at, signature_confirmed_by, signature_confirmed_at) values
  ('81000000-0000-4000-8000-0000000000a1', 'nda', 'v1', 'NDA-B5-A', current_date, 'aprovado',
   '80000000-0000-4000-8000-0000000000c1', '80000000-0000-4000-8000-0000000000c2', now(),
   '80000000-0000-4000-8000-0000000000c2', now()),
  ('81000000-0000-4000-8000-0000000000a1', 'contrato', 'v1', 'CT-B5-A', current_date, 'aprovado',
   '80000000-0000-4000-8000-0000000000c1', '80000000-0000-4000-8000-0000000000c2', now(),
   '80000000-0000-4000-8000-0000000000c2', now());
insert into private.pt_price_list (service_code, currency, unit_price, version, published_by)
  values ('hcm_starter', 'AOA', 1000, 1, '80000000-0000-4000-8000-0000000000c1');
insert into private.pt_prospects (id, partner_id, company_name, company_key, country, registered_by)
  values ('82000000-0000-4000-8000-0000000000a1', '81000000-0000-4000-8000-0000000000a1', 'Cliente Final B5',
          'clientefinalb5', 'AO', '80000000-0000-4000-8000-0000000000a1');
insert into private.pt_opportunities (id, reference, partner_id, prospect_id, product, title, currency, stage, created_by)
  values ('83000000-0000-4000-8000-0000000000a1', 'OP-2026-900001', '81000000-0000-4000-8000-0000000000a1',
          '82000000-0000-4000-8000-0000000000a1', 'hcm', 'Oportunidade B5', 'AOA', 'em_negociacao',
          '80000000-0000-4000-8000-0000000000a1');

select is(pg_temp.keep('proposal', pg_temp.rpc(:'c_pa', $$
  select public.pt_create_proposal('83000000-0000-4000-8000-0000000000a1')::text $$)) ~ '^[0-9a-f-]{36}$', true,
  'fixture: parceira A (aal2) cria a proposta');
select is(pg_temp.rpc(:'c_pa', format($$
  select public.pt_set_proposal_line(%L, 'hcm_starter', 2, null)::text || '/' ||
         (select public.pt_submit_proposal(%L, null))::text $$, pg_temp.v('proposal'), pg_temp.v('proposal')))
  like '2000.00/%', true, 'fixture: linha ao preço oficial (2 × 1000) e submissão');

-- =============================================================================
-- S — estrutura e superfície
-- =============================================================================
select is_empty($$
  select c.relname::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'pb\_%'
    and (not c.relrowsecurity
         or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
         or has_table_privilege(r, c.oid, 'DELETE,TRUNCATE,TRIGGER'))
$$, 'S1: as 10 tabelas pb_* são privadas, com RLS e sem privilégios para os papéis da API');

select is((select count(*)::int from pg_policies
           where schemaname in ('public', 'private')
             and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S2: políticas para papéis da API inalteradas (12)');

select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'pb\_%'
    and (not p.prosecdef or pg_get_userbyid(p.proowner) <> 'portal_definer'
         or not coalesce(p.proconfig @> array['search_path=""'], false)
         or has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or not has_function_privilege('authenticated', p.oid, 'EXECUTE'))
$$, 'S3: RPCs pb_* SECURITY DEFINER, dono portal_definer, search_path vazio, só authenticated');

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'pb\_%'), 38, 'S4: exactamente 38 RPCs pb_*');

select is(left(pg_temp.val_as('anon', null, $$ select public.pb_mfa_status()::text $$), 5), '42501',
  'S5: anon não executa RPCs do KG-B05');

select ok((select prosecdef and pg_get_userbyid(proowner) = 'portal_guard'
           from pg_proc where oid = 'private.pt_is_active_partner(uuid)'::regprocedure)
          and (select prosecdef and pg_get_userbyid(proowner) = 'portal_guard'
               from pg_proc where oid = 'private.pb_is_entitled_partner(uuid)'::regprocedure),
  'S6: pt_is_active_partner mantém dono portal_guard; pb_is_entitled_partner idem');

select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'pb\_%'
    and (has_table_privilege('portal_definer', c.oid, 'TRUNCATE')
         or (c.relname <> 'pb_rule_lines' and has_table_privilege('portal_definer', c.oid, 'DELETE')))
$$, 'S7: portal_definer sem DELETE/TRUNCATE nas tabelas pb_* (salvo linhas de regras em rascunho)');

select ok((select pg_get_constraintdef(oid) like '%pb_commission%' and pg_get_constraintdef(oid) like '%pt_price%'
           from pg_constraint where conname = 'audit_log_entity_type_valid'),
  'S8: auditoria aceita as entidades pb_* (mantendo as anteriores)');

select ok(not exists (select 1 from information_schema.column_privileges
                      where table_schema = 'auth' and grantee in ('portal_guard', 'portal_definer')),
  'S9: a M8 não concede acesso ao esquema auth');

-- =============================================================================
-- M — R-G3-05: MFA obrigatório, recuperação e revogação
-- =============================================================================
select is(left(pg_temp.rpc(:'c_pa1', $$ select public.pt_my_prospects()::text $$), 5), 'PT404',
  'M1: parceiro activo em aal1 não acede à carteira (RPC M7)');
select isnt(left(pg_temp.rpc(:'c_pa', $$ select public.pt_my_prospects()::text $$), 5), 'PT404',
  'M2: o mesmo parceiro em aal2 acede');
select is(left(pg_temp.rpc(:'c_pa1', $$ select public.pb_my_commissions()::text $$), 5), 'PT404',
  'M3: comissões também exigem aal2');
select is(pg_temp.rpc(:'c_pa1', $$ select (s->>'entitled') || '/' || (s->>'aal2') from public.pb_mfa_status() s $$),
  'true/false', 'M4: estado do MFA em aal1: parceiro habilitado, falta aal2');
select is(pg_temp.rpc(:'c_pa1', $$ select (p->>'status') || '/' || (p->>'active') from public.pt_my_partner() p $$),
  'activo/false', 'M5: pt_my_partner em aal1 não mostra acesso comercial');
select is(pg_temp.keep('rec', pg_temp.rpc(:'c_pa1', $$ select public.pb_request_mfa_recovery('Telemóvel perdido')->>'id' $$))
          ~ '^[0-9a-f-]{36}$', true, 'M6: pedido de recuperação em aal1 (dispositivo perdido)');
select is(left(pg_temp.rpc(:'c_pa1', $$ select public.pb_request_mfa_recovery('Outra vez')::text $$), 5), 'PT409',
  'M7: só um pedido aberto por parceiro');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_decide_mfa_recovery(%L, true, 'Verificado')::text $$,
                                           pg_temp.v('rec'))), 5), 'PT404',
  'M8: comercial sem papel admin não decide recuperações');
select is(left(pg_temp.rpc(:'c_adm1', format($$ select public.pb_admin_decide_mfa_recovery(%L, true, 'Verificado')::text $$,
                                             pg_temp.v('rec'))), 5), 'PT404',
  'M9: admin sem aal2 recusado');
select is(pg_temp.rpc(:'c_adm', format($$ select public.pb_admin_decide_mfa_recovery(%L, true, 'Identidade confirmada')->>'status' $$,
                                       pg_temp.v('rec'))), 'aprovado', 'M10: admin (aal2) aprova');
select is(pg_temp.rpc(:'c_adm', format($$ select public.pb_admin_mfa_recovery_ticket(%L)->>'user_id' $$, pg_temp.v('rec'))),
  '80000000-0000-4000-8000-0000000000a1', 'M11: bilhete operacional só para recuperações aprovadas');
select is(pg_temp.rpc(:'c_adm', format($$ select public.pb_admin_complete_mfa_recovery(%L)->>'status' $$, pg_temp.v('rec'))),
  'executado', 'M12: conclusão registada');
select is(left(pg_temp.rpc(:'c_adm', format($$ select public.pb_admin_mfa_recovery_ticket(%L)::text $$, pg_temp.v('rec'))), 5),
  'PT404', 'M13: bilhete indisponível depois de executado');
select is(left(pg_temp.rpc(:'c_cl', $$ select public.pb_request_mfa_recovery('Não sou parceiro')::text $$), 5), 'PT404',
  'M14: cliente que não é parceiro não pede recuperação');
select is(pg_temp.keep('rev', pg_temp.rpc(:'c_adm', $$
  select public.pb_admin_revoke_partner_mfa('81000000-0000-4000-8000-0000000000b1', 'Dispositivo comprometido')->>'status' $$)),
  'aprovado', 'M15: revogação pelo admin abre reposição aprovada');
select is(left(pg_temp.rpc(:'c_pa', $$ select public.pb_admin_mfa_recoveries(true)::text $$), 5), 'PT404',
  'M16: parceiro não lista recuperações');

-- =============================================================================
-- C — regras de comissão versionadas (PP05)
-- =============================================================================
select is(pg_temp.keep('set', pg_temp.rpc(:'c_c1', $$ select public.pb_admin_rule_set_create('AOA', 'Regras fictícias de teste')->>'id' $$))
          ~ '^[0-9a-f-]{36}$', true, 'C1: comercial prepara um conjunto de regras AOA');
select is(left(pg_temp.rpc(:'c_c1', $$ select public.pb_admin_rule_set_create('AOA', null)::text $$), 5), 'PT409',
  'C2: um só rascunho por moeda');
select is(pg_temp.rpc(:'c_c1', format($$
  select (public.pb_admin_rule_line_add(%1$L, null, null, 0, 5) ? 'id')::text || '/' ||
         (public.pb_admin_rule_line_add(%1$L, null, 'hcm_starter', 0, 10) ? 'id')::text || '/' ||
         (public.pb_admin_rule_line_add(%1$L, null, 'hcm_starter', 100000, 12) ? 'id')::text $$, pg_temp.v('set'))),
  'true/true/true', 'C3: linhas geral, por serviço e por escalão');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_rule_line_add(%L, 'hcm', null, 0, 0)::text $$, pg_temp.v('set'))), 5)
          || left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_rule_line_add(%L, 'hcm', 'hcm_starter', 0, 5)::text $$, pg_temp.v('set'))), 5),
  '2202322023', 'C4: taxa inválida e âmbito duplo recusados');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_rule_set_approve(%L, 'Aprovação')::text $$, pg_temp.v('set'))), 5),
  'PT422', 'C5: quem preparou não aprova (segregação)');
select is(pg_temp.rpc(:'c_c2', format($$ select public.pb_admin_rule_set_approve(%L, 'Revisto e aprovado')->>'status' $$, pg_temp.v('set'))),
  'aprovada', 'C6: outro comercial aprova');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_rule_line_add(%L, null, null, 50, 7)::text $$, pg_temp.v('set'))), 5),
  'PT422', 'C7: regras aprovadas ficam bloqueadas');
select is(pg_temp.rpc(:'c_c1', $$ select jsonb_array_length(public.pb_admin_rule_sets('BRL'))::text $$), '0',
  'C8: BRL independente (sem regras)');
select is(left(pg_temp.rpc(:'c_pa', $$ select public.pb_admin_rule_sets(null)::text $$), 5), 'PT404',
  'C9: parceiro não vê regras');
-- Confidencialidade comercial: condições só para parceiro aprovado, com MFA e contrato válido.
select is(pg_temp.rpc(:'c_pa', $$ select (t->0->>'currency') || '/' || jsonb_array_length(t->0->'lines') from public.pb_my_commission_terms() t $$),
  'AOA/3', 'C10: parceiro com contrato e aal2 vê as condições aprovadas');
select is(left(pg_temp.rpc(:'c_pb', $$ select public.pb_my_commission_terms()::text $$), 5), 'PT422',
  'C11: parceiro sem contrato válido não vê condições');
select is(left(pg_temp.rpc(:'c_pa1', $$ select public.pb_my_commission_terms()::text $$), 5), 'PT404',
  'C12: parceiro sem MFA (aal1) não vê condições');
select is(left(pg_temp.rpc(:'c_cl', $$ select public.pb_my_commission_terms()::text $$), 5), 'PT404',
  'C13: cliente não vê condições');
select ok(not has_function_privilege('anon', 'public.pb_my_commission_terms()', 'execute'),
  'C14: anónimo sem acesso às condições');
select is((select count(*)::int from private.audit_log where action = 'pb_rule_line_added'), 3,
  'C15: alterações às linhas de regra auditadas');

-- =============================================================================
-- K — comissões demonstrativas
-- =============================================================================
select is(pg_temp.rpc(:'c_c1', format($$ select public.pt_admin_decide_proposal(%L, true, 'Conforme', null)::text $$, pg_temp.v('proposal')))
          not like 'P%', true, 'K0: proposta aprovada centralmente (M7)');
select is((select status || '/' || net_eligible::text from private.pb_commissions where proposal_id = pg_temp.v('proposal')::uuid),
  'por_apurar/2000.00', 'K1: a aprovação cria a comissão «por apurar» com o valor líquido elegível');
select is(pg_temp.keep('com', (select id::text from private.pb_commissions where proposal_id = pg_temp.v('proposal')::uuid))
          is not null, true, 'K1b: comissão identificada');
select is(pg_temp.rpc(:'c_pa', $$ select (c->0->>'status') || '/' || coalesce(c->0->>'amount', 'null') from public.pb_my_commissions() c $$),
  'por_apurar/null', 'K2: parceiro vê a sua comissão por apurar, sem valor');
select is(pg_temp.rpc(:'c_pb', $$ select public.pb_my_commissions()::text $$), '[]', 'K3: outro parceiro não vê nada');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_commission_calculate(%L, 99)::text $$, pg_temp.v('com'))), 5),
  'PT409', 'K4: versão desactualizada recusada');
select is(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_commission_calculate(%L, 1)->>'amount' $$, pg_temp.v('com'))),
  '200.00', 'K5: apuramento pela regra mais específica do escalão (2000 × 10%)');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_commission_approve(%L, 'Conferido', 2)::text $$, pg_temp.v('com'))), 5),
  'PT422', 'K6: quem apurou não aprova');
select is(pg_temp.rpc(:'c_c2', format($$ select public.pb_admin_commission_approve(%L, 'Conferido', 2)->>'status' $$, pg_temp.v('com'))),
  'aprovada', 'K7: outro comercial aprova');
select is(pg_temp.rpc(:'c_pa', $$ select (c->0->>'status') || '/' || (c->0->>'amount') from public.pb_my_commissions() c $$),
  'aprovada/200.00', 'K8: parceiro vê o valor demonstrativo aprovado');
select is(left(pg_temp.rpc(:'c_c2', format($$ select public.pb_admin_commission_void(%L, '', 3)::text $$, pg_temp.v('com'))), 5),
  '22023', 'K9: anulação exige motivo');
select is(pg_temp.rpc(:'c_c2', format($$ select public.pb_admin_commission_void(%L, 'Proposta revista', 3)->>'status' $$, pg_temp.v('com'))),
  'anulada', 'K10: anulação com motivo');

-- =============================================================================
-- L — biblioteca e formação (PP06)
-- =============================================================================
select is(pg_temp.keep('mat', pg_temp.rpc(:'c_c1', $$
  select public.pb_admin_material_create('material', 'Guia HCM', 'Apresentação comercial', 'https://exemplo.test/hcm',
                                         array['hcm'], 'todos', null)->>'id' $$)) ~ '^[0-9a-f-]{36}$', true,
  'L1: material externo em rascunho');
select is(pg_temp.keep('curso', pg_temp.rpc(:'c_c1', $$
  select public.pb_admin_material_create('curso', 'Curso HCM', 'Formação comercial básica', 'https://exemplo.test/curso',
                                         array['hcm'], 'com_contrato', 60)->>'id' $$)) ~ '^[0-9a-f-]{36}$', true,
  'L2: curso só para parceiros com contrato, aprovação a 60%');
select is(left(pg_temp.rpc(:'c_c1', $$ select public.pb_admin_material_create('material', 'X', 'Resumo', 'http://exemplo.test', array[]::text[], 'todos', null)::text $$), 5)
          || left(pg_temp.rpc(:'c_c1', $$ select public.pb_admin_material_create('material', 'Ficheiro', 'Resumo', 'https://abc.supabase.co/storage/v1/object/x', array[]::text[], 'todos', null)::text $$), 5),
  '2202322023', 'L3: só https e nunca Storage (anexos bloqueados)');
select is(pg_temp.rpc(:'c_c1', format($$
  select (public.pb_admin_quiz_add(%1$L, 'Pergunta 1', array['Certa', 'Errada'], 0)->>'position') || '/' ||
         (public.pb_admin_quiz_add(%1$L, 'Pergunta 2', array['Errada', 'Certa', 'Outra'], 1)->>'position') $$, pg_temp.v('curso'))),
  '1/2', 'L4: duas perguntas no curso');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_material_approve(%L, 1)::text $$, pg_temp.v('mat'))), 5),
  'PT422', 'L5: quem preparou não aprova');
select is(pg_temp.rpc(:'c_c2', format($$ select (public.pb_admin_material_approve(%L, 1)->>'status') || '/' ||
                                              (public.pb_admin_material_approve(%L, 1)->>'status') $$, pg_temp.v('mat'), pg_temp.v('curso'))),
  'aprovado/aprovado', 'L6: outro comercial aprova material e curso');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_quiz_add(%L, 'Tarde', array['a', 'b'], 0)::text $$, pg_temp.v('curso'))), 5),
  'PT422', 'L7: curso aprovado não muda');
select is(pg_temp.rpc(:'c_pa', $$ select jsonb_array_length(public.pb_my_library('hcm'))::text $$)
          || '/' || pg_temp.rpc(:'c_pb', $$ select jsonb_array_length(public.pb_my_library(null))::text $$),
  '2/1', 'L8: segmentação por perfil: B (sem contrato) não vê o curso');
select is(left(pg_temp.rpc(:'c_pb', format($$ select public.pb_training(%L)::text $$, pg_temp.v('curso'))), 5), 'PT404',
  'L9: B não abre o curso restrito');
select is(pg_temp.rpc(:'c_pa', format($$ select (public.pb_training(%L)::text like '%%correct%%')::text $$, pg_temp.v('curso'))),
  'false', 'L10: o parceiro nunca recebe a resposta correcta');
select is(pg_temp.rpc(:'c_pa', format($$ select (r->>'score') || '/' || (r->>'passed') from public.pb_training_submit(%L, array[1, 0]) r $$, pg_temp.v('curso'))),
  '0/false', 'L11: avaliação reprovada');
select is(pg_temp.rpc(:'c_pa', format($$ select (r->>'score') || '/' || (r->>'passed') from public.pb_training_submit(%L, array[0, 1]) r $$, pg_temp.v('curso'))),
  '100/true', 'L12: avaliação aprovada');
select is((select status || '/' || attempts from private.pb_training where material_id = pg_temp.v('curso')::uuid),
  'concluido/2', 'L13: conclusão registada (sem certificação)');
select is(pg_temp.rpc(:'c_c2', format($$ select public.pb_admin_material_retire(%L, 'Desactualizado', 2)->>'status' $$, pg_temp.v('mat')))
          || '/' || pg_temp.rpc(:'c_pa', $$ select jsonb_array_length(public.pb_my_library(null))::text $$),
  'retirado/1', 'L14: material retirado sai da biblioteca');

-- =============================================================================
-- D — demonstrações em ambientes sintéticos (PP07)
-- =============================================================================
select is(left(pg_temp.rpc(:'c_c1', $$ select public.pb_admin_demo_env_upsert('hcm-demo', 'HCM sintético', 'hcm', 'https://demo.exemplo.test', true)::text $$), 5),
  'PT404', 'D1: só o admin autoriza ambientes');
select is(pg_temp.keep('env', pg_temp.rpc(:'c_adm', $$ select public.pb_admin_demo_env_upsert('hcm-demo', 'HCM sintético', 'hcm', 'https://demo.exemplo.test', true)->>'id' $$))
          ~ '^[0-9a-f-]{36}$', true, 'D2: admin autoriza um ambiente sintético');
select pg_temp.keep('env_pos', pg_temp.rpc(:'c_adm', $$ select public.pb_admin_demo_env_upsert('pos-demo', 'POS sintético', 'pos', 'https://pos.exemplo.test', true)->>'id' $$));
select is(pg_temp.keep('demo', pg_temp.rpc(:'c_pa', $$
  select public.pb_request_demo('hcm', '83000000-0000-4000-8000-0000000000a1', now() + interval '3 days', 'Cliente quer ver salários')->>'id' $$))
  ~ '^[0-9a-f-]{36}$', true, 'D3: parceira A pede demonstração da sua oportunidade');
select is(left(pg_temp.rpc(:'c_pb', $$ select public.pb_request_demo('hcm', '83000000-0000-4000-8000-0000000000a1', now() + interval '3 days', null)::text $$), 5)
          || left(pg_temp.rpc(:'c_pa', $$ select public.pb_request_demo('hcm', null, now() - interval '1 day', null)::text $$), 5),
  'PT40422023', 'D4: oportunidade alheia e data passada recusadas');
select is(left(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_schedule_demo(%L, %L, now() + interval '4 days', 1)::text $$,
                                           pg_temp.v('demo'), pg_temp.v('env_pos'))), 5), 'PT422',
  'D5: ambiente de outro produto recusado');
select is(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_schedule_demo(%L, %L, now() + interval '4 days', 1)->>'status' $$,
                                      pg_temp.v('demo'), pg_temp.v('env'))), 'agendado', 'D6: agendada no ambiente sintético');
select is(pg_temp.rpc(:'c_pa', $$ select d->0->'environment'->>'url' from public.pb_my_demos() d $$)
          || '|' || pg_temp.rpc(:'c_pb', $$ select public.pb_my_demos()::text $$),
  'https://demo.exemplo.test|[]', 'D7: só o próprio parceiro vê a demonstração e o ambiente');
select is(pg_temp.rpc(:'c_c1', format($$ select public.pb_admin_complete_demo(%L, 2)->>'status' $$, pg_temp.v('demo'))),
  'realizado', 'D8: demonstração realizada');

-- =============================================================================
-- H — suporte do parceiro pelo Service Desk G2
-- =============================================================================
select is(pg_temp.keep('ticket', pg_temp.rpc(:'c_pa', $$
  select public.pb_open_support('hcm_suporte', 'incidente', null, 'Dúvida de parceiro', 'Descrição sintética do pedido de suporte.',
                                'baixo', 'baixa', gen_random_uuid())->>'id' $$)) ~ '^[0-9a-f-]{36}$', true,
  'H1: parceiro abre pedido no Service Desk na sua organização');
select is(pg_temp.rpc(:'c_pa', $$ select jsonb_array_length(public.pb_my_support())::text $$)
          || '/' || pg_temp.rpc(:'c_pb', $$ select jsonb_array_length(public.pb_my_support())::text $$),
  '1/0', 'H2: só o próprio parceiro vê os seus pedidos');
select is(left(pg_temp.rpc(:'c_cl', format($$ select public.sd_client_ticket(%L)::text $$, pg_temp.v('ticket'))), 5), 'PT404',
  'H3: cliente de outra organização não abre o pedido');

-- =============================================================================
-- X — cessação: cancela demonstrações e recuperações abertas; histórico preservado
-- =============================================================================
select pg_temp.keep('demo_b', pg_temp.rpc(:'c_pb', $$ select public.pb_request_demo('hcm', null, now() + interval '5 days', null)->>'id' $$));
select is(pg_temp.rpc(:'c_c1', $$
  select public.pt_admin_set_partner_status('81000000-0000-4000-8000-0000000000b1', 'cessado', 'Fim de parceria', null)->>'status' $$) = 'cessado', true,
  'X1: parceiro B cessado');
select is((select status from private.pb_demos where id = pg_temp.v('demo_b')::uuid) || '/' ||
          (select status from private.pb_mfa_recoveries where partner_id = '81000000-0000-4000-8000-0000000000b1'),
  'cancelado/cancelado', 'X2: demonstração e reposição de MFA abertas canceladas');
select is(pg_temp.rpc(:'c_c1', $$
  select public.pt_admin_set_partner_status('81000000-0000-4000-8000-0000000000a1', 'cessado', 'Fim de parceria', null)->>'status' $$) = 'cessado'
          and left(pg_temp.rpc(:'c_pa', $$ select public.pb_my_commissions()::text $$), 5) = 'PT404'
          and (select count(*) from private.pb_commissions where partner_id = '81000000-0000-4000-8000-0000000000a1') = 1,
  true, 'X3: após cessação o parceiro perde o acesso e a comissão fica no histórico');

-- =============================================================================
-- U — auditoria
-- =============================================================================
select is_empty($$
  select action from private.audit_log
  where action like 'pb\_%' and (coalesce(after::text, '') ~* '(reason|motivo|notes|url|title)'
                                 or coalesce(before::text, '') ~* '(reason|motivo|notes|url|title)')
$$, 'U1: auditoria pb_* sem texto livre');
select ok((select count(*) from private.pt_events where entity in ('commission', 'training', 'demo', 'mfa_recovery', 'support')) >= 10,
  'U2: histórico do parceiro com eventos de comissões, formação, demonstrações, MFA e suporte');

select * from finish();
rollback;
