-- =============================================================================
-- KILVORA GROUP — WEBSITE — Testes pgTAP da M10 / WEB-PREMIUM-02
-- Cobertura: superfície (S), avaliações e moderação (R), relacionamento — reclamações,
-- sugestões, elogios e informações (L), campanhas (K), Media & Academy (M), FAQ administrável
-- e indicadores (Q) e auditoria (U). Pressupõe base sem arranque concluído (CI ou instância
-- local isolada).
-- Executar: npx.cmd supabase test db   (transacção revertida no fim)
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm  '{"sub":"a1000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"web-adm@example.test"}'
\set c_com  '{"sub":"a1000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"web-com@example.test"}'
\set c_com1 '{"sub":"a1000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal1","email":"web-com@example.test"}'
\set c_op   '{"sub":"a1000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"web-op@example.test"}'
\set c_ag   '{"sub":"a1000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal2","email":"web-ag@example.test"}'
\set c_mg   '{"sub":"a1000000-0000-4000-8000-0000000000e4","role":"authenticated","aal":"aal2","email":"web-mg@example.test"}'
\set c_a    '{"sub":"a1000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal1","email":"web-a@example.test"}'
\set c_b    '{"sub":"a1000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal1","email":"web-b@example.test"}'
\set c_n    '{"sub":"a1000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1","email":"web-n@example.test"}'

select plan(83);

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
  c_adm text := '{"sub":"a1000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2"}';
begin
  return pg_temp.rpc(c_adm, format('select public.admin_provision_staff(%L)::text', p_email))
      || '/' || (select 'u' from (select pg_temp.new_user(p_id, p_email, jsonb_build_object('full_name', p_name), true)) x)
      || '/' || pg_temp.rpc(c_adm, format('select public.grant_role(%L, ''operador'')::text', p_id));
end
$fn$;

-- Campanha (dados para web_admin_save_campaign), com período relativo a now().
create function pg_temp.camp(p_title text, p_active boolean, p_start interval, p_end interval,
                             p_link text default '/produtos/hcm')
  returns text language sql stable as $fn$
  select jsonb_build_object('title', p_title, 'body', 'Campanha sintética de teste.', 'cta_label', 'Saber mais',
                            'link_url', p_link, 'position', 'home-faixa', 'market', 'todos',
                            'starts_at', now() + p_start, 'ends_at', now() + p_end, 'priority', 60,
                            'active', p_active)::text
$fn$;

create function pg_temp.media(p_title text, p_source text, p_url text, p_visibility text)
  returns text language sql immutable as $fn$
  select jsonb_build_object('title', p_title, 'category', 'formacao', 'product', 'hcm', 'kind', 'video',
                            'source_kind', p_source, 'url', p_url, 'visibility', p_visibility,
                            'status', 'publicado')::text
$fn$;

create function pg_temp.faq(p_key text, p_status text, p_answer text)
  returns text language sql immutable as $fn$
  select jsonb_build_object('key', p_key, 'area', 'hcm', 'category', 'geral',
                            'question_ao', 'Pergunta sintética de teste?', 'answer_ao', p_answer,
                            'availability', 'disponivel', 'status', p_status,
                            'source', 'Catálogo de teste', 'owner', 'Equipa comercial')::text
$fn$;

-- Tratamento de um registo de relacionamento (versão não verificada).
create function pg_temp.upd(p_claims text, p_id text, p_status text, p_priority text, p_assign boolean,
                            p_sd text, p_note text, p_public boolean, p_resolution text)
  returns text language sql as $fn$
  select pg_temp.rpc(p_claims, format(
    'select public.web_admin_update_feedback(%L, %L, %L, %L, %L, %L, %L, %L, null)::text',
    p_id, p_status, p_priority, p_assign, p_sd, p_note, p_public, p_resolution))
$fn$;

create function pg_temp.fb(p_claims text, p_kind text, p_subject text, p_account text, p_consent boolean default true)
  returns text language sql as $fn$
  select pg_temp.rpc(p_claims, format(
    'select public.web_submit_feedback(%L, ''hcm'', %L, %L, ''Contacto Sintético'', null, null, %L, %L, false)::text',
    p_kind, p_subject, 'Descrição sintética do registo: ' || p_subject, p_account, p_consent))
$fn$;

