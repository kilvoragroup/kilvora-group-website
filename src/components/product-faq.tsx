import Link from "next/link";

import { FaqCenter } from "@/components/faq-center";
import { Section } from "@/components/section";
import { site } from "@/config/site";
import { type FaqArea, resolveFaq } from "@/content/faq";
import { resolve } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { getFaqOverlay } from "@/services/web/public-content";

import { voteFaqAction } from "../app/perguntas-frequentes/actions";
import { faqLabels } from "./web-labels";

/** FAQ contextual de um produto/área (perguntas publicadas), com ligação ao centro completo. */
export async function ProductFaq({
  area,
  name,
  limit = 8,
  tone = "default",
}: {
  area: FaqArea;
  name: string;
  limit?: number;
  tone?: "default" | "muted";
}) {
  const items = resolveFaq(site.locale, await getFaqOverlay()).filter((i) => i.area === area);
  if (items.length === 0) return null;
  const f = webPremium.faq;
  return (
    <Section id="perguntas-frequentes" tone={tone} title={f.productTitle(name)}>
      <FaqCenter items={items.slice(0, limit)} labels={faqLabels()} compact vote={voteFaqAction} />
      <p className="mt-6">
        <Link
          href={`/perguntas-frequentes?area=${area}`}
          className="text-primary font-semibold underline underline-offset-4"
        >
          {resolve(f.allFaq, site.locale) as string} ({items.length})
        </Link>
      </p>
    </Section>
  );
}
