import Link from "next/link";

import { media } from "@/config/media";
import { type Text } from "@/content/types";
import { productLabels, webPremium } from "@/content/web-premium";
import { WEB_PRODUCTS } from "@/domain/web/premium";

import { t } from "../../../cliente/_lib/text";
import { webAdminPaths } from "../../_lib/paths";

/** Peças partilhadas da administração de conteúdos (WEB-PREMIUM-02). */

export const card = "border-border grid gap-4 rounded-xl border p-6";

export function ContentNav({ current }: { current: keyof typeof webAdminPaths }) {
  const s = webPremium.admin.sections;
  const items: { key: keyof typeof webAdminPaths; label: string }[] = [
    { key: "home", label: webPremium.admin.metrics },
    { key: "reviews", label: t(s.reviews) },
    { key: "campaigns", label: s.campaigns },
    { key: "media", label: s.media },
    { key: "faq", label: s.faq },
  ];
  return (
    <nav aria-label={t(webPremium.admin.hubTitle)} className="flex flex-wrap gap-2 text-sm">
      {items.map((i) => (
        <Link
          key={i.key}
          href={webAdminPaths[i.key]}
          aria-current={i.key === current ? "page" : undefined}
          className="border-border hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground rounded-md border px-3 py-1.5"
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export const opt = (value: string, label: Text) => ({ value, label: t(label) });

export function recordOptions<K extends string>(labels: Readonly<Record<K, Text>>) {
  return (Object.keys(labels) as K[]).map((k) => opt(k, labels[k]));
}

export const productOptions = (withNone: boolean) => [
  ...(withNone ? [opt("", webPremium.admin.options.none)] : []),
  ...WEB_PRODUCTS.map((p) => opt(p, productLabels[p])),
];

export const mediaKeyOptions = () => [
  opt("", webPremium.admin.options.none),
  ...Object.keys(media).map((k) => ({ value: k, label: k })),
];

/** ISO UTC → `AAAA-MM-DDTHH:MM` na hora de Luanda (UTC+1), para `datetime-local`. */
export function utcToLuandaLocal(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Date(ms + 3_600_000).toISOString().slice(0, 16);
}

export function luandaDate(iso: string): string {
  return utcToLuandaLocal(iso).replace("T", " ");
}