-- -----------------------------------------------------------------------------
-- Fixtures: admin (D13), comercial, operador sem papéis, agente sd_n1, gestor do suporte,
-- 2 clientes com organização e 1 cliente sem organização
-- -----------------------------------------------------------------------------
select ok(not exists (select 1 from private.system_bootstrap)
          and not exists (select 1 from public.user_roles where role = 'admin'),
  'BS-0: base sem arranque (pressuposto dos testes)');

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('web-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('a1000000-0000-4000-8000-0000000000ad', 'web-adm@example.test', '{"full_name":"Admin WEB"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', 'a1000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('a1000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('a1000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

select is(pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000c1', 'web-com@example.test', 'Comercial WEB')
          || ' ' || pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000c2', 'web-op@example.test', 'Operador WEB')
          || ' ' || pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000e1', 'web-ag@example.test', 'Agente WEB')
          || ' ' || pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000e4', 'web-mg@example.test', 'Gestor WEB')
          ~ '^([^ ]*/u/[^ ]* ?){4}$', true, 'fixture: quatro operadores provisionados');
select pg_temp.keep('team', pg_temp.rpc(:'c_adm', $$ select public.admin_create_team('web-sd', 'Suporte WEB', 'hcm')::text $$));
select is(pg_temp.rpc(:'c_adm', format($$ select public.admin_set_team_member(%L, 'a1000000-0000-4000-8000-0000000000e1', true)::text $$,
            pg_temp.v('team'))) !~ '^[0-9A-Z]{5}:'
          and pg_temp.rpc(:'c_adm', $$ select public.admin_grant_role_assignment('a1000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Teste WEB')::text $$) ~ '^[0-9a-f-]{36}$'
          and pg_temp.rpc(:'c_adm', format($$ select public.admin_grant_role_assignment('a1000000-0000-4000-8000-0000000000e1', 'sd_n1', %L, 'Teste WEB')::text $$,
            pg_temp.v('team'))) ~ '^[0-9a-f-]{36}$'
          and pg_temp.rpc(:'c_adm', $$ select public.admin_grant_role_assignment('a1000000-0000-4000-8000-0000000000e4', 'sd_manager', null, 'Teste WEB')::text $$) ~ '^[0-9a-f-]{36}$',
  true, 'fixture: commercial_admin, sd_n1 (com equipa) e sd_manager');

select pg_temp.new_user('a1000000-0000-4000-8000-0000000000a1', 'web-a@example.test', '{"company":"Org WEB A","full_name":"Cliente A"}');
select pg_temp.new_user('a1000000-0000-4000-8000-0000000000b1', 'web-b@example.test', '{"company":"Org WEB B","full_name":"Cliente B"}');
select pg_temp.new_user('a1000000-0000-4000-8000-0000000000f1', 'web-n@example.test', '{"full_name":"Cliente N"}');
-- Todo o registo cria uma «Conta pessoal»; o cliente N fica sem qualquer organização.
delete from public.account_members where user_id = 'a1000000-0000-4000-8000-0000000000f1';
select pg_temp.keep('acc_a', (select account_id::text from public.account_members where user_id = 'a1000000-0000-4000-8000-0000000000a1'));
select pg_temp.keep('acc_b', (select account_id::text from public.account_members where user_id = 'a1000000-0000-4000-8000-0000000000b1'));
select ok(pg_temp.v('acc_a') is not null and pg_temp.v('acc_b') is not null
          and not exists (select 1 from public.account_members where user_id = 'a1000000-0000-4000-8000-0000000000f1'),
  'fixture: clientes A e B com organização; cliente N sem organização');

-- =============================================================================
-- S — superfície
-- =============================================================================
select set_eq($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'web\_%' and c.relrowsecurity
$$, array['web_reviews', 'web_feedback', 'web_feedback_events', 'web_campaigns', 'web_media', 'web_faq_entries',
          'web_faq_votes']
   || case when to_regclass('private.web_campaign_stats') is not null
           then array['web_campaign_stats', 'web_track_buckets'] else array[]::text[] end,
  'S1: 7 tabelas web_* privadas, todas com RLS (+ 2 tabelas de contagem com a M11)');
select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind in ('r', 'S') and c.relname like 'web\_%'
    and case when c.relkind = 'r'
             then has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
                  or has_table_privilege(r, c.oid, 'DELETE,TRUNCATE')
             else has_sequence_privilege(r, c.oid, 'USAGE,SELECT,UPDATE') end
$$, 'S2: tabelas e sequência web_* sem privilégios para PUBLIC/anon/authenticated/service_role');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'web\_%' and p.prosecdef
             and pg_get_userbyid(p.proowner) = 'portal_definer'
             and coalesce(p.proconfig @> array['search_path=""'], false)
             and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
          case when to_regclass('private.web_campaign_stats') is null then 24 else 27 end,
  'S3: 24 RPCs (27 com a M11) web_* SECURITY DEFINER, dono portal_definer, search_path vazio, EXECUTE authenticated');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.proname like 'web\_%'
    and (p.proacl is null
         or (has_function_privilege('anon', p.oid, 'EXECUTE')
             and (to_regclass('private.web_campaign_stats') is null
                  or p.proname not in ('web_public_reviews', 'web_public_campaigns', 'web_public_media',
                                       'web_public_faq', 'web_track_campaign')))
         or has_function_privilege('service_role', p.oid, 'EXECUTE')
         or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0))
