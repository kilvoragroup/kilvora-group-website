import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { academyLabels, managedAcademyEntries } from "@/components/academy-entries";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { academySlots } from "@/content/academy";
import { portalAuth } from "@/content/portal-auth";
import { mediaCategoryLabels, productLabels, webPremium } from "@/content/web-premium";
import { formatDuration } from "@/domain/web/premium";
import { localAcademyStore } from "@/lib/media-store/academy-local";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { adminMedia } from "@/services/web/premium";
import type { AdminMedia } from "@/services/web/types";

import { ActionForm, type FieldSpec } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { saveMediaAction } from "../../web-actions";
import { AcademyManager } from "./academy-manager";
import { managerLabels } from "./manager-labels";
import {
  ContentNav,
  card,
  mediaKeyOptions,
  opt,
  productOptions,
  recordOptions,
} from "../_components/parts";

export const metadata: Metadata = { title: webPremium.admin.sections.media };

/**
 * Biblioteca KILVORA Media & Academy: vídeos e documentos próprios (`/media/…`) ou ligações https,
 * com categoria, produto, duração, legendas e visibilidade (público ou clientes MY KILVORA).
 * Sem novos fornecedores de alojamento de vídeo.
 */
export default function MediaAdminPage() {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={a.sections.media} intro={t(a.hubIntro)}>
      <Suspense fallback={<Loading />}>
        <MediaAdmin />
      </Suspense>
    </ConsoleShell>
  );
}

function fields(m: AdminMedia | null): FieldSpec[] {
  const f = webPremium.admin.fields;
  const o = webPremium.admin.options;
  return [
    {
      kind: "text",
      name: "title",
      label: t(f.title),
      maxLength: 140,
      required: true,
      defaultValue: m?.title,
    },
    {
      kind: "textarea",
      name: "description",
      label: t(f.description),
      maxLength: 600,
      rows: 2,
      defaultValue: m?.description ?? undefined,
    },
    {
      kind: "select",
      name: "category",
      label: f.category,
      options: recordOptions(mediaCategoryLabels),
      defaultValue: m?.category,
    },
    {
      kind: "select",
      name: "product",
      label: f.product,
      options: productOptions(true),
      defaultValue: m?.product ?? "",
    },
    {
      kind: "select",
      name: "kind",
      label: f.kind,
      options: [opt("video", o.video), opt("documento", o.documento)],
      defaultValue: m?.kind ?? "video",
    },
    {
      kind: "select",
      name: "source_kind",
      label: f.sourceKind,
      options: [opt("ficheiro", o.ficheiro), opt("ligacao", o.ligacao)],
      defaultValue: m?.sourceKind ?? "ficheiro",
    },
    {
      kind: "text",
      name: "url",
      label: t(f.url),
      maxLength: 500,
      required: true,
      defaultValue: m?.url,
    },
    {
      kind: "select",
      name: "thumbnail_key",
      label: t(f.thumbnail),
      options: mediaKeyOptions(),
      defaultValue: m?.thumbnailKey ?? "",
    },
    {
      kind: "number",
      name: "duration_seconds",
      label: t(f.duration),
      min: 1,
      max: 36000,
      defaultValue: m?.durationSeconds ? String(m.durationSeconds) : undefined,
    },
    {
      kind: "text",
      name: "captions_url",
      label: f.captions,
      maxLength: 300,
      defaultValue: m?.captionsUrl ?? undefined,
    },
    {
      kind: "select",
      name: "visibility",
      label: f.visibility,
      options: [opt("publico", o.publico), opt("clientes", o.clientes)],
      defaultValue: m?.visibility ?? "publico",
    },
    {
      kind: "select",
      name: "status",
      label: t(f.status),
      options: [
        opt("rascunho", o.rascunho),
        opt("publicado", o.publicado),
        opt("arquivado", o.arquivado),
      ],
      defaultValue: m?.status ?? "rascunho",
    },
    {
      kind: "number",
      name: "sort",
      label: f.sort,
      min: 0,
      max: 1000,
      defaultValue: String(m?.sort ?? 100),
    },
  ];
}

async function MediaAdmin() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const result = await adminMedia();
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const a = webPremium.admin;
  const sending = t(portalAuth.common.sending);
  return (
    <div className="grid max-w-5xl gap-6">
      <ContentNav current="media" />
      <AcademyManager
        cards={managedAcademyEntries(result.value).map(({ entry, record }) => ({
          entry,
          record,
          sort: academySlots.find((slot) => slot.id === entry.slotId)?.sort ?? 100,
        }))}
        libraryLabels={academyLabels()}
        labels={managerLabels()}
        uploadEnabled={localAcademyStore() !== null}
      />
      <details className={card}>
        <summary className="cursor-pointer font-semibold">{a.newItem}</summary>
        <ActionForm
          id="media-novo"
          action={saveMediaAction}
          submit={a.create}
          sending={sending}
          fields={fields(null)}
        />
      </details>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(a.empty)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="admin-media">
          {result.value.map((m) => (
            <li key={m.id} className={card}>
              <p className="font-semibold">{m.title}</p>
              <p className="text-muted-foreground text-xs">
                {t(mediaCategoryLabels[m.category])} ·{" "}
                {m.product ? productLabels[m.product] : a.all} · {t(a.options[m.kind])} ·{" "}
                {t(a.options[m.visibility])} · {t(a.options[m.status])}
                {formatDuration(m.durationSeconds) && ` · ${formatDuration(m.durationSeconds)}`}
              </p>
              <p className="font-mono text-xs break-all">{m.url}</p>
              <details>
                <summary className="text-primary cursor-pointer text-sm">
                  {a.edit} · {t(a.version)} {m.version}
                </summary>
                <ActionForm
                  id={`media-${m.id}`}
                  action={saveMediaAction}
                  submit={a.save}
                  sending={sending}
                  hidden={{ id: m.id, version: String(m.version) }}
                  fields={fields(m)}
                />
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
