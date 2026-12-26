import { getContent } from "@/content";

import { ProductPage, productMetadata } from "../_components/product-page";

export const metadata = productMetadata("kilvora-core");

/** Kilvora Core: representação conceptual identificada como tal (sem capturas do produto). */
export default function Page() {
  const { common } = getContent();
  return (
    <ProductPage
      slug="kilvora-core"
      accent="Core"
      tag={`Gestão empresarial · ${common.inValidation}`}
      intro="Conheça a proposta de gestão empresarial da KILVORA GROUP em modelo SaaS."
      concept={{
        label: "Representação conceptual do Kilvora Core, sistema de gestão empresarial",
        caption: "Representação conceptual, não é uma captura do produto.",
      }}
    />
  );
}
