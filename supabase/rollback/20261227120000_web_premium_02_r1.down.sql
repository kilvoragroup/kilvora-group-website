-- =============================================================================
-- Reversão LOCAL da M11 (WEB-PREMIUM-02.R1). Repõe a invariante C9/F2 integral (nenhuma função
-- executável por anon) e remove a contagem de campanhas e a ligação ao Service Desk. Os
-- contadores agregados são descartados (sem dados pessoais). Não executar no alojado sem
-- backup e autorização expressa.
-- =============================================================================
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'M11 down: executar como postgres';
  end if;
  if to_regclass('private.web_campaign_stats') is null then
    raise exception 'M11 down: a M11 não está aplicada';
  end if;
end
$guard$;

set role portal_definer;
revoke execute on function public.web_public_reviews(text) from anon;
revoke execute on function public.web_public_campaigns(text, text, text) from anon;
revoke execute on function public.web_public_media(text) from anon;
revoke execute on function public.web_public_faq() from anon;
reset role;

drop function public.web_track_campaign(uuid, text);
drop function public.web_admin_campaign_stats(integer);
drop function public.web_feedback_sd_link(uuid);
drop table private.web_track_buckets;
drop table private.web_campaign_stats;

do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private')
               and (has_function_privilege('anon', p.oid, 'EXECUTE')
                    or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)))
     or to_regclass('private.web_campaign_stats') is not null
     or (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'web\_%') <> 24 then
    raise exception 'M11 down: verificação falhou';
  end if;
end
$verify$;
