import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { MediaLibrary } from "@/components/media-library";
import { mediaLabels, mediaThumbnails } from "@/components/web-labels";
import { isPortalEnabled } from "@/config/portal";
import { webPremium } from "@/content/web-premium";
import { requireClient } from "@/lib/portal/dal";
import { listClientMedia } from "@/services/web/premium";

import { Loading } from "../_components/auth-shell";
import { PortalShell } from "../_components/portal-shell";
import { portalPaths } from "../_lib/paths";
import { t } from "../_lib/text";

export const metadata: Metadata = { title: "Academy" };

/** Academy no MY KILVORA: conteúdos públicos e reservados a clientes com organização. */
export default function ClientAcademyPage() {
  const a = webPremium.academy;
  return (
    <PortalShell title={a.clientTitle} intro={t(a.clientIntro)}>
      <Suspense fallback={<Loading />}>
        <Academy />
      </Suspense>
    </PortalShell>
  );
}

async function Academy() {
  if (!isPortalEnabled()) notFound();
  await requireClient(portalPaths.academy);
  const items = await listClientMedia(null);
  if (!items.ok) {
    if (items.error.kind === "not_found")
      return <p className="text-muted-foreground">{t(webPremium.academy.empty)}</p>;
    return <FormMessage tone="error" message={t(items.error.message)} />;
  }
  return <MediaLibrary items={items.value} labels={mediaLabels()} thumbnails={mediaThumbnails} />;
}
