#!/usr/bin/env bash
# Só depois dos controlos BS-0/ACL, no Postgres efémero da CI (sem URL ou ligação externa).
# Duas sessões da RPC, não um E2E de navegador/TOTP. O runner é destruído no passo seguinte.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${DB_CONTAINER:-}" == "supabase_db_Kilvora_Group_Website" ]] || exit 1
db() {
  docker exec -i "$DB_CONTAINER" psql -XqAt -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}

# Reversão e reaplicação na mesma transacção: nunca registar uma migração no histórico à mão.
{
  echo 'begin;'
  cat supabase/rollback/20261228120000_web_academy_cover.down.sql
  cat <<'SQL'
do $down$
begin
  if to_regclass('private.web_media_academy_cover_uidx') is not null
     or position('academy_cover_taken' in pg_get_functiondef('public.web_admin_save_media(uuid,jsonb,integer)'::regprocedure)) > 0 then
    raise exception 'M12: reversão incompleta';
  end if;
end
$down$;
SQL
  cat supabase/migrations/20261228120000_web_academy_cover.sql
  echo 'rollback;'
} | db

db <<'SQL'
-- Mesma preparação sintética da M10, exclusiva da última etapa do runner descartável.
begin;
do $guard$
begin
  if (select count(*) from private.staff_provisioning) <> 1 or not exists (
      select 1 from private.staff_provisioning where email_normalized = 'ci-bs0@example.test' and expires_at > now()
  ) then
    raise exception 'M12 CI: esperava o convite sintético da prova BS-0';
  end if;
  if exists (select from private.web_media) or exists (select from private.system_bootstrap) then
    raise exception 'M12 CI: base não vazia';
  end if;
end
$guard$;
\set c_adm  '{"sub":"a1000000-0000-4000-8000-0000000000ad","role":"authenticated","aal":"aal2","email":"ci-bs0@example.test"}'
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

-- Consumir o único convite sintético deixado pela prova BS-0, sem o duplicar.
select pg_temp.new_user('a1000000-0000-4000-8000-0000000000ad', 'ci-bs0@example.test', '{"full_name":"Admin WEB"}', true);
insert into private.audit_log (action, entity_type, entity_id, after)
  values ('bootstrap_admin_granted', 'user_role', 'a1000000-0000-4000-8000-0000000000ad', '{"method":"teste"}');
insert into public.user_roles (user_id, role) values ('a1000000-0000-4000-8000-0000000000ad', 'admin');
insert into private.system_bootstrap (admin_user_id) values ('a1000000-0000-4000-8000-0000000000ad');
set constraints all immediate;
set constraints all deferred;
select pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000c1', 'web-com@example.test', 'Comercial WEB');
select pg_temp.mk_staff('a1000000-0000-4000-8000-0000000000c2', 'web-op@example.test', 'Operador WEB');
select pg_temp.rpc(:'c_adm', $$ select public.admin_grant_role_assignment('a1000000-0000-4000-8000-0000000000c1', 'commercial_admin', null, 'Teste WEB')::text $$);
select pg_temp.rpc(:'c_adm', $$ select public.admin_grant_role_assignment('a1000000-0000-4000-8000-0000000000c2', 'commercial_admin', null, 'Teste WEB')::text $$);
commit;
SQL

# O primeiro gestor mantém a transacção aberta. Só faz COMMIT depois de comprovar que
# a outra sessão está a aguardar ESTA transacção (não pressupõe uma velocidade do runner).
db <<'SQL' &
begin;
set local application_name = 'm12_first';
set local statement_timeout = '25s';
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-0000000000c1","role":"authenticated","aal":"aal2","email":"web-com@example.test"}';
set local role authenticated;
select public.web_admin_save_media(null, '{"title":"M12 vencedor","category":"formacao","product":"hcm","kind":"video","source_kind":"ficheiro","url":"/media/m12.mp4","thumbnail_key":"hcmDashboard","status":"rascunho"}', null) ->> 'version';
reset role;
select pg_advisory_xact_lock(1204, 1);
do $wait$
begin
  for i in 1..300 loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity where application_name = 'm12_second'
               and pg_backend_pid() = any(pg_blocking_pids(pid))) then
      return;
    end if;
    perform pg_sleep(0.05);
  end loop;
  raise exception 'M12: a segunda sessão não concorreu com a primeira';
end
$wait$;
commit;
SQL
first=$!

# A barreira pertence à transacção que já inseriu, não a uma espera fixa.
db <<'SQL'
begin;
set local application_name = 'm12_second';
set local statement_timeout = '25s';
do $ready$
begin
  for i in 1..300 loop
    if exists (select 1 from pg_locks where locktype = 'advisory' and granted
               and classid = 1204 and objid = 1 and objsubid = 2) then
      return;
    end if;
    perform pg_sleep(0.05);
  end loop;
  raise exception 'M12: primeira sessão indisponível';
end
$ready$;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-0000000000c2","role":"authenticated","aal":"aal2","email":"web-op@example.test"}';
set local role authenticated;
do $race$
begin
  perform public.web_admin_save_media(null, '{"title":"M12 recusado","category":"formacao","product":"hcm","kind":"video","source_kind":"ficheiro","url":"/media/m12.mp4","thumbnail_key":"hcmDashboard","status":"publicado"}', null);
  raise exception 'M12: segundo vídeo aceite';
exception when sqlstate 'PT409' then
  if sqlerrm <> 'academy_cover_taken' then raise; end if;
end
$race$;
rollback;
SQL
wait "$first"
test "$(db -c "select count(*) from private.web_media")" = 1
test "$(db -c "select title from private.web_media where created_by = 'a1000000-0000-4000-8000-0000000000c1' and version = 1")" = "M12 vencedor"
echo 'M12 PASS: duas sessões comerciais, uma gravação, um PT409:academy_cover_taken.'
