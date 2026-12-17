import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import {
  partnerB05,
  pbAudienceLabels,
  pbMaterialKindLabels,
  pbProductLabels,
  pbTrainingStatusLabels,
} from "@/content/partner-b05";
import { PB_PRODUCTS } from "@/domain/portal/partner-b05";
import { listMyLibrary } from "@/services/portal/partner-b05";

import { Loading } from "../../cliente/_components/auth-shell";
import { type SearchParams, firstParam, t } from "../../cliente/_lib/text";
import { InactiveNotice, Notice, PartnerShell, card, label } from "../_components/partner-parts";
import { coursePath, partnerPaths } from "../_lib/paths";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partnerB05.library.title) };

/**
 * PP06: materiais externos aprovados (ligações https, sem Storage) e cursos com avaliação básica,
 * segmentados por produto e perfil (contrato vigente). Sem certificação oficial.
 */
export default function PartnerLibraryPage({ searchParams }: { searchParams: SearchParams }) {
  const l = partnerB05.library;
  return (
    <PartnerShell title={t(l.title)} intro={t(l.intro)}>
      <Suspense fallback={<Loading />}>
        <Library searchParams={searchParams} />
      </Suspense>
    </PartnerShell>
  );
}

async function Library({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const raw = firstParam((await searchParams).produto) ?? null;
  const product = raw && (PB_PRODUCTS as readonly string[]).includes(raw) ? raw : null;
  const result = await listMyLibrary(product);
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) return <InactiveNotice />;
  const l = partnerB05.library;

  return (
    <div className="grid max-w-5xl gap-6">
      <Notice tone="info">{t(l.external)}</Notice>
      <nav aria-label={t(l.product)}>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
          <li>
            <Link
              href={partnerPaths.library}
              className="text-primary underline-offset-4 hover:underline"
              aria-current={product === null ? "page" : undefined}
            >
              {t(l.allProducts)}
            </Link>
          </li>
          {PB_PRODUCTS.map((code) => (
            <li key={code}>
              <Link
                href={`${partnerPaths.library}?produto=${code}`}
                className="text-primary underline-offset-4 hover:underline"
                aria-current={product === code ? "page" : undefined}
              >
                {t(pbProductLabels[code])}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(partner.common.none)}</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" data-testid="pb-biblioteca">
          {result.value.map((item) => (
            <li key={item.id} className={card}>
              <p className="text-muted-foreground text-xs font-semibold uppercase">
                {t(pbMaterialKindLabels[item.kind])} · {t(pbAudienceLabels[item.audience])}
              </p>
              <h2 className="text-lg font-semibold">{item.title}</h2>
              <p className="text-sm">{item.summary}</p>
              {item.products.length > 0 && (
                <p className="text-muted-foreground text-xs">
                  {item.products.map((p) => label(pbProductLabels, p)).join(" · ")}
                </p>
              )}
              {item.kind === "curso" ? (
                <p className="flex flex-wrap items-center gap-3 text-sm">
                  <Link
                    href={coursePath(item.id)}
                    className="text-primary font-semibold underline-offset-4 hover:underline"
                  >
                    {t(l.openCourse)}
                  </Link>
                  <span className="text-muted-foreground">
                    {t(l.progress)}:{" "}
                    {item.progress ? t(pbTrainingStatusLabels[item.progress.status]) : "—"}
                    {item.progress?.bestScore != null
                      ? ` · ${t(l.bestScore)}: ${item.progress.bestScore} %`
                      : ""}
                    {item.passPct != null ? ` · ${t(l.passPct)}: ${item.passPct} %` : ""}
                  </span>
                </p>
              ) : (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {t(l.openLink)}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">{t(l.noCertification)}</p>
    </div>
  );
}
