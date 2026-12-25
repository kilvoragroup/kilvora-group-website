-- =============================================================================
-- KILVORA GROUP — WEBSITE — M11 / WEB-PREMIUM-02.R1: leitura pública (C9-R), contagem anónima
-- de campanhas (C9-W) e ligação de estado ao Service Desk (documentacao/engenharia/web-premium-02.md)
--
-- Âmbito (DP-WEB-17, DP-WEB-18, DP-WEB-21):
--   * C9-R (DP-WEB-17): EXCEPÇÃO NOMINAL à invariante C9/F2 — `anon` executa só as 4 leituras
--     `web_public_*` (STABLE), que devolvem exclusivamente registos publicados/em exibição/
--     visibilidade «publico» e campos públicos autorizados (sem e-mail, perfil, contactos,
--     reclamações, rascunhos, comissões ou métricas internas).
--   * C9-W (DP-WEB-18): `web_track_campaign` (VOLATILE) — impressões e cliques agregados por dia,
--     só para campanhas em exibição, com limite por minuto e por dia e cliques nunca acima das
--     impressões. Sem IP, cookies nem identificadores; escrita SÓ por esta função (as tabelas
--     administrativas continuam sem qualquer acesso anónimo). Indicadores para a consola comercial
--     em `web_admin_campaign_stats`.
--   * DP-WEB-21: `web_feedback_sd_link` — estado do pedido do Service Desk associado (leitura,
--     segundo as regras de visibilidade do próprio SD). A criação automática NÃO é feita: o
--     contrato do SD (`sd_create_ticket`, política `portal_definer_insert`) só admite o próprio
--     requerente; a criação em nome do cliente exige uma RPC própria do domínio SD (contrato
--     preparado na documentação, não simulado).
--
-- Excepções anónimas permitidas (exactamente 5): web_public_reviews(text),
-- web_public_campaigns(text,text,text), web_public_media(text), web_public_faq(),
-- web_track_campaign(uuid,text). Verificadas aqui, no pgTAP (m2 C9, m10, m11) e na CI.
--
-- Sem alteração de dados existentes. Reversão local:
-- supabase/rollback/20261227120000_web_premium_02_r1.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guardas
-- -----------------------------------------------------------------------------
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M11: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.web_campaigns') is null
     or to_regprocedure('public.web_public_reviews(text)') is null then
    raise exception 'M11: a M10 não está aplicada';
  end if;
  if to_regclass('private.web_campaign_stats') is not null then
    raise exception 'M11: objectos da M11 já existem';
  end if;
end
$guard$;

-- -----------------------------------------------------------------------------
-- 1. Tabelas de contagem (sem dados pessoais)
-- -----------------------------------------------------------------------------
create table private.web_campaign_stats (
  campaign_id  uuid not null references private.web_campaigns (id) on delete restrict,
  day          date not null,
  impressions  bigint not null default 0,
  clicks       bigint not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (campaign_id, day),
  constraint web_campaign_stats_non_negative check (impressions >= 0 and clicks >= 0),
  constraint web_campaign_stats_clicks_le_impressions check (clicks <= impressions)
);

-- Janelas de um minuto para limitação de frequência: anel fixo de 120 posições por campanha e
-- tipo, reutilizadas por UPDATE (crescimento limitado, sem necessidade de DELETE).
create table private.web_track_buckets (
  campaign_id  uuid not null references private.web_campaigns (id) on delete restrict,
  kind         text not null,
  slot         smallint not null,
  minute       timestamptz not null,
  hits         integer not null default 0,
  primary key (campaign_id, kind, slot),
  constraint web_track_buckets_kind_valid check (kind in ('impressao', 'clique')),
  constraint web_track_buckets_slot_range check (slot between 0 and 119)
);

alter table private.web_campaign_stats enable row level security;
alter table private.web_track_buckets enable row level security;
revoke all on private.web_campaign_stats from public, anon, authenticated, service_role;
revoke all on private.web_track_buckets from public, anon, authenticated, service_role;

