import { Suspense } from "react";

import { LinkButton } from "@/components/button";
import { FaqCenter } from "@/components/faq-center";
import { Hero } from "@/components/hero";
import { Section } from "@/components/section";
import { faqLabels } from "@/components/web-labels";
import { site } from "@/config/site";
import { resolveFaq } from "@/content/faq";
import { resolve, type Text } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { pageMetadata } from "@/lib/metadata";
import { getFaqOverlay } from "@/services/web/public-content";

import { voteFaqAction } from "./actions";

const t = (value: Text) => resolve(value, site.locale) as string;

export const metadata = pageMetadata({
  title: "Perguntas frequentes",
  description: t(webPremium.faq.intro),
  path: "/perguntas-frequentes",
});

/** Centro de Perguntas Frequentes (DP-WEB-16): catálogo versionado + camada administrável. */
export default function FaqPage() {
  const f = webPremium.faq;
  return (
    <>
      <Hero eyebrow={f.eyebrow} title={f.title} description={t(f.intro)} />
      <Section id="perguntas">
        <Suspense fallback={<p className="text-muted-foreground">…</p>}>
          <FaqList />
        </Suspense>
      </Section>
      <Section id="contacto" tone="inverse" title={t(f.contactTitle)} intro={t(f.contactText)}>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/contactos" variant="accent" size="lg">
            {f.contactCta}
          </LinkButton>
          <LinkButton href="/relacionamento" variant="inverse" size="lg">
            {f.relationshipCta}
          </LinkButton>
        </div>
      </Section>
    </>
  );
}

async function FaqList() {
  const items = resolveFaq(site.locale, await getFaqOverlay());
  return <FaqCenter items={items} labels={faqLabels()} vote={voteFaqAction} />;
}
