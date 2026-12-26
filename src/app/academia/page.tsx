import { Suspense } from "react";

import { academyLabels, publicAcademyEntries } from "@/components/academy-entries";
import { AcademyLibrary } from "@/components/academy-library";
import { LinkButton } from "@/components/button";
import { CampaignSlot } from "@/components/campaign-slot";
import { Hero } from "@/components/hero";
import { UiIcon } from "@/components/premium-icons";
import { Section } from "@/components/section";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { academy } from "@/content/academy";
import { resolve, type Text } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { pageMetadata } from "@/lib/metadata";
import { getPublicMedia } from "@/services/web/public-content";

const t = (value: Text) => resolve(value, site.locale) as string;

export const metadata = pageMetadata({
  title: "KILVORA Media & Academy",
  description: t(academy.hero.intro),
  path: "/academia",
});

/**
 * KILVORA Media & Academy (WEB-PREMIUM-04.R1) — herói azul-noite com fotografia, biblioteca
 * «Apresentações e formação» (seis apresentações ilustrativas substituíveis por vídeos
 * publicados) e acesso aos conteúdos reservados no MY KILVORA. A gestão de vídeos existe só na
 * consola protegida (`/interno/conteudos/media`).
 */
export default function AcademyPage() {
  const a = webPremium.academy;
  const h = academy.hero;
  return (
    <>
      <Hero
        wide
        eyebrow={a.eyebrow}
        title={h.title}
        accent={t(h.accent)}
        description={t(h.intro)}
        actions={
          <>
            <LinkButton href="#biblioteca" variant="accent">
              {t(h.explore)}
              <UiIcon name="next" className="size-4" />
            </LinkButton>
            <LinkButton href="/perguntas-frequentes" variant="inverse">
              {h.faq}
              <UiIcon name="next" className="size-4" />
            </LinkButton>
          </>
        }
      />
      <Suspense>
        <CampaignSlot position="academia-faixa" />
      </Suspense>
      <Section id="biblioteca">
        <Suspense fallback={<LibraryFallback />}>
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

/** Os seis cartões são estáticos: mesmo sem base (ou durante o carregamento) a grelha existe. */
function LibraryFallback() {
  return <AcademyLibrary entries={publicAcademyEntries([])} labels={academyLabels()} />;
}

async function Library() {
  const items = await getPublicMedia(null);
  return <AcademyLibrary entries={publicAcademyEntries(items)} labels={academyLabels()} />;
}