$$, 'S4/C9: nenhuma função web_* executável por PUBLIC ou service_role; anon só nas excepções C9-R/C9-W (M11)');
select is(left(pg_temp.val_as('anon', '{"role":"anon"}', $$ select public.web_public_reviews('hcm')::text $$), 5)
          || '/' || left(pg_temp.val_as('anon', '{"role":"anon"}', $$ select public.web_public_faq()::text $$), 5)
          || '/' || left(pg_temp.val_as('anon', '{"role":"anon"}', $$ select public.web_public_campaigns('home-faixa', null, null)::text $$), 5)
          || '/' || left(pg_temp.val_as('anon', '{"role":"anon"}', $$ select public.web_public_media(null)::text $$), 5),
  case when to_regclass('private.web_campaign_stats') is null then '42501/42501/42501/42501' else '{"cou/{"hid/[]/[]' end,
  'S5: sem a M11, anon não executa as leituras web_public_*; com a M11 (C9-R), lê-as sem erro');
select is(left(pg_temp.val_as('anon', '{"role":"anon"}', $$
  select public.web_submit_review('hcm', 5, 'Comentário anónimo de teste suficiente.', 'Anónimo', null, true)::text $$), 5),
  '42501', 'S6: anon não submete avaliações');
select set_eq($$
  select p.proname::text || '/' || pg_get_userbyid(p.proowner) || '/' || p.prosecdef::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname like 'web\_%'
$$, array['web_text/portal_definer/false', 'web_hash/portal_definer/false', 'web_feedback_event/portal_definer/false',
          'web_is_customer/portal_guard/true', 'web_can_view_metrics/portal_guard/true'],
  'S7: funções internas web_* (dono portal_definer) e auxiliares (dono portal_guard, SECURITY DEFINER)');
select is_empty($$
  select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname like 'web\_%'
    and (has_function_privilege('authenticated', p.oid, 'EXECUTE')
         or (p.proname in ('web_is_customer', 'web_can_view_metrics')
             and not has_function_privilege('portal_definer', p.oid, 'EXECUTE')))
$$, 'S8: funções privadas web_* fora da API (auxiliares só para portal_definer)');
select is((select count(*)::int from pg_policies where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]), 12,
  'S9: as políticas dos papéis da API continuam 12');

-- =============================================================================
-- R — avaliações e moderação
-- =============================================================================
select is(pg_temp.keep('rv_a_hcm', pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('hcm', 5, 'Excelente plataforma de gestão de pessoas.', 'Ana Publicada', 'Org WEB A', true)::text $$))::jsonb ->> 'status',
  'pendente', 'R1: cliente submete avaliação (pendente)');
select is(left(pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('hcm', 4, 'Segunda avaliação ao mesmo produto de teste.', 'Ana', null, true)::text $$), 5),
  'PT409', 'R2: segunda avaliação ao mesmo produto recusada');
select is(left(pg_temp.rpc(:'c_a', $$ select public.web_submit_review('core', 0, 'Comentário de teste com tamanho válido.', 'Ana', null, true)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', $$ select public.web_submit_review('core', 6, 'Comentário de teste com tamanho válido.', 'Ana', null, true)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', $$ select public.web_submit_review('core', 4, 'Curto.', 'Ana', null, true)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', $$ select public.web_submit_review('erp', 4, 'Comentário de teste com tamanho válido.', 'Ana', null, true)::text $$), 5),
  '22023/22023/22023/22023', 'R3: nota 0/6, comentário curto e produto inválido recusados');
select pg_temp.keep('rv_a_core', pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('core', 4, 'Avaliação sem consentimento de publicação.', 'Ana Privada', 'Org Privada', false) ->> 'id' $$));
select pg_temp.keep('rv_a_pos', pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('pos', 2, 'Avaliação a rejeitar pela moderação.', 'Ana Rejeitada', null, true) ->> 'id' $$));
select is(left(pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('websites', 5, 'Quarta avaliação no mesmo dia de teste.', 'Ana', null, true)::text $$), 5),
  'PT429', 'R4: limite de 3 avaliações em 24 h');