grant select, insert (campaign_id, day, impressions, clicks, updated_at),
      update (impressions, clicks, updated_at)
  on private.web_campaign_stats to portal_definer;
grant select, insert (campaign_id, kind, slot, minute, hits), update (minute, hits)
  on private.web_track_buckets to portal_definer;

-- A escrita é sempre da função definidora; a leitura só para a função de indicadores.
create policy portal_definer_all on private.web_campaign_stats
  as permissive for all to portal_definer using (true) with check (true);
create policy portal_definer_all on private.web_track_buckets
  as permissive for all to portal_definer using (true) with check (true);

-- -----------------------------------------------------------------------------
-- 2. C9-W — contagem anónima agregada
-- -----------------------------------------------------------------------------
create function public.web_track_campaign(p_id uuid, p_kind text)
  returns boolean
  language plpgsql
  volatile
  security definer
  set search_path = ''
as $fn$
declare
  v_minute timestamptz := pg_catalog.date_trunc('minute', pg_catalog.now());
  v_day    date := (pg_catalog.now() at time zone 'UTC')::date;
  v_hits   integer;
  v_limit  integer;
  v_done   integer;
begin
  if p_id is null or p_kind is null or p_kind not in ('impressao', 'clique') then
    raise exception using errcode = '22023', message = 'invalid_tracking';
  end if;
  -- Só campanhas em exibição (a política de leitura do definidor já o garante para `anon`).
  if not exists (select 1 from private.web_campaigns c
                 where c.id = p_id and c.active
                   and pg_catalog.now() >= c.starts_at and pg_catalog.now() < c.ends_at) then
    return false;
  end if;

  v_limit := case p_kind when 'impressao' then 600 else 120 end;
  insert into private.web_track_buckets as b (campaign_id, kind, slot, minute, hits)
  values (p_id, p_kind, (pg_catalog.floor(pg_catalog.date_part('epoch', v_minute) / 60)::bigint % 120)::smallint,
          v_minute, 1)
  on conflict (campaign_id, kind, slot) do update
    set hits = case when b.minute = excluded.minute then b.hits + 1 else 1 end, minute = excluded.minute
  returning b.hits into v_hits;
  if v_hits > v_limit then
    return false;
  end if;

  if p_kind = 'impressao' then
    insert into private.web_campaign_stats as s (campaign_id, day, impressions)
    values (p_id, v_day, 1)
    on conflict (campaign_id, day) do update
      set impressions = s.impressions + 1, updated_at = pg_catalog.now()
      where s.impressions < 200000;
    get diagnostics v_done = row_count;
  else
    -- Cliques nunca acima das impressões do dia (mitiga contagens artificiais).
    update private.web_campaign_stats s
       set clicks = s.clicks + 1, updated_at = pg_catalog.now()
     where s.campaign_id = p_id and s.day = v_day and s.clicks < s.impressions;
    get diagnostics v_done = row_count;
  end if;

  return v_done > 0;
end
$fn$;

create function public.web_admin_campaign_stats(p_days integer)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_uid  uuid := private.pt_require_commercial();
  v_from date;
begin
  if p_days is null or p_days not between 1 and 366 then
    raise exception using errcode = '22023', message = 'invalid_days';
  end if;
  v_from := (pg_catalog.now() at time zone 'UTC')::date - (p_days - 1);
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', c.id, 'title', c.title,
             'impressions', coalesce(t.impressions, 0), 'clicks', coalesce(t.clicks, 0))
             order by coalesce(t.impressions, 0) desc, c.title)
    from private.web_campaigns c
    left join (select s.campaign_id, sum(s.impressions)::bigint as impressions, sum(s.clicks)::bigint as clicks
               from private.web_campaign_stats s where s.day >= v_from group by s.campaign_id) t
      on t.campaign_id = c.id), '[]'::jsonb);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 3. DP-WEB-21 — estado do pedido do Service Desk associado (leitura)
