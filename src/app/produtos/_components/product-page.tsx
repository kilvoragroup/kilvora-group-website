import { Suspense } from "react";

import { LinkButton } from "@/components/button";
import { CampaignSlot } from "@/components/campaign-slot";
import { Hero } from "@/components/hero";
import { type GalleryItem, ImageGallery } from "@/components/image-gallery";
import { MediaLibrary } from "@/components/media-library";
import { ProductFaq } from "@/components/product-faq";
import { RelatedProducts } from "@/components/related-products";
import { ReviewsBlock } from "@/components/reviews-block";
import { Section } from "@/components/section";
import { mediaLabels, mediaThumbnails } from "@/components/web-labels";
import { navActions } from "@/config/navigation";
import { site } from "@/config/site";
import { getContent, type ProductSlug } from "@/content";
import type { FaqArea } from "@/content/faq";
import { resolve } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import type { WebProduct } from "@/domain/web/premium";
import { pageMetadata } from "@/lib/metadata";
import { getPublicMedia } from "@/services/web/public-content";

function findProduct(slug: ProductSlug) {
  const content = getContent();
  const product = content.products.find((item) => item.slug === slug);
  if (!product) throw new Error(`Produto desconhecido: ${slug}`);
  return { product, content };
}

export function productMetadata(slug: ProductSlug) {
  const { product } = findProduct(slug);
  return pageMetadata({
    title: product.name,
    description: product.description.text,
    path: `/produtos/${slug}`,
  });
}

const code: Record<ProductSlug, WebProduct & FaqArea> = {
  "kilvora-core": "core",
  "kilvora-hcm": "hcm",
  "kilvora-pos": "pos",
};

export function galleryLabels() {
  const { common } = getContent();
  return {
    open: "Ampliar",
    close: "Fechar",
    previous: "Anterior",
    next: "Seguinte",
    illustrative: common.media.illustrative,
    hint: common.media.illustrativeHint,
  };
}

/**
 * Modelo comercial de produto (WEB-PREMIUM-02), partilhado pelos produtos sem página própria.
 * Só a descrição institucional verificável e o estado de validação; galeria (imagens
 * ilustrativas assinaladas), vídeos, avaliações e campanhas só quando publicados; FAQ
 * contextual do catálogo; produtos relacionados e contacto. Sem módulos, preços ou
 * disponibilidade comercial não aprovados.
 */
export function ProductPage({
  slug,
  gallery = [],
  galleryTitle,
}: {
  slug: ProductSlug;
  gallery?: readonly GalleryItem[];
  galleryTitle?: string;
}) {
  const { product, content } = findProduct(slug);
  const { common, pages } = content;
  const area = code[slug];

  return (
    <>
      <Hero
        eyebrow={pages.products.title}
        title={product.name}
        description={product.category}
        actions={
          <div className="flex flex-wrap gap-3">
            <LinkButton href={navActions.proposal.href} variant="accent" size="lg">
              {common.cta.requestInfo}
            </LinkButton>
            <LinkButton href="#perguntas-frequentes" variant="inverse" size="lg">
              Perguntas frequentes
            </LinkButton>
          </div>
        }
      />

      <Suspense>
        <CampaignSlot position="produto-faixa" product={area} />
      </Suspense>

      <Section id="visao-geral" title={common.overview} status={product.description.status}>
        <p className="max-w-prose text-lg text-pretty">{product.description.text}</p>
        <div className="border-warning bg-warning/15 mt-8 max-w-prose rounded-lg border p-5">
          <p className="font-semibold">{common.inValidation}</p>
          <p className="mt-1">{product.notice}</p>
        </div>
      </Section>

      {gallery.length > 0 && (
        <Section id="galeria" tone="muted" eyebrow={common.media.illustrative} title={galleryTitle}>
          <ImageGallery items={gallery} labels={galleryLabels()} />
        </Section>
      )}

      <Suspense>
        <ProductMedia product={area} />
      </Suspense>

      <Suspense>
        <ReviewsBlock product={area} />
      </Suspense>

      <Suspense>
        <ProductFaq area={area} name={product.name} tone="muted" />
      </Suspense>

      <RelatedProducts current={area} title="Produtos e serviços relacionados" />

      <Section
        id="contacto"
        tone="inverse"
        title={common.cta.requestInfo}
        intro={pages.contacts.intro}
      >
        <div className="flex flex-wrap gap-3">
          <LinkButton href={navActions.proposal.href} variant="accent" size="lg">
            {common.cta.requestInfo}
          </LinkButton>
          <LinkButton href="/relacionamento" variant="inverse" size="lg">
            Sugestões e reclamações
          </LinkButton>
        </div>
      </Section>
    </>
  );
}

/** Vídeos e formação publicados do produto (secção omitida sem conteúdo). */
export async function ProductMedia({ product }: { product: WebProduct }) {
  const items = await getPublicMedia(product);
  if (items.length === 0) return null;
  return (
    <Section id="videos" title={resolve(webPremium.academy.productTitle, site.locale) as string}>
      <MediaLibrary items={items} labels={mediaLabels()} thumbnails={mediaThumbnails} />
    </Section>
  );
}
