-- =============================================================================
-- KILVORA GROUP — WEBSITE — Testes pgTAP da M11 / WEB-PREMIUM-02.R1
-- Cobertura: excepção anónima nominal C9-R/C9-W (A), confidencialidade das leituras públicas (P),
-- contagem anónima de campanhas e limites (W), indicadores comerciais (I) e ligação de estado ao
-- Service Desk (D). Fixtures iguais às da m10. Pressupõe base sem arranque concluído.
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

select plan(20);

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

create function pg_temp.anon(p_sql text) returns text language sql as $fn$
  select pg_temp.val_as('anon', '{"role":"anon"}', p_sql)
$fn$;

-- =============================================================================
-- A — excepção anónima nominal
-- =============================================================================
select set_eq($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'EXECUTE')
$$, array['web_public_reviews(text)', 'web_public_campaigns(text,text,text)', 'web_public_media(text)',
          'web_public_faq()', 'web_track_campaign(uuid,text)'],
  'A1: anon executa exactamente as 5 excepções C9-R/C9-W');
select is(left(pg_temp.anon($$ select public.web_submit_review('hcm', 5, 'Comentário anónimo suficiente.', 'X', null, true)::text $$), 5)
          || '/' || left(pg_temp.anon($$ select public.web_admin_reviews(null)::text $$), 5)
          || '/' || left(pg_temp.anon($$ select public.web_my_feedback()::text $$), 5)
          || '/' || left(pg_temp.anon($$ select public.web_admin_metrics()::text $$), 5)
          || '/' || left(pg_temp.anon($$ select public.web_admin_campaign_stats(30)::text $$), 5)
          || '/' || left(pg_temp.anon($$ select public.web_feedback_sd_link(gen_random_uuid())::text $$), 5),
  '42501/42501/42501/42501/42501/42501', 'A2: anon não escreve, não administra nem lê relacionamento ou indicadores');
select is_empty($$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
  where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'web\_%'
    and has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
$$, 'A3: nenhuma tabela web_* (incl. contadores) acessível directamente pelos papéis da API');
select is((select string_agg(p.proname || ':' || p.provolatile::text, ',' order by p.proname)
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('web_track_campaign', 'web_admin_campaign_stats', 'web_feedback_sd_link')
             and p.prosecdef and pg_get_userbyid(p.proowner) = 'portal_definer'
             and coalesce(p.proconfig @> array['search_path=""'], false)),
  'web_admin_campaign_stats:s,web_feedback_sd_link:s,web_track_campaign:v',
  'A4: 3 RPCs novas SECURITY DEFINER (portal_definer, search_path vazio); só a contagem é VOLATILE');

-- =============================================================================
-- P — leituras públicas: só publicado e campos autorizados
-- =============================================================================
select pg_temp.keep('rv_pub', pg_temp.rpc(:'c_a', $$
  select public.web_submit_review('hcm', 5, 'Avaliação pública sintética de teste.', 'Ana Pública', 'Org WEB A', true)::text $$)::jsonb ->> 'id');
select pg_temp.keep('rv_pend', pg_temp.rpc(:'c_b', $$
  select public.web_submit_review('hcm', 2, 'Avaliação pendente sintética, não publicar.', 'Bruno', null, true)::text $$)::jsonb ->> 'id');
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_moderate_review(%L, 'publicar', null, 1)::text $$, pg_temp.v('rv_pub')));
select is(pg_temp.anon($$ select (public.web_public_reviews('todos') ->> 'count') || '|'
                          || (select string_agg(k, ',' order by k) from jsonb_object_keys(public.web_public_reviews('todos') -> 'items' -> 0) k) $$),
  '1|comment,company,display_name,id,product,published_at,rating,response',
  'P1: anon vê só a avaliação publicada, com os campos públicos autorizados');
select ok(pg_temp.anon($$ select public.web_public_reviews('todos')::text $$) !~ '(web-[ab]@example\.test|a1000000-0000-4000-8000-0000000000a1|pendente sintética)',
  'P2: sem e-mail, identificador de perfil nem avaliações pendentes na leitura pública');
select pg_temp.keep('k_live', pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null) ->> 'id' $$,
  pg_temp.camp('Campanha viva M11', true, '-1 hour', '7 days'))));
select pg_temp.keep('k_off', pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_campaign(null, %L::jsonb, null) ->> 'id' $$,
  pg_temp.camp('Campanha inactiva M11', false, '-1 hour', '7 days'))));
select is(pg_temp.anon($$ select string_agg(x ->> 'title', ',') from jsonb_array_elements(public.web_public_campaigns('home-faixa', null, null)) x $$),
  'Campanha viva M11', 'P3: anon vê só campanhas activas e dentro do período');
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null)::text $$,
  pg_temp.media('Vídeo público M11', 'ficheiro', '/media/academia/publico.mp4', 'publico')));
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_media(null, %L::jsonb, null)::text $$,
  pg_temp.media('Vídeo reservado M11', 'ficheiro', '/media/academia/reservado.mp4', 'clientes')));
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-m11-publicada', 'publicada', 'Resposta sintética publicada de teste.')));
select pg_temp.rpc(:'c_com', format($$ select public.web_admin_save_faq(null, %L::jsonb, null)::text $$,
  pg_temp.faq('hcm-m11-rascunho', 'rascunho', null)));
