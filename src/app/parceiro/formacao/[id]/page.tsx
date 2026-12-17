import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partnerB05, pbTrainingStatusLabels } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { getCourse } from "@/services/portal/partner-b05";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { startTrainingAction, submitTrainingAction } from "../../actions";
import { Notice, PartnerShell, card } from "../../_components/partner-parts";
import { requirePartnerSession } from "../../_lib/partner-gate";

export const metadata: Metadata = { title: t(partnerB05.library.title) };

/** Rota dinâmica sem parâmetros conhecidos no build (como as oportunidades e propostas). */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * PP06: curso com avaliação básica. As perguntas chegam sem a resposta correcta; a base calcula a
 * pontuação e regista a conclusão quando atinge a nota mínima. Sem certificação oficial.
 */
export default function CoursePage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <PartnerShell title={t(partnerB05.library.title)}>
          <Loading />
        </PartnerShell>
      }
    >
      <Course params={params} />
    </Suspense>
  );
}

async function Course({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const { id } = await params;
  const result = await getCourse(id);
  const c = partnerB05.course;
  const l = partnerB05.library;
  if (!result.ok) {
    return (
      <PartnerShell title={t(l.title)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </PartnerShell>
    );
  }
  const course = result.value;
  if (!course) notFound();
  const sending = t(portalAuth.common.sending);
  const progress = course.progress;

  return (
    <PartnerShell title={course.title} intro={course.summary}>
      <div className="grid max-w-3xl gap-6">
        <p className="text-sm">
          <a
            href={course.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            {t(l.openLink)}
          </a>
        </p>
        <p className="text-sm" data-testid="pb-curso-progresso">
          {t(l.progress)}: {progress ? t(pbTrainingStatusLabels[progress.status]) : "—"} ·{" "}
          {t(l.passPct)}: {course.passPct} %
          {progress ? ` · ${t(c.attempts)}: ${progress.attempts}` : ""}
          {progress?.lastScore != null ? ` · ${t(c.lastScore)}: ${progress.lastScore} %` : ""}
          {progress?.bestScore != null ? ` · ${t(l.bestScore)}: ${progress.bestScore} %` : ""}
        </p>
        {!progress && (
          <ActionForm
            id="pb-curso-iniciar"
            action={startTrainingAction}
            hidden={{ id: course.id }}
            submit={t(c.start)}
            sending={sending}
            variant="outline"
          />
        )}
        <section aria-labelledby="pb-avaliacao" className={card}>
          <h2 id="pb-avaliacao" className="text-lg font-semibold">
            {t(c.quiz)}
          </h2>
          <ActionForm
            id="pb-curso-avaliacao"
            action={submitTrainingAction}
            hidden={{ id: course.id, questions: String(course.questions.length) }}
            submit={t(c.submit)}
            sending={sending}
            fields={course.questions.map((q) => ({
              kind: "select" as const,
              name: `q${q.position}`,
              label: `${t(c.question)} ${q.position}. ${q.prompt}`,
              options: [
                { value: "", label: "—" },
                ...q.options.map((option, index) => ({ value: String(index), label: option })),
              ],
            }))}
          />
        </section>
        <Notice tone="info">{t(l.noCertification)}</Notice>
      </div>
    </PartnerShell>
  );
}
