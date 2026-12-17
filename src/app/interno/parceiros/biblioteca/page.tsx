import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import {
  partnerB05,
  pbAudienceLabels,
  pbMaterialKindLabels,
  pbMaterialStatusLabels,
  pbProductLabels,
} from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { PB_AUDIENCES, PB_MATERIAL_KINDS, PB_PRODUCTS } from "@/domain/portal/partner-b05";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listMaterials } from "@/services/portal/partner-b05";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { card, label } from "../../../parceiro/_components/partner-parts";
import { ConsoleShell } from "../../_components/console-shell";
import {
  addQuizQuestionAction,
  approveMaterialAction,
  createMaterialAction,
  retireMaterialAction,
} from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";
import { MaterialForm } from "./material-form";

export const metadata: Metadata = { title: t(partnerB05.admin.library.title) };

/**
 * PP06 (consola comercial): materiais e cursos com ligações https EXTERNAS (sem Storage).
 * Quem prepara não publica; cursos precisam de perguntas; publicado = imutável (retirar e criar
 * nova versão).
 */
export default function AdminLibraryPage() {
  const l = partnerB05.admin.library;
  return (
    <ConsoleShell title={t(l.title)} intro={t(l.intro)}>
      <Suspense fallback={<Loading />}>
        <AdminLibrary />
      </Suspense>
    </ConsoleShell>
  );
}

async function AdminLibrary() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const result = await listMaterials();
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const l = partnerB05.admin.library;
  const common = partner.common;
  const sending = t(portalAuth.common.sending);

  return (
    <div className="grid max-w-6xl gap-8">
      <PartnerAdminNav />
      <section aria-labelledby="pb-material-novo" className={card}>
        <h2 id="pb-material-novo" className="text-lg font-semibold">
          {t(l.newTitle)}
        </h2>
        <MaterialForm
          action={createMaterialAction}
          text={{
            kind: t(l.kind),
            title: t(l.titleField),
            summary: t(l.summary),
            url: t(l.url),
            products: t(l.products),
            audience: t(l.audience),
            passPct: t(l.passPct),
            submit: t(l.create),
            sending,
          }}
          kinds={PB_MATERIAL_KINDS.map((k) => ({ value: k, label: t(pbMaterialKindLabels[k]) }))}
          audiences={PB_AUDIENCES.map((a) => ({ value: a, label: t(pbAudienceLabels[a]) }))}
          products={PB_PRODUCTS.map((p) => ({ value: p, label: t(pbProductLabels[p]) }))}
        />
      </section>

      <ul className="grid gap-4" data-testid="pb-materiais">
        {result.value.map((m) => (
          <li key={m.id} className={card}>
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">
                {t(pbMaterialKindLabels[m.kind])} · {m.title}
              </span>
              <span>{t(pbMaterialStatusLabels[m.status])}</span>
            </p>
            <p className="text-sm">{m.summary}</p>
            <p className="text-muted-foreground text-xs break-all">
              {m.url} · {t(pbAudienceLabels[m.audience])}
              {m.products.length > 0
                ? ` · ${m.products.map((p) => label(pbProductLabels, p)).join(", ")}`
                : ""}
              {m.passPct != null ? ` · ${m.passPct} %` : ""} · {t(l.completions)}: {m.completions}
            </p>
            {m.kind === "curso" && (
              <ol className="list-decimal pl-5 text-sm">
                {m.questions.map((q) => (
                  <li key={q.position}>
                    {q.prompt} — {q.options[q.correctIndex] ?? "—"}
                  </li>
                ))}
              </ol>
            )}
            {m.status === "rascunho" && m.kind === "curso" && (
              <ActionForm
                id={`pb-pergunta-${m.id}`}
                action={addQuizQuestionAction}
                hidden={{ id: m.id }}
                submit={t(l.addQuestion)}
                sending={sending}
                variant="outline"
                fields={[
                  {
                    kind: "text",
                    name: "prompt",
                    label: t(l.prompt),
                    maxLength: 500,
                    required: true,
                  },
                  {
                    kind: "textarea",
                    name: "options",
                    label: t(l.options),
                    maxLength: 1300,
                    rows: 4,
                    required: true,
                  },
                  {
                    kind: "number",
                    name: "correct",
                    label: t(l.correct),
                    min: 1,
                    max: 6,
                    required: true,
                  },
                ]}
              />
            )}
            <div className="flex flex-wrap gap-4">
              {m.status === "rascunho" && !m.preparedBySelf && (
                <ActionForm
                  id={`pb-material-aprovar-${m.id}`}
                  action={approveMaterialAction}
                  hidden={{ id: m.id, version: String(m.version) }}
                  submit={t(l.approve)}
                  sending={sending}
                />
              )}
              {m.status !== "retirado" && (
                <ActionForm
                  id={`pb-material-retirar-${m.id}`}
                  action={retireMaterialAction}
                  hidden={{ id: m.id, version: String(m.version) }}
                  submit={t(l.retire)}
                  sending={sending}
                  variant="outline"
                  fields={[
                    {
                      kind: "text",
                      name: "reason",
                      label: t(common.reason),
                      hint: t(partnerB05.common.reasonHint),
                      maxLength: 500,
                      required: true,
                    },
                  ]}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
