-- M12 / WEB-PREMIUM-04.R1 — reserva atómica da capa. Sem alteração de dados ou permissões.
-- Cada sentido é uma única instrução transaccional. Não aplicar no alojado sem autorização.
do $m12$
begin
  if current_user <> 'postgres' or to_regclass('private.web_campaign_stats') is null
     or to_regprocedure('public.web_admin_save_media(uuid,jsonb,integer)') is null then
    raise exception 'M12: requer postgres e M10/M11';
  end if;
  perform pg_catalog.set_config('lock_timeout', '5s', true);

  -- Mesmo domínio de academyCoverConflict. NULL de produto também é uma chave.
  -- Sem CONCURRENTLY: criação atómica. Se houver duplicados, recusar sem escolher um vencedor.
  begin
    create unique index web_media_academy_cover_uidx
      on private.web_media (product, thumbnail_key) nulls not distinct
      where kind = 'video' and status <> 'arquivado'
        and thumbnail_key in (
          'hcmDashboard', 'posVisaoGeral', 'hcmPortalColaborador',
          'posPontoDeVenda', 'hcmRecrutamento', 'posDashboard'
        );
  exception when unique_violation then
    raise exception using errcode = '23505',
      message = 'M12: existem capas activas duplicadas. Rever os registos antes de repetir.';
  end;

  -- Mesma RPC da M10: só o conflito deste índice passa a PT409. CREATE OR REPLACE
  -- conserva proprietário, assinatura e ACL. Mantém papel, AAL, versão e auditoria.
  -- M1: postgres pode assumir o proprietário, mas não herda os seus privilégios.
  -- Mesmo CREATE transitório de M10/M11, inteiramente dentro desta transacção.
  if pg_catalog.has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M12: privilégio CREATE inesperado antes de actualizar a RPC';
  end if;
  grant create on schema public to portal_definer;
  set local role portal_definer;

create or replace function public.web_admin_save_media(p_id uuid, p_data jsonb, p_expected_version integer)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $fn$
declare
  v_uid uuid := private.pt_require_commercial();
  d     jsonb := p_data;
  m     private.web_media;
  v_id  uuid;
  v_constraint text;
begin
  if d is null or pg_catalog.jsonb_typeof(d) <> 'object' or pg_catalog.octet_length(d::text) > 4096 then
    raise exception using errcode = '22023', message = 'invalid_media';
  end if;
  begin
    if p_id is null then
      insert into private.web_media (title, description, category, product, kind, source_kind, url, thumbnail_key,
                                     duration_seconds, captions_url, visibility, status, sort, created_by, updated_by)
      values (private.web_text(d ->> 'title', 3, 140, true, 'invalid_media'),
              private.web_text(d ->> 'description', 3, 600, false, 'invalid_media'),
              d ->> 'category', nullif(d ->> 'product', ''), d ->> 'kind', d ->> 'source_kind',
              pg_catalog.btrim(d ->> 'url'), nullif(d ->> 'thumbnail_key', ''),
              (nullif(d ->> 'duration_seconds', ''))::integer, nullif(d ->> 'captions_url', ''),
              coalesce(d ->> 'visibility', 'publico'), coalesce(d ->> 'status', 'rascunho'),
              coalesce((d ->> 'sort')::smallint, 100), v_uid, v_uid)
      returning id into v_id;
      perform private.write_audit('web_media_created', 'web_media', v_id::text, null,
                                  pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
      return pg_catalog.jsonb_build_object('id', v_id, 'version', 1);
    end if;

    select * into m from private.web_media x where x.id = p_id for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'not_found_or_forbidden';
    end if;
    if p_expected_version is not null and p_expected_version <> m.version then
      raise exception using errcode = 'PT409', message = 'version_conflict';
    end if;
    update private.web_media
       set title = private.web_text(d ->> 'title', 3, 140, true, 'invalid_media'),
           description = private.web_text(d ->> 'description', 3, 600, false, 'invalid_media'),
           category = d ->> 'category', product = nullif(d ->> 'product', ''), kind = d ->> 'kind',
           source_kind = d ->> 'source_kind', url = pg_catalog.btrim(d ->> 'url'),
           thumbnail_key = nullif(d ->> 'thumbnail_key', ''),
           duration_seconds = (nullif(d ->> 'duration_seconds', ''))::integer,
           captions_url = nullif(d ->> 'captions_url', ''), visibility = coalesce(d ->> 'visibility', 'publico'),
           status = coalesce(d ->> 'status', 'rascunho'), sort = coalesce((d ->> 'sort')::smallint, 100),
           updated_by = v_uid, version = version + 1, updated_at = pg_catalog.now()
     where id = m.id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'web_media_academy_cover_uidx' then
      raise exception using errcode = 'PT409', message = 'academy_cover_taken';
    end if;
    raise;
  when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_media';
  end;
  perform private.write_audit('web_media_updated', 'web_media', m.id::text,
                              pg_catalog.jsonb_build_object('status', m.status),
                              pg_catalog.jsonb_build_object('status', coalesce(d ->> 'status', 'rascunho')));
  return pg_catalog.jsonb_build_object('id', m.id, 'version', m.version + 1);
end
$fn$;

  reset role;
  revoke create on schema public from portal_definer;
  if pg_catalog.has_schema_privilege('portal_definer', 'public', 'CREATE') then
    raise exception 'M12: privilégio CREATE residual';
  end if;
end
$m12$;
