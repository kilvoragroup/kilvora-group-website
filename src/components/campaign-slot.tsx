import Link from "next/link";

import { CampaignTracker } from "@/components/campaign-tracker";
import { MediaPicture } from "@/components/media-figure";
import { Container } from "@/components/container";
import { media } from "@/config/media";
import { site } from "@/config/site";
import { webPremium } from "@/content/web-premium";
import { resolve } from "@/content/types";
import { type CampaignPosition, isMediaKey, type WebProduct } from "@/domain/web/premium";
import { getPublicCampaigns } from "@/services/web/public-content";
import type { PublicCampaign } from "@/services/web/types";

/**
 * Espaço de campanha institucional/comercial. Sem campanha activa e dentro do período, nada é
 * apresentado (sem espaço reservado vazio). Sem rastreadores externos nem vídeo automático; só a
 * contagem anónima agregada C9-W (`CampaignTracker`). A pré-visualização da consola não conta.
 */
export async function CampaignSlot({
  position,
  product = null,
}: {
  position: CampaignPosition;
  product?: WebProduct | null;
}) {
  const campaigns = await getPublicCampaigns(position, product);
  if (campaigns.length === 0) return null;
  return (
    <aside aria-label={resolve(webPremium.campaign.label, site.locale) as string} className="py-6">
      <Container className="grid gap-4">
        {campaigns.map((c) => (
          <CampaignTracker key={c.id} id={c.id}>
            <CampaignCard campaign={c} />
          </CampaignTracker>
        ))}
      </Container>
    </aside>
  );
}

/** Cartão de campanha (também usado na pré-visualização administrativa). */
export function CampaignCard({ campaign: c }: { campaign: PublicCampaign }) {
  const asset = c.mediaKey && isMediaKey(c.mediaKey) ? media[c.mediaKey] : null;
  const external = c.linkUrl?.startsWith("https://");
  return (
    <div
      data-testid="campaign"
      className="border-gold/40 bg-inverse text-inverse-foreground grid items-center gap-6 overflow-hidden rounded-xl border p-6 md:grid-cols-[1fr_auto]"
    >
      <div>
        <p className="text-gold text-xs font-semibold tracking-wide uppercase">
          {c.sponsorKind === "parceiro" && c.sponsorLabel
            ? webPremium.campaign.partner(c.sponsorLabel)
            : "KILVORA GROUP"}
        </p>
        <p className="text-title mt-2 font-semibold">{c.title}</p>
        {c.body && <p className="text-inverse-muted mt-2 max-w-prose">{c.body}</p>}
        {c.ctaLabel && c.linkUrl && (
          <Link
            href={c.linkUrl}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="bg-gold text-gold-foreground focus-visible:ring-ring mt-4 inline-flex h-10 items-center rounded-md px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            {c.ctaLabel}
          </Link>
        )}
      </div>
      {asset && (
        <div className="hidden w-64 overflow-hidden rounded-lg md:block">
          <MediaPicture asset={asset} sizes="256px" className="block h-auto w-full" />
        </div>
      )}
    </div>
  );
}
