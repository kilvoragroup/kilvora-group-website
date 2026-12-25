import { media } from "@/config/media";
import { getContent } from "@/content";

import { ProductPage, productMetadata } from "../_components/product-page";

export const metadata = productMetadata("kilvora-pos");

/** Kilvora POS (em desenvolvimento): imagens ilustrativas com dados fictícios, sem funcionalidades publicadas. */
export default function Page() {
  const { common } = getContent();
  return (
    <ProductPage
      slug="kilvora-pos"
      galleryTitle="Propostas de interface"
      gallery={[
        { asset: media.posDashboard, caption: common.ecosystem.posCaption },
        { asset: media.posPontoDeVenda, caption: common.ecosystem.posSaleCaption },
      ]}
    />
  );
}