select pg_temp.keep('rv_b_hcm', pg_temp.rpc(:'c_b', $$
  select public.web_submit_review('hcm', 3, 'Avaliação pendente do cliente B de teste.', 'Bruno Pendente', 'Empresa Pendente', true) ->> 'id' $$));
select is(left(pg_temp.rpc(:'c_op', $$ select public.web_admin_reviews(null)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_com1', $$ select public.web_admin_reviews(null)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', $$ select public.web_admin_reviews(null)::text $$), 5),
  'PT404/PT404/PT404', 'R5: operador sem papel comercial, comercial aal1 e cliente não acedem à moderação');
select is(pg_temp.rpc(:'c_com', $$ select jsonb_array_length(public.web_admin_reviews('pendente'))::text $$), '4',
  'R6: comercial (aal2) vê as 4 avaliações pendentes');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'publicar', null, 1) ->> 'status' $$,
  pg_temp.v('rv_a_hcm')::jsonb ->> 'id')), 'publicada', 'R7: comercial publica avaliação com consentimento');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'publicar', null, 1)::text $$,
  pg_temp.v('rv_a_core'))), 'PT422:consent_missing', 'R8: publicar sem consentimento recusado (consent_missing)');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'rejeitar', null, 1)::text $$,
  pg_temp.v('rv_a_pos'))), '22023:reason_required', 'R9: rejeitar exige motivo');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'rejeitar', 'Conteúdo fora do âmbito.', 1) ->> 'status' $$,
  pg_temp.v('rv_a_pos'))), 'rejeitada', 'R10: rejeição com motivo');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'responder', 'Obrigado pela avaliação.', 9)::text $$,
  pg_temp.v('rv_a_hcm')::jsonb ->> 'id')), 'PT409:version_conflict', 'R11: conflito de versão na moderação');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'responder', 'Obrigado pela avaliação.', 2) ->> 'version' $$,
  pg_temp.v('rv_a_hcm')::jsonb ->> 'id')), '3', 'R12: resposta pública registada');
select is(pg_temp.rpc(:'c_b', $$ select (public.web_public_reviews('hcm') ->> 'count') || '/' || (public.web_public_reviews('hcm') ->> 'average')
                                        || '/' || (public.web_public_reviews('todos') ->> 'count') $$),
  '1/5.0/1', 'R13: leitura pública só com publicadas; média só sobre publicadas');
select is(pg_temp.rpc(:'c_b', $$ select (public.web_public_reviews('hcm') -> 'items' -> 0 ->> 'display_name') || '/'
                                        || (public.web_public_reviews('hcm') -> 'items' -> 0 ->> 'company') || '/'
                                        || (public.web_public_reviews('hcm') -> 'items' -> 0 ->> 'response') $$),
  'Ana Publicada/Org WEB A/Obrigado pela avaliação.', 'R14: avaliação publicada com nome, empresa e resposta');
select is(pg_temp.rpc(:'c_b', $$ select (public.web_public_reviews('todos')::text ~ 'Bruno|Pendente|Privada|Rejeitada|author')::text $$),
  'false', 'R15: nome/empresa de avaliações não publicadas nunca aparecem (nem o autor)');
select is(pg_temp.rpc(:'c_b', $$ select string_agg(x ->> 'status', ',') from jsonb_array_elements(public.web_my_reviews()) x $$),
  'pendente', 'R16: o cliente vê só as próprias avaliações');

-- =============================================================================
-- L — relacionamento (reclamações, sugestões, elogios, informações)
-- =============================================================================
select is(pg_temp.keep('f1', pg_temp.fb(:'c_a', 'reclamacao', 'Problema na exportação', pg_temp.v('acc_a')))::jsonb ->> 'protocol'
          ~ '^RL-[0-9]{4}-[0-9]{6}$', true, 'L1: cliente submete reclamação e recebe protocolo RL-AAAA-NNNNNN');
