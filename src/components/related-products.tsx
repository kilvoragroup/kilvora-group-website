import Link from "next/link";

import { Section } from "@/components/section";
import { ArrowRightIcon, LayersIcon, StoreIcon, UsersIcon, GlobeIcon } from "@/components/icons";
import { productLabels, productPages } from "@/content/web-premium";
import type { WebProduct } from "@/domain/web/premium";

const icons = { hcm: UsersIcon, core: LayersIcon, pos: StoreIcon, websites: GlobeIcon } as const;
const blurbs: Record<Exclude<WebProduct, "grupo">, string> = {
  hcm: "Gestão do capital humano",
  core: "Gestão empresarial (ERP SaaS)",
  pos: "Ponto de venda e gestão comercial",
  websites: "Criação e manutenção de websites",
};

/** Produtos e serviços relacionados (ligações internas; sem afirmações comerciais novas). */
export function RelatedProducts({ current, title }: { current: WebProduct; title: string }) {
  const others = (["hcm", "core", "pos", "websites"] as const).filter((p) => p !== current);
  return (
    <Section id="relacionados" tone="muted" title={title}>
      <ul className="grid gap-4 sm:grid-cols-3">
        {others.map((p) => {
          const Icon = icons[p];
          return (
            <li key={p}>
              <Link
                href={productPages[p]}
                className="border-border bg-background hover:border-gold focus-visible:ring-ring group flex h-full items-start gap-4 rounded-xl border p-5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <Icon className="text-gold mt-1 shrink-0 text-2xl" />
                <span className="grid gap-1">
                  <span className="font-semibold">{productLabels[p]}</span>
                  <span className="text-muted-foreground text-sm">{blurbs[p]}</span>
                </span>
                <ArrowRightIcon className="text-muted-foreground mt-1 ml-auto shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