select is(pg_temp.anon($$ select (select string_agg(x ->> 'title', ',') from jsonb_array_elements(public.web_public_media(null)) x)
                          || '|' || (select string_agg(x ->> 'key', ',') from jsonb_array_elements(public.web_public_faq() -> 'entries') x) $$),
  'Vídeo público M11|hcm-m11-publicada', 'P4: anon vê só media pública e FAQ publicada (sem reservados nem rascunhos)');

-- =============================================================================
-- W — contagem anónima (C9-W)
-- =============================================================================
select is(pg_temp.anon(format($$ select public.web_track_campaign(%L, 'impressao')::text $$, pg_temp.v('k_live')))
          || '/' || pg_temp.anon(format($$ select public.web_track_campaign(%L, 'clique')::text $$, pg_temp.v('k_live')))
          || '/' || pg_temp.anon(format($$ select public.web_track_campaign(%L, 'clique')::text $$, pg_temp.v('k_live')))
          || '/' || pg_temp.anon(format($$ select public.web_track_campaign(%L, 'impressao')::text $$, pg_temp.v('k_off'))),
  'true/true/false/false', 'W1: impressão e clique contados; clique acima das impressões e campanha inactiva ignorados');
select is(left(pg_temp.anon(format($$ select public.web_track_campaign(%L, 'visita')::text $$, pg_temp.v('k_live'))), 5)
          || '/' || left(pg_temp.anon($$ select public.web_track_campaign(null, 'impressao')::text $$), 5),
  '22023/22023', 'W2: tipo ou campanha inválidos recusados');
update private.web_track_buckets set hits = 600
  where campaign_id = pg_temp.v('k_live')::uuid and kind = 'impressao' and minute = date_trunc('minute', now());
select is(pg_temp.anon(format($$ select public.web_track_campaign(%L, 'impressao')::text $$, pg_temp.v('k_live'))),
  'false', 'W3: limite por minuto aplicado (contagem artificial ignorada)');

-- =============================================================================
-- I — indicadores na consola comercial
-- =============================================================================
select is(pg_temp.rpc(:'c_com', format($$ select (select x ->> 'impressions' || '/' || (x ->> 'clicks')
                                                  from jsonb_array_elements(public.web_admin_campaign_stats(30)) x
                                                  where x ->> 'id' = %L) $$, pg_temp.v('k_live'))),
  '1/1', 'I1: indicadores agregados (impressões/cliques) para o perfil comercial');
select is(left(pg_temp.rpc(:'c_op', $$ select public.web_admin_campaign_stats(30)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_com1', $$ select public.web_admin_campaign_stats(30)::text $$), 5)
          || '/' || left(pg_temp.rpc(:'c_com', $$ select public.web_admin_campaign_stats(0)::text $$), 5),
  'PT404/PT404/22023', 'I2: sem papel comercial ou sem aal2 → 404 neutro; período inválido recusado');

-- =============================================================================
-- D — ligação de estado ao Service Desk (sem criação automática)
-- =============================================================================
select pg_temp.keep('fb', pg_temp.fb(:'c_a', 'reclamacao', 'Registo M11 com pedido SD', pg_temp.v('acc_a'))::jsonb ->> 'id');
select is(pg_temp.rpc(:'c_a', format($$ select public.web_feedback_sd_link(%L)::text $$, pg_temp.v('fb'))),
  '{"status": null, "visible": false, "reference": null}', 'D1: sem referência SD, a ligação devolve apenas o estado vazio');
select pg_temp.keep('sd', pg_temp.rpc(:'c_a', format($$ select public.sd_create_ticket(%L, 'hcm_suporte', 'incidente', null,
  'Pedido SD sintético M11', 'Descrição sintética do pedido no Service Desk.', 'medio', 'media',
  '61000000-0000-4000-8000-0000000000f1') ->> 'reference' $$, pg_temp.v('acc_a'))));
select pg_temp.upd(:'c_ag', pg_temp.v('fb'), 'encaminhado', null, true, pg_temp.v('sd'), null, false, null);
select is(pg_temp.rpc(:'c_ag', format($$ select (public.web_feedback_sd_link(%L) ->> 'visible') || '/' || (public.web_feedback_sd_link(%L) ->> 'status') $$,
            pg_temp.v('fb'), pg_temp.v('fb')))
          || ' ' || pg_temp.rpc(:'c_a', format($$ select (public.web_feedback_sd_link(%L) ->> 'status') $$, pg_temp.v('fb'))),
  'true/aberto aberto', 'D2: estado do pedido SD sincronizado (leitura) para o suporte e para o autor');
select is(left(pg_temp.rpc(:'c_b', format($$ select public.web_feedback_sd_link(%L)::text $$, pg_temp.v('fb'))), 5)
          || '/' || left(pg_temp.rpc(:'c_op', format($$ select public.web_feedback_sd_link(%L)::text $$, pg_temp.v('fb'))), 5),
  'PT404/42501', 'D3: outro cliente → 404 neutro; pessoal sem papel de suporte recusado');

select * from finish();
rollback;