select is((select status || '/' || contact_email || '/' || (account_id::text = pg_temp.v('acc_a'))::text
           from private.web_feedback where id = (pg_temp.v('f1')::jsonb ->> 'id')::uuid),
  'recebido/web-a@example.test/true', 'L2: registo recebido com o email da sessão e a organização própria');
select is(left(pg_temp.fb(:'c_a', 'sugestao', 'Sem consentimento', null, false), 5), '22023',
  'L3: sem consentimento de privacidade recusado');
select is(left(pg_temp.fb(:'c_a', 'sugestao', 'Organização alheia', pg_temp.v('acc_b')), 5), 'PT404',
  'L4: organização alheia recusada');
select is(left(pg_temp.fb(:'c_a', 'reclamacao', 'Problema na exportação', pg_temp.v('acc_a')), 5), 'PT409',
  'L5: duplicado em 24 h recusado');
select pg_temp.keep('f2', pg_temp.fb(:'c_a', 'sugestao', 'Sugestão de relatório', null));
select pg_temp.keep('f3', pg_temp.fb(:'c_a', 'elogio', 'Elogio ao atendimento', null));
select pg_temp.keep('f4', pg_temp.fb(:'c_a', 'informacao', 'Pedido de informação', null));
select pg_temp.keep('f5', pg_temp.fb(:'c_a', 'reclamacao', 'Segunda reclamação', null));
select is(left(pg_temp.fb(:'c_a', 'sugestao', 'Sexto registo do dia', null), 5)
          || '/' || (select count(*)::text from private.web_feedback where author_id = 'a1000000-0000-4000-8000-0000000000a1'),
  'PT429/5', 'L6: limite de 5 registos em 24 h');
select pg_temp.keep('f1id', pg_temp.v('f1')::jsonb ->> 'id');
select is(left(pg_temp.rpc(:'c_b', format($$ select public.web_my_feedback_detail(%L)::text $$, pg_temp.v('f1id'))), 5)
          || '/' || left(pg_temp.rpc(:'c_b', format($$ select public.web_feedback_reply(%L, 'Mensagem de terceiro.')::text $$, pg_temp.v('f1id'))), 5)
          || '/' || pg_temp.rpc(:'c_b', $$ select jsonb_array_length(public.web_my_feedback())::text $$),
  'PT404/PT404/0', 'L7: outro cliente não vê nem responde ao registo de A');
select is(left(pg_temp.rpc(:'c_com', $$ select public.web_admin_feedback(null)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_op', $$ select public.web_admin_feedback(null)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', format($$ select public.web_admin_feedback_detail(%L)::text $$, pg_temp.v('f1id'))), 5),
  'PT404/PT404/PT404', 'L8: comercial sem papel de suporte, operador e cliente não acedem à consola de relacionamento');
select is(pg_temp.rpc(:'c_ag', $$ select jsonb_array_length(public.web_admin_feedback('recebido'))::text $$), '5',
  'L9: agente do suporte (sd_n1, aal2) lista os registos');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), 'encaminhado', null, false, null, null, false, null),
  'PT422:sd_reference_required', 'L10: encaminhar exige referência SD');
select is(left(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), null, null, false, 'SD-26-1', null, false, null), 5), '22023',
  'L11: referência SD com formato inválido recusada');
select is(left(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), null, 'critica', false, null, null, false, null), 5), 'PT404',
  'L12: prioridade crítica reservada à gestão do suporte');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), 'em_analise', 'alta', true, null, 'Nota interna confidencial de teste.', false, null)::jsonb ->> 'status',
  'em_analise', 'L13: agente assume o registo, altera estado e prioridade com nota interna');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), null, null, false, null, 'Estamos a analisar o seu pedido.', true, null)::jsonb ->> 'version',
  '3', 'L14: nota pública registada');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), 'resolvido', null, false, null, null, false, null),
  'PT422:resolution_required', 'L15: resolver exige resolução');
select is(pg_temp.rpc(:'c_ag', format($$ select public.web_admin_update_feedback(%L, null, null, false, null, 'Nota em versão antiga.', false, null, 1)::text $$,
  pg_temp.v('f1id'))), 'PT409:version_conflict', 'L16: conflito de versão no tratamento');
select is(pg_temp.upd(:'c_mg', pg_temp.v('f1id'), null, 'critica', false, null, null, false, null)::jsonb ->> 'priority',
  'critica', 'L17: gestor do suporte define prioridade crítica');
