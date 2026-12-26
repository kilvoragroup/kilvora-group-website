-- M12 / WEB-PREMIUM-04.R1 — só na base sintética BS-0. Dados e auditoria em ROLLBACK.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;

\set c_adm  '{"sub":"a1000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"web-adm@example.test"}'
select plan(18);

-- Fixture de arranque e chamada autenticada idênticas às da M10.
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

insert into private.staff_provisioning (email_normalized, expires_at)
  values ('web-adm@example.test', now() + interval '72 hours');
select pg_temp.new_user('a1000000-0000-4000-8000-0000000000ad', 'web-adm@example.test', '{"full_name":"Admin WEB"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', 'a1000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('a1000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('a1000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;

create function pg_temp.m12_save(changes jsonb default '{}'::jsonb,
                                target uuid default null, ver integer default null)
  returns text language sql as $test$
  select pg_temp.rpc(current_setting('m12.claims'), format(
    'select public.web_admin_save_media(%L::uuid, %L::jsonb, %L::integer)::text',
    target, '{"title":"Apresentação M12","category":"formacao","product":"hcm","kind":"video","source_kind":"ficheiro","url":"/media/m12.mp4","thumbnail_key":"hcmDashboard","status":"rascunho"}'::jsonb || changes, ver))
$test$;
set local m12.claims = :'c_adm';

select is((pg_temp.m12_save()::jsonb ->> 'version'), '1',
  'M12.1: rascunho reserva a capa');
select is(pg_temp.m12_save('{"status":"publicado"}'), 'PT409:academy_cover_taken',
  'M12.2: publicar outro vídeo com a mesma capa não substitui o rascunho');
select is((select count(*) from private.web_media where thumbnail_key = 'hcmDashboard'), 1::bigint,
  'M12.3: apenas um vídeo na capa após a recusa');
select is((pg_temp.m12_save('{"thumbnail_key":"posVisaoGeral","product":"pos"}')::jsonb ->> 'version'), '1',
  'M12.4: segundo cartão disponível');
select is(pg_temp.m12_save('{}', (select id from private.web_media where product = 'pos' and thumbnail_key = 'posVisaoGeral'), 1), 'PT409:academy_cover_taken',
  'M12.5: mudar de produto e capa para um cartão ocupado falha');
select is((select version from private.web_media where thumbnail_key = 'posVisaoGeral'), 1,
  'M12.6: a recusa mantém a versão e a capa anteriores');
select is((pg_temp.m12_save('{"status":"publicado","title":"Edição M12"}', (select id from private.web_media where product = 'hcm' and thumbnail_key = 'hcmDashboard' and status = 'rascunho'), 1)::jsonb ->> 'version'), '2',
  'M12.7: editar o próprio vídeo e publicar mantém o vínculo');
select is(pg_temp.m12_save('{}', (select id from private.web_media where product = 'hcm' and thumbnail_key = 'hcmDashboard' and status = 'publicado'), 1), 'PT409:version_conflict',
  'M12.8: versão antiga mantém o erro original');
select is((pg_temp.m12_save('{"status":"arquivado"}', (select id from private.web_media where product = 'hcm' and thumbnail_key = 'hcmDashboard' and status = 'publicado'), 2)::jsonb ->> 'version'), '3',
  'M12.9: arquivar liberta a capa');
select is((pg_temp.m12_save('{"status":"publicado"}')::jsonb ->> 'version'), '1',
  'M12.10: nova publicação depois do arquivo');
select is(pg_temp.m12_save('{}', (select id from private.web_media where status = 'arquivado'), 3), 'PT409:academy_cover_taken',
  'M12.11: reactivar não expulsa outro vídeo');
select is((pg_temp.m12_save('{"product":"pos"}')::jsonb ->> 'version'), '1',
  'M12.12: a mesma capa para outro produto não conflita');
select is((pg_temp.m12_save('{"kind":"documento","url":"/media/m12.pdf"}')::jsonb ->> 'version'), '1',
  'M12.13: documentos não reservam a capa');
select is((select count(*) from generate_series(1, 2) g(i)
           where pg_temp.m12_save(jsonb_build_object('thumbnail_key', 'capaLivre',
                                                    'title', 'Teste ' || i))::jsonb ->> 'version' = '1'), 2::bigint,
  'M12.14: fora dos cartões duplicável');
select is((select count(*) from generate_series(1, 2) g(i)
           where pg_temp.m12_save(jsonb_build_object('thumbnail_key', null::text,
                                                    'title', 'Teste ' || i))::jsonb ->> 'version' = '1'), 2::bigint,
  'M12.15: sem capa duplicável');
select is((pg_temp.m12_save('{"product":null}')::jsonb ->> 'version'), '1',
  'M12.16: produto nulo pode reservar');
select is(pg_temp.m12_save('{"product":null}'), 'PT409:academy_cover_taken',
  'M12.17: dois produtos nulos não contornam a regra');

-- A ordem das duas escritas é explícita: não depende da ordem das condições de um WHERE.
create function pg_temp.m12_pair(capa text, produto text) returns boolean
  language plpgsql as $test$
declare
  d jsonb := jsonb_build_object('thumbnail_key', capa, 'product', produto);
begin
  perform (pg_temp.m12_save(d))::jsonb;
  return pg_temp.m12_save(d) = 'PT409:academy_cover_taken';
end
$test$;
select is((select count(*) from (values
          ('hcmPortalColaborador', 'hcm'),
          ('posPontoDeVenda', 'pos'),
          ('hcmRecrutamento', 'hcm'),
          ('posDashboard', 'pos')) as s(capa, produto)
           where pg_temp.m12_pair(capa, produto)), 4::bigint,
  'M12.18: os outros quatro cartões recusam duplicados');

select * from finish();
rollback;