-- -----------------------------------------------------------------------------
create function public.web_feedback_sd_link(p_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $fn$
declare
  v_agent boolean := private.sd_is_agent();
  v_uid   uuid;
  v_ref   text;
  v_t     record;
begin
  if v_agent then
    v_uid := private.sd_require_agent();
    select f.sd_reference into v_ref from private.web_feedback f where f.id = p_id;
  else
    v_uid := private.require_client();
    select f.sd_reference into v_ref from private.web_feedback f where f.id = p_id and f.author_id = v_uid;
  end if;
  if not found then
    raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
  end if;
  if v_ref is null then
    return pg_catalog.jsonb_build_object('reference', null, 'visible', false, 'status', null);
  end if;
  -- Leitura sujeita às regras do próprio SD (política sd_can_view): sem visibilidade, só a
  -- referência é devolvida — nunca o conteúdo do pedido.
  select t.status, t.updated_at into v_t from private.sd_tickets t where t.reference = v_ref;
  if not found then
    return pg_catalog.jsonb_build_object('reference', v_ref, 'visible', false, 'status', null);
  end if;
  return pg_catalog.jsonb_build_object('reference', v_ref, 'visible', true, 'status', v_t.status,
                                       'updated_at', v_t.updated_at);
end
$fn$;

-- -----------------------------------------------------------------------------
-- 4. EXECUTE e propriedade
-- -----------------------------------------------------------------------------
do $exec$
declare
  f regprocedure;
begin
  for f in select unnest(array[
      'public.web_track_campaign(uuid,text)'::regprocedure,
      'public.web_admin_campaign_stats(integer)'::regprocedure,
      'public.web_feedback_sd_link(uuid)'::regprocedure])
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$exec$;

-- C9-R + C9-W: excepção nominal para `anon` (exactamente 5 funções). As leituras da M10 já
-- pertencem a portal_definer: a concessão é feita pelo dono (o `postgres` do Supabase não é
-- superutilizador e uma concessão sua sobre objecto alheio seria ignorada sem erro).
grant execute on function public.web_track_campaign(uuid, text) to anon;
set role portal_definer;
grant execute on function public.web_public_reviews(text) to anon;
grant execute on function public.web_public_campaigns(text, text, text) to anon;
grant execute on function public.web_public_media(text) to anon;
grant execute on function public.web_public_faq() to anon;
reset role;

grant create on schema public to portal_definer;
alter function public.web_track_campaign(uuid, text) owner to portal_definer;
alter function public.web_admin_campaign_stats(integer) owner to portal_definer;
alter function public.web_feedback_sd_link(uuid) owner to portal_definer;
revoke create on schema public from portal_definer;

-- -----------------------------------------------------------------------------
-- 5. Auto-verificação
-- -----------------------------------------------------------------------------
do $verify$
begin
  if (select pg_catalog.array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and (has_function_privilege('anon', p.oid, 'EXECUTE')
             or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)))
     is distinct from array['web_public_campaigns(text,text,text)', 'web_public_faq()',
                            'web_public_media(text)', 'web_public_reviews(text)',
                            'web_track_campaign(uuid,text)']
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                where n.nspname in ('public', 'private')
                  and (p.proacl is null or has_function_privilege('service_role', p.oid, 'EXECUTE')))
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public'
                  and p.proname in ('web_track_campaign', 'web_admin_campaign_stats', 'web_feedback_sd_link')
                  and (not p.prosecdef or pg_catalog.pg_get_userbyid(p.proowner) <> 'portal_definer'
                       or not coalesce(p.proconfig @> array['search_path=""'], false)
                       or not has_function_privilege('authenticated', p.oid, 'EXECUTE')))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) r
                where n.nspname = 'private' and c.relname in ('web_campaign_stats', 'web_track_buckets')
                  and (not c.relrowsecurity or has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')))
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12
     or has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M11: auto-verificação falhou';
  end if;
end
$verify$;