select is(pg_temp.rpc(:'c_a', format($$ select (public.web_my_feedback_detail(%L)::text ~ 'Estamos a analisar')::text || '/'
                                              || (public.web_my_feedback_detail(%L)::text ~ 'confidencial|critica|alta|priority')::text $$,
  pg_temp.v('f1id'), pg_temp.v('f1id'))), 'true/false', 'L18: autor vê a nota pública e não vê nota interna nem prioridade');
select is(pg_temp.rpc(:'c_ag', format($$ select (public.web_admin_feedback_detail(%L)::text ~ 'Nota interna confidencial')::text $$,
  pg_temp.v('f1id'))), 'true', 'L19: o suporte vê o histórico completo (incluindo notas internas)');
select pg_temp.keep('l20', pg_temp.upd(:'c_ag', pg_temp.v('f1id'), 'encaminhado', null, false, 'sd-2026-000123', null, false, null));
select is((pg_temp.v('l20')::jsonb ->> 'status') || '/' || (select sd_reference from private.web_feedback where id = pg_temp.v('f1id')::uuid),
  'encaminhado/SD-2026-000123', 'L20: encaminhamento para o Service Desk por referência SD');
-- DEFEITO M10 (por corrigir na migração): web_feedback_reply faz SELECT … FOR UPDATE como portal_definer e a
-- política portal_definer_update de private.web_feedback só admite agentes (sd_is_agent) — o autor recebe
-- sempre PT404. Mantido como TODO com o comportamento esperado.
select is(pg_temp.rpc(:'c_a', format($$ select public.web_feedback_reply(%L, 'Obrigado, aguardamos.') ->> 'id' $$, pg_temp.v('f1id'))),
  pg_temp.v('f1id'), 'L21: autor envia mensagem de acompanhamento');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), 'encerrado', null, false, null, null, false, 'Resolvido com orientação ao cliente.')::jsonb ->> 'status',
  'encerrado', 'L22: encerramento com resolução');
select is(pg_temp.upd(:'c_ag', pg_temp.v('f1id'), null, null, false, null, 'Nota após encerramento.', false, null),
  'PT422:closed', 'L23: registo encerrado não aceita alterações do suporte');
select ok(pg_temp.rpc(:'c_a', format($$ select public.web_feedback_reply(%L, 'Mais uma mensagem.')::text $$, pg_temp.v('f1id'))) ~ '^PT4',
  'L23b: registo encerrado não aceita mensagens do autor (recusado)');
select is(left(pg_temp.rpc(:'c_a', format($$ select public.web_feedback_reply(%L, 'Mais uma mensagem.')::text $$, pg_temp.v('f1id'))), 5),
  'PT422', 'L23c: mensagem em registo encerrado recusada com PT422 (closed)');
select is(pg_temp.rpc(:'c_a', format($$ select public.web_my_feedback_detail(%L) ->> 'resolution' $$, pg_temp.v('f1id'))),
  'Resolvido com orientação ao cliente.', 'L24: autor vê a resolução');

-- =============================================================================
-- K — campanhas
-- =============================================================================
select is(pg_temp.keep('k1', pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha HCM activa', true, interval '-1 hour', interval '7 days'))))::jsonb ->> 'version', '1',
  'K1: comercial cria campanha activa');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha maliciosa', true, interval '-1 hour', interval '7 days', 'javascript:alert(1)'))), 5)
          || '/' || left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha em http', true, interval '-1 hour', interval '7 days', 'http://example.com/x'))), 5),
  '22023/22023', 'K2: ligação javascript: ou http recusada');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha invertida', true, interval '7 days', interval '1 day'))), 5), '22023', 'K3: datas invertidas recusadas');
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha inactiva', false, interval '-1 hour', interval '7 days')));
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha futura', true, interval '2 days', interval '9 days')));
select is(pg_temp.rpc(:'c_a', $$ select string_agg(x ->> 'title', ',') from jsonb_array_elements(public.web_public_campaigns('home-faixa', 'hcm', 'ao')) x $$),
  'Campanha HCM activa', 'K4: leitura pública só com campanhas activas e dentro do período');
