import { Suspense } from "react";

import { LinkButton } from "@/components/button";
import { CampaignSlot } from "@/components/campaign-slot";
import { Hero } from "@/components/hero";
import { MediaLibrary } from "@/components/media-library";
import { Section } from "@/components/section";
import { mediaLabels, mediaThumbnails } from "@/components/web-labels";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { resolve, type Text } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { pageMetadata } from "@/lib/metadata";
import { getPublicMedia } from "@/services/web/public-content";

const t = (value: Text) => resolve(value, site.locale) as string;

export const metadata = pageMetadata({
  title: "KILVORA Media & Academy",
  description: t(webPremium.academy.intro),
  path: "/academia",
});

/** KILVORA Media & Academy — biblioteca pública (conteúdos reservados no MY KILVORA). */
export default function AcademyPage() {
  const a = webPremium.academy;
  return (
    <>
      <Hero eyebrow={a.eyebrow} title={t(a.title)} description={t(a.intro)} />
      <Suspense>
        <CampaignSlot position="academia-faixa" />
      </Suspense>
      <Section id="biblioteca">
        <Suspense fallback={<p className="text-muted-foreground">…</p>}>
          <Library />
        </Suspense>
      </Section>
      <Section id="reservado" tone="muted" title={a.clientTitle} intro={t(a.restricted)}>
        {isPortalEnabled() && (
          <LinkButton href="/cliente/academia" variant="primary">
            {t(a.restrictedCta)}
          </LinkButton>
        )}
      </Section>
    </>
  );
}

async function Library() {
  const items = await getPublicMedia(null);
  return <MediaLibrary items={items} labels={mediaLabels()} thumbnails={mediaThumbnails} />;
}
