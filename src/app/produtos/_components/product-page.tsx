import { Suspense } from "react";

import { LinkButton } from "@/components/button";
import { CampaignSlot } from "@/components/campaign-slot";
import { Hero } from "@/components/hero";
import { CoreGraph } from "@/components/core-graph";
import { type ArtIconName, ArtIcon, Ornament, UiIcon } from "@/components/premium-icons";
import {
  ProductHeroScreen,
  ProductShowcase,
  type ShowcaseView,
} from "@/components/product-showcase";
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
import { cx } from "@/lib/cx";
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

/** Rótulos da vitrine de produto (quatro vistas, ampliação e navegação). */
export function showcaseLabels() {
  const { common } = getContent();
  return {
    view: "Visão do produto",
    open: "Ampliar",
    close: "Fechar",
    previous: "Anterior",
    next: "Seguinte",
    illustrative: common.media.illustrative,
    hint: common.media.illustrativeHint,
  };
}

/** Faixa de quatro factos sob o hero de produto (referência Premium Transversal). */
export function ProductStrip({ items }: { items: readonly { title: string; text: string }[] }) {
  return (
    <div className="border-border bg-elevated border-b">
      <ul className="max-w-content px-gutter mx-auto grid w-full grid-cols-2 gap-y-5 py-6 lg:grid-cols-4 lg:py-7">
        {items.map((item, i) => (
          <li
            key={item.title}
            className={cx(
              "border-border min-w-0 pr-2 lg:pr-4",
              i % 2 === 1 && "border-l pl-3 sm:pl-6",
              i === 2 && "lg:border-l lg:pl-6",
            )}
          >
            <strong className="block text-sm font-bold tracking-tight sm:text-base">
              {item.title}
            </strong>
            <span className="text-muted-foreground mt-0.5 block text-xs sm:text-sm">
              {item.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Modelo comercial de produto (WEB-PREMIUM-02, composição Premium Transversal WEB-PREMIUM-04),
 * partilhado pelos produtos sem página própria. Hero com imagem em destaque já no primeiro
 * ecrã (ou representação conceptual identificada), faixa de vistas, vitrine com as quatro
 * vistas, descrição institucional verificável e estado de validação; vídeos, avaliações e
 * campanhas só quando publicados; FAQ contextual do catálogo; produtos relacionados e contacto.
 * Sem módulos, preços ou disponibilidade comercial não aprovados.
 */
export function ProductPage({
  slug,
  accent,
  tag,
  intro,
  views = [],
  concept,
  showcaseTitle,
  showcaseIntro,
  highlights = [],
  highlightsTitle,
}: {
  slug: ProductSlug;
  /** Parte do nome destacada a dourado («POS», «Core»). */
  accent: string;
  /** Rótulo do hero (estado real do produto). */
  tag: string;
  /** Frase de abertura do hero. */
  intro: string;
  /** Quatro vistas ilustrativas (imagem em destaque e vitrine). */
  views?: readonly ShowcaseView[];
  /** Representação conceptual (Core), identificada como tal. */
  concept?: { label: string; caption: string };
  showcaseTitle?: string;
  showcaseIntro?: string;
  highlights?: readonly { icon: ArtIconName; title: string; text: string }[];
  highlightsTitle?: string;
}) {
  const { product, content } = findProduct(slug);
  const { common, pages } = content;
  const area = code[slug];
  const labels = showcaseLabels();
  const base = product.name.replace(accent, "").trim();

  return (
    <>
      <Hero
        size="product"
        eyebrow={tag}
        title={base}
        accent={accent}
        description={intro}
        actions={
          <>
            <LinkButton href={views.length ? "#galeria" : "#visao-geral"} variant="accent">
              {views.length ? "Explorar o conceito" : common.overview}
              <UiIcon name="next" className="size-4" />
            </LinkButton>
            <LinkButton href={navActions.proposal.href} variant="inverse">
              {common.cta.requestInfo}
              <UiIcon name="ne" className="size-4" />
            </LinkButton>
          </>
        }
        aside={
          views.length > 0 ? (
            <ProductHeroScreen
              views={views}
              labels={labels}
              caption={common.media.illustrativeHint}
            />
          ) : concept ? (
            <figure>
              <CoreGraph label={concept.label} />
              <figcaption className="text-muted-foreground mt-3 text-left text-xs sm:text-center">
                {concept.caption}
              </figcaption>
            </figure>
          ) : undefined
        }
      />

      {views.length > 0 && (
        <ProductStrip
          items={views.map((view) => ({ title: view.title, text: view.strip ?? "" }))}
        />
      )}

      <Suspense>
        <CampaignSlot position="produto-faixa" product={area} />
      </Suspense>

      <Section
        id="visao-geral"
        eyebrow={product.category}
        title={common.overview}
        status={product.description.status}
      >
        <p className="max-w-prose text-lg text-pretty">{product.description.text}</p>
        <div className="border-warning bg-warning/15 mt-8 max-w-prose rounded-xl border p-5">
          <p className="font-semibold">{common.inValidation}</p>
          <p className="mt-1">{product.notice}</p>
        </div>
      </Section>

      {views.length > 0 && (
        <section
          id="galeria"
          aria-labelledby="galeria-titulo"
          data-surface="navy"
          data-tone="inverse"
          className="kg-band text-foreground py-section"
        >
          <div className="max-w-content px-gutter mx-auto w-full">
            <ProductShowcase
              layout="show"
              views={views}
              labels={labels}
              intro={
                <>
                  <p className="kg-tag">Experiência do produto · {common.media.illustrative}</p>
                  <h2 id="galeria-titulo" className="kg-heading text-display mt-4">
                    {showcaseTitle ?? base} <em>{showcaseTitle ? "" : accent}</em>
                  </h2>
                  {showcaseIntro && (
                    <p className="text-muted-foreground mt-4 max-w-md">{showcaseIntro}</p>
                  )}
                </>
              }
            />
          </div>
        </section>
      )}

      {highlights.length > 0 && (
        <Section id="destaques" eyebrow={common.media.illustrative} title={highlightsTitle}>
          <ul className="grid gap-4 md:grid-cols-3 lg:gap-5">
            {highlights.map((item) => (
              <li key={item.title} className="kg-card p-6 lg:p-8">
                <Ornament />
                <ArtIcon name={item.icon} className="size-13" />
                <h3 className="text-card mt-5 font-bold">{item.title}</h3>
                <p className="text-muted-foreground mt-2.5 text-sm sm:text-base">{item.text}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Suspense>
        <ProductMedia product={area} />
      </Suspense>

      <Suspense>
        <ReviewsBlock product={area} />
      </Suspense>

      <section
        data-surface="navy"
        data-tone="inverse"
        aria-labelledby="saber-mais"
        className="kg-band text-foreground border-foreground/10 border-b py-11 sm:py-15"
      >
        <div className="max-w-content px-gutter mx-auto flex w-full flex-col items-start justify-between gap-7 sm:flex-row sm:items-center">
          <div>
            <p className="kg-tag">{product.name}</p>
            <h2 id="saber-mais" className="kg-heading text-subheading mt-3">
              Quer saber mais?
            </h2>
            <p className="text-muted-foreground mt-3">{pages.contacts.intro}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <LinkButton href={navActions.proposal.href} variant="accent">
              {common.cta.requestInfo}
              <UiIcon name="ne" className="size-4" />
            </LinkButton>
            <LinkButton href="#perguntas-frequentes" variant="inverse">
              Perguntas frequentes
              <UiIcon name="next" className="size-4" />
            </LinkButton>
          </div>
        </div>
      </section>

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
          <LinkButton href={navActions.proposal.href} variant="accent">
            {common.cta.requestInfo}
            <UiIcon name="ne" className="size-4" />
          </LinkButton>
          <LinkButton href="/relacionamento" variant="inverse">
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