select is(left(pg_temp.rpc(:'c_op', $$ select public.web_admin_campaigns()::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_a', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null)::text $$,
  pg_temp.camp('Campanha de cliente', true, interval '-1 hour', interval '7 days'))), 5),
  'PT404/PT404', 'K5: operador e cliente não gerem campanhas');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(%L, %L::jsonb, 5)::text $$,
  pg_temp.v('k1')::jsonb ->> 'id', pg_temp.camp('Campanha HCM revista', true, interval '-1 hour', interval '7 days'))),
  'PT409:version_conflict', 'K6: conflito de versão na edição');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(%L, %L::jsonb, 1) ->> 'version' $$,
  pg_temp.v('k1')::jsonb ->> 'id', pg_temp.camp('Campanha HCM revista', false, interval '-1 hour', interval '7 days')))
          || '/' || pg_temp.rpc(:'c_a', $$ select jsonb_array_length(public.web_public_campaigns('home-faixa', 'hcm', 'ao'))::text $$),
  '2/0', 'K7: edição com versão; campanha desactivada deixa de ser pública');
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(%L, %L::jsonb, 2)::text $$,
  pg_temp.v('k1')::jsonb ->> 'id', pg_temp.camp('Campanha HCM activa', true, interval '-1 hour', interval '7 days')));

-- =============================================================================
-- M — KILVORA Media & Academy
-- =============================================================================
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null) ->> 'version' $$,
  pg_temp.media('Vídeo público HCM', 'ficheiro', '/media/x.mp4', 'publico'))), '1', 'M1: ficheiro próprio /media/x.mp4 aceite');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null)::text $$,
  pg_temp.media('Vídeo inseguro', 'ligacao', 'http://example.com/v', 'publico'))), 5)
          || '/' || left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null)::text $$,
  pg_temp.media('Vídeo fora de /media', 'ficheiro', '/outro/x.mp4', 'publico'))), 5),
  '22023/22023', 'M2: ligação http e ficheiro fora de /media/ recusados');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null) ->> 'version' $$,
  pg_temp.media('Vídeo reservado a clientes', 'ficheiro', '/media/reservado.mp4', 'clientes'))), '1', 'M3: conteúdo reservado a clientes');
select is(pg_temp.rpc(:'c_a', $$ select string_agg(x ->> 'title', ',') from jsonb_array_elements(public.web_public_media(null)) x $$),
  'Vídeo público HCM', 'M4: biblioteca pública sem conteúdos reservados');
select is(pg_temp.rpc(:'c_a', $$ select jsonb_array_length(public.web_client_media(null))::text $$), '2',
  'M5: cliente com organização vê públicos e reservados');
select is(left(pg_temp.rpc(:'c_n', $$ select public.web_client_media(null)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_ag', $$ select public.web_client_media(null)::text $$), 5),
  'PT404/42501', 'M6: cliente sem organização (PT404) e operador (42501) não vêem conteúdos reservados');
-- DEFEITO M10 (por corrigir na migração): private.web_is_customer não filtra account_members.revoked_at nem
-- accounts.status (ao contrário de private.is_account_member), logo um membro revogado mantém o acesso.
insert into public.account_members (account_id, user_id, member_role, revoked_at, revoked_by)
  values (pg_temp.v('acc_a')::uuid, 'a1000000-0000-4000-8000-0000000000f1', 'membro', now(),
          'a1000000-0000-4000-8000-0000000000a1');
select is(left(pg_temp.rpc(:'c_n', $$ select public.web_client_media(null)::text $$), 5), 'PT404',
  'M7: membro com filiação revogada não vê conteúdos reservados');
delete from public.account_members where user_id = 'a1000000-0000-4000-8000-0000000000f1';

-- =============================================================================
-- Q — FAQ administrável e indicadores
-- =============================================================================
select is(left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-sem-resposta', 'publicada', null))), 5), '22023', 'Q1: publicar sem resposta recusado');
select is(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null) ->> 'version' $$,
  pg_temp.faq('hcm-teste-pergunta', 'publicada', 'Resposta sintética de teste.'))), '1', 'Q2: pergunta publicada');
