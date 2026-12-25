-- =============================================================================
-- KILVORA GROUP — REVERSÃO LOCAL da M10 / WEB-PREMIUM-02 (avaliações, relacionamento,
-- campanhas, Media & Academy e FAQ administráveis)
-- Migração revertida: supabase/migrations/20261226120000_web_premium_02.sql
--
-- Efeitos:
--   * remove as 24 RPCs public.web_*, as 3 funções internas e os 2 auxiliares (portal_guard);
--   * remove as 7 tabelas private.web_* e a sequência do protocolo (DADOS PERDIDOS: avaliações,
--     reclamações/sugestões e histórico, campanhas, biblioteca, FAQ administrável e votos). O
--     catálogo FAQ versionado no código não é afectado;
--   * repõe a lista da M9 em private.audit_log.entity_type (NOT VALID se já houver registos web_*:
--     a auditoria é imutável).
--
-- Execução (SÓ instâncias locais isoladas; no alojado exige a variante …hosted.down.sql, a
-- preparar e ensaiar numa cópia restaurada antes de qualquer aplicação alojada da M10):
--   docker exec -i <contentor_db> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q < este_ficheiro
-- Transacção única, sem CASCADE nem IF EXISTS: qualquer divergência aborta sem efeitos.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M10: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.web_reviews') is null
     or to_regprocedure('public.web_submit_review(text,integer,text,text,text,boolean)') is null then
    raise exception 'Reversão M10: a M10 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'web\_%') <> 24 then
    raise exception 'Reversão M10: superfície web_* inesperada (esperadas 24 RPCs)';
  end if;
end
$guard$;

do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'web\_%'
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

drop function private.web_feedback_event(uuid, text, text, text, text, text, text);
drop function private.web_hash(text);
drop function private.web_text(text, integer, integer, boolean, text);

drop table private.web_faq_votes;
drop table private.web_faq_entries;
drop table private.web_media;
drop table private.web_campaigns;
drop table private.web_feedback_events;
drop table private.web_feedback;
drop table private.web_reviews;
drop sequence private.web_feedback_protocol_seq;

-- Auxiliares de autorização depois das tabelas (as políticas referem-nos).
drop function private.web_can_view_metrics();
drop function private.web_is_customer();

alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $lists$
declare
  v_audit text := 'NOT VALID';
begin
  if not exists (select 1 from private.audit_log where entity_type like 'web\_%') then
    v_audit := '';
  end if;
  execute format($sql$alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article',
                      'partner', 'pt_agreement', 'pt_prospect', 'pt_conflict', 'pt_opportunity',
                      'pt_proposal', 'pt_price',
                      'pb_mfa_recovery', 'pb_rule_set', 'pb_commission', 'pb_material', 'pb_demo_env',
                      'pb_demo', 'pb_support',
                      'wc_demo', 'wc_simulation', 'wc_feedback')) %s$sql$, v_audit);
end
$lists$;

do $verify$
begin
  if to_regclass('private.web_reviews') is not null
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                where n.nspname in ('public', 'private') and p.proname like 'web\_%') then
    raise exception 'Reversão M10: objectos web_* remanescentes';
  end if;
end
$verify$;

commit;
