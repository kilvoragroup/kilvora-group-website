-- =============================================================================
-- KILVORA GROUP — REVERSÃO LOCAL da M7 / KG-G3 (KILVORA PARTNER PORTAL, KG-B04)
-- Migração revertida: supabase/migrations/20261219120000_kg_g3_partner_portal.sql
--
-- Efeitos:
--   * remove as 29 RPCs public.pt_*, a RPC public.admin_set_team_active (R-G3-01), as 8 funções
--     internas, os 6 auxiliares portal_guard, os 3 utilitários e as 2 funções de protecção;
--   * remove as 9 tabelas private.pt_* e private.team_status_changes (DADOS PERDIDOS: parceiros,
--     acordos, carteiras, conflitos, oportunidades, preçário, propostas, histórico e motivos de
--     activação de equipas) e as 2 sequências de referências;
--   * remove as 3 políticas acrescentadas a private.role_assignments;
--   * repõe a lista de entity_type da M6 em private.audit_log (NOT VALID se já houver registos
--     partner/pt_*: a auditoria é imutável e não se apaga).
--   Ficam como registo inerte (dados de tabelas da M5, nunca apagados): atribuições do papel
--   `partner` em private.role_assignments e o estado `active` das equipas alterado pela RPC.
--
-- Execução (SÓ instâncias locais isoladas; o alojado exige variante própria …hosted.down.sql,
-- a preparar e ensaiar no portão de homologação G3.H):
--   docker exec -i <contentor_db> psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q < este_ficheiro
-- Transacção única, sem CASCADE nem IF EXISTS: qualquer divergência aborta sem efeitos.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'Reversão M7: executar como postgres (actual: %)', current_user;
  end if;
  if to_regclass('private.pt_partners') is null
     or to_regprocedure('public.pt_apply(text,text,text,text)') is null
     or to_regprocedure('public.admin_set_team_active(uuid,boolean,text)') is null then
    raise exception 'Reversão M7: a M7 não está aplicada';
  end if;
  if (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'pt\_%') <> 29 then
    raise exception 'Reversão M7: superfície pt_* inesperada (esperadas 29 RPCs)';
  end if;
end
$guard$;

-- 1. RPCs públicas (29 pt_* + admin_set_team_active).
do $rpcs$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active')
  loop
    execute format('drop function %s', f);
  end loop;
end
$rpcs$;

-- 2. Funções internas (algumas dependem dos tipos de linha das tabelas).
drop function private.pt_conflict_target(private.pt_conflicts);
drop function private.pt_prices_current(uuid);
drop function private.pt_recalc_proposal(uuid);
drop function private.pt_cancel_open_work(uuid, uuid, text);
drop function private.pt_agreement_valid(uuid, text);
drop function private.pt_add_event(uuid, text, uuid, text, text, text, text);
drop function private.pt_require_commercial();
drop function private.pt_require_partner();

-- 3. Políticas acrescentadas a tabelas da M5.
drop policy portal_definer_update_pt on private.role_assignments;
drop policy portal_definer_insert_pt on private.role_assignments;
drop policy portal_definer_select_pt on private.role_assignments;

-- 4. Tabelas (políticas, índices, gatilhos e sequências de identidade caem com cada tabela).
drop table private.team_status_changes;
drop table private.pt_events;
drop table private.pt_proposal_lines;
drop table private.pt_proposals;
drop table private.pt_price_list;
drop table private.pt_opportunities;
drop table private.pt_conflicts;
drop table private.pt_prospects;
drop table private.pt_agreements;
drop table private.pt_partners;
drop sequence private.pt_proposal_reference_seq;
drop sequence private.pt_opportunity_reference_seq;
drop function private.pt_protect_line();
drop function private.pt_protect_row();

-- 5. Auxiliares portal_guard e utilitários.
drop function private.pt_prospect_taken(text, text, text);
drop function private.pt_can_view(uuid);
drop function private.pt_is_partner();
drop function private.pt_is_active_partner(uuid);
drop function private.pt_owns_partner(uuid);
drop function private.pt_is_commercial();
drop function private.pt_next_reference(text);
drop function private.pt_tax_key(text);
drop function private.pt_company_key(text);

-- 6. Auditoria: lista de entity_type da M6.
alter table private.audit_log drop constraint audit_log_entity_type_valid;
do $audit$
begin
  if exists (select 1 from private.audit_log where entity_type = 'partner' or entity_type like 'pt\_%') then
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article')) not valid;
  else
    alter table private.audit_log add constraint audit_log_entity_type_valid check (
      entity_type in ('profile', 'account', 'account_member', 'user_role', 'ticket', 'staff_provisioning',
                      'system', 'account_invitation', 'team', 'role_assignment', 'subscription',
                      'capacity_request', 'document',
                      'sd_ticket', 'sd_service', 'sd_sla_policy', 'sd_calendar', 'sd_account_support',
                      'sd_kb_article'));
  end if;
end
$audit$;

do $verify$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('public', 'private')
               and (p.proname like 'pt\_%' or p.proname = 'admin_set_team_active'))
     or exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'private' and (c.relname like 'pt\_%' or c.relname like 'team_status_changes%'))
     or exists (select 1 from pg_catalog.pg_policies
                where schemaname = 'private' and tablename = 'role_assignments' and policyname like '%\_pt')
     or to_regclass('private.sd_tickets') is null
     or to_regprocedure('private.has_role(text)') is null
     or has_schema_privilege('portal_guard', 'private', 'CREATE')
     or has_schema_privilege('portal_definer', 'private', 'CREATE')
     or (select count(*) from pg_catalog.pg_policies
         where schemaname in ('public', 'private')
           and roles && array['public', 'anon', 'authenticated', 'service_role']::name[]) <> 12 then
    raise exception 'Reversão M7: verificação final falhou';
  end if;
end
$verify$;

commit;