select is(left(pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-teste-pergunta', 'rascunho', null))), 5), 'PT409', 'Q3: chave duplicada recusada');
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-antiga', 'arquivada', 'Resposta antiga de teste.')));
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-rascunho', 'rascunho', null)));
select is(pg_temp.rpc(:'c_a', $$ select (select string_agg(x ->> 'key', ',') from jsonb_array_elements(public.web_public_faq() -> 'entries') x)
                                        || '/' || (public.web_public_faq() -> 'hidden')::text $$),
  'hcm-teste-pergunta/["hcm-antiga"]', 'Q4: leitura pública com publicadas e chaves arquivadas em hidden');
select is(left(pg_temp.rpc(:'c_a', $$ select public.web_admin_save_faq(null, '{}'::jsonb, null)::text $$), 5), 'PT404',
  'Q5: cliente não gere a FAQ');
select pg_temp.keep('q6', pg_temp.rpc(:'c_a', $$ select public.web_faq_vote('hcm-teste-pergunta', true) ->> 'useful' $$)
          || '/' || pg_temp.rpc(:'c_a', $$ select public.web_faq_vote('hcm-teste-pergunta', false) ->> 'useful' $$)
          || '/' || pg_temp.rpc(:'c_b', $$ select public.web_faq_vote('hcm-teste-pergunta', true) ->> 'useful' $$));
select is(pg_temp.v('q6') || '/' || (select count(*)::text from private.web_faq_votes where faq_key = 'hcm-teste-pergunta')
          || '/' || (select useful::text from private.web_faq_votes where profile_id = 'a1000000-0000-4000-8000-0000000000a1'),
  'true/false/true/2/false', 'Q6: um voto por pergunta e utilizador, alterável');
select is(left(pg_temp.rpc(:'c_a', $$ select public.web_faq_vote('Chave Inválida', true)::text $$), 5), '22023',
  'Q7: voto com chave inválida recusado');
select is(pg_temp.rpc(:'c_com', $$
  select concat_ws('/', m -> 'reviews' ->> 'pending', m -> 'reviews' ->> 'published', m -> 'reviews' ->> 'rejected',
                   m -> 'reviews' ->> 'average', m -> 'feedback' ->> 'open', m -> 'feedback' ->> 'resolved',
                   m -> 'feedback' ->> 'complaints', m -> 'feedback' ->> 'suggestions', m -> 'feedback' ->> 'praise',
                   m -> 'feedback' ->> 'information', m -> 'campaigns' ->> 'live', m -> 'campaigns' ->> 'total',
                   m -> 'media' ->> 'published', m -> 'media' ->> 'restricted', m -> 'faq' ->> 'entries',
                   m -> 'faq' ->> 'published', m -> 'faq' ->> 'useful', m -> 'faq' ->> 'not_useful')
  from (select public.web_admin_metrics() as m) x $$),
  '2/1/1/5.0/4/1/2/1/1/1/1/3/2/1/3/1/1/1', 'Q8: indicadores agregados correctos (comercial)');
select is(pg_temp.rpc(:'c_mg', $$ select public.web_admin_metrics() -> 'feedback' ->> 'open' $$), '4',
  'Q9: gestão do suporte também vê os indicadores');
select is(left(pg_temp.rpc(:'c_a', $$ select public.web_admin_metrics()::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_ag', $$ select public.web_admin_metrics()::text $$), 5),
  'PT404/PT404', 'Q10: cliente e agente sem gestão não vêem indicadores');

-- =============================================================================
-- U — auditoria
-- =============================================================================
select set_eq($$ select distinct action from private.audit_log where action like 'web\_%' $$,
  array['web_review_submitted', 'web_review_publicada', 'web_review_rejeitada', 'web_review_responded',
        'web_feedback_submitted', 'web_feedback_updated', 'web_campaign_created', 'web_campaign_updated',
        'web_media_created', 'web_faq_created'],
  'U1: acções web_* auditadas');
select is_empty($$
  select a.id::text from private.audit_log a
  where a.action like 'web\_%'
    and (coalesce(a.before::text, '') || coalesce(a.after::text, ''))
        ~* 'Excelente|Problema|Nota interna|Estamos|Resolvido|Ana |Bruno|Org WEB|@|Campanha|Vídeo|Pergunta|Obrigado'
$$, 'U2: auditoria web_* sem texto livre nem dados pessoais');
select is((select count(*)::int from private.audit_log where action = 'web_feedback_submitted'
           and after - 'kind' - 'product' = '{}'::jsonb and actor_id = 'a1000000-0000-4000-8000-0000000000a1'), 5,
  'U3: submissões auditadas só com tipo e produto, atribuídas ao autor');
select ok(not has_table_privilege('portal_definer', 'private.web_feedback_events', 'UPDATE')
          and not has_table_privilege('portal_definer', 'private.web_feedback_events', 'DELETE')
          and not has_table_privilege('portal_definer', 'private.web_reviews', 'DELETE')
          and not has_table_privilege('portal_definer', 'private.web_feedback', 'DELETE'),
  'U4: histórico append-only e sem eliminação de avaliações/registos');

select * from finish();
rollback;
