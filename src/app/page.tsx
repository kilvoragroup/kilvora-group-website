import Link from "next/link";
import { Suspense } from "react";

import { AreasGrid } from "@/components/areas-grid";
import { LinkButton } from "@/components/button";
import { CampaignSlot } from "@/components/campaign-slot";
import { CoreGraph } from "@/components/core-graph";
import { FaqCenter } from "@/components/faq-center";
import { HeroRibbons } from "@/components/hero";
import { type HeroStage, HomeHero } from "@/components/home-hero";
import { MediaPicture } from "@/components/media-figure";
import { ArtIcon, type ArtIconName, Ornament, UiIcon } from "@/components/premium-icons";
import { ReviewsBlock } from "@/components/reviews-block";
import { Section } from "@/components/section";
import { WebPlans } from "@/components/web-plans";
import { faqLabels } from "@/components/web-labels";
import { media } from "@/config/media";
import { navActions } from "@/config/navigation";
import { site } from "@/config/site";
import {
  type AreaSlug,
  areaHref,
  formatDeliveryDays,
  formatKz,
  getContent,
  productHref,
} from "@/content";
import { resolveFaq } from "@/content/faq";
import { getFaqOverlay } from "@/services/web/public-content";

import { voteFaqAction } from "./perguntas-frequentes/actions";

const areaIcons: Record<AreaSlug, ArtIconName> = {
  tecnologia: "chip",
  inovacao: "idea",
  consultoria: "compass",
  gestao: "chart",
  formacao: "learn",
  comercio: "store",
};

/** Ligações complementares de cada área (rotas reais do website). */
const areaLinks: Record<AreaSlug, readonly { label: string; href: string }[]> = {
  tecnologia: [
    { label: "Conhecer os produtos", href: "/produtos" },
    { label: "Comparar serviços de websites", href: "/websites" },
  ],
  inovacao: [
    { label: "Kilvora HCM", href: "/produtos/kilvora-hcm" },
    { label: "Kilvora Core", href: "/produtos/kilvora-core" },
  ],
  consultoria: [
    { label: "Conhecer os produtos", href: "/produtos" },
    { label: "Programa de parceiros", href: "/parceiros" },
  ],
  gestao: [
    { label: "Kilvora Core", href: "/produtos/kilvora-core" },
    { label: "Kilvora HCM", href: "/produtos/kilvora-hcm" },
  ],
  formacao: [
    { label: "Media & Academy", href: "/academia" },
    { label: "Perguntas frequentes", href: "/perguntas-frequentes" },
  ],
  comercio: [
    { label: "Kilvora POS", href: "/produtos/kilvora-pos" },
    { label: "Programa de parceiros", href: "/parceiros" },
  ],
};

function Arrow() {
  return <UiIcon name="ne" className="size-4" />;
}

export default function Home() {
  const { areas, common, pages, products, websites, partnerProgram } = getContent();
  const product = (slug: (typeof products)[number]["slug"]) =>
    products.find((item) => item.slug === slug)!;
  const hcm = product("kilvora-hcm");
  const pos = product("kilvora-pos");
  const core = product("kilvora-core");

  const stageCopy = (
    tag: string,
    name: string,
    accent: string,
    text: string,
    href: string,
    cta: string,
  ) => (
    <>
      <p className="kg-tag">{tag}</p>
      <h1 className="kg-heading text-display mt-4 sm:mt-5">
        {name} <em>{accent}</em>
      </h1>
      <p className="text-muted-foreground mt-4 max-w-md text-base text-pretty sm:mt-5 sm:text-lg">
        {text}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <LinkButton href={href} variant="accent">
          {cta}
          <UiIcon name="next" className="size-4" />
        </LinkButton>
      </div>
    </>
  );
  const screen = (asset: (typeof media)[keyof typeof media], caption: string, href: string) => (
    <figure>
      <Link href={href} className="kg-screen block rounded-xl" aria-label={caption}>
        <MediaPicture asset={asset} sizes="(min-width: 1024px) 50vw, 100vw" />
      </Link>
      <figcaption className="text-muted-foreground mt-3 text-left text-xs sm:text-center">
        {caption}. {common.media.illustrativeHint}
      </figcaption>
    </figure>
  );

  const stages: HeroStage[] = [
    {
      label: "Grupo",
      copy: (
        <>
          <p className="kg-tag">{site.name}</p>
          <h1 className="kg-heading text-hero mt-5 sm:mt-6">
            Juntos por um
            <br />
            <em>futuro maior.</em>
          </h1>
          <p className="text-muted-foreground mt-5 max-w-lg text-base text-pretty sm:mt-6 sm:text-xl">
            {site.tagline}
          </p>
          <div className="mt-7 grid gap-3 sm:flex sm:flex-wrap">
            <LinkButton href={navActions.proposal.href} variant="accent">
              {common.cta.requestProposal}
              <Arrow />
            </LinkButton>
            <LinkButton href="#areas" variant="inverse">
              {common.cta.exploreAreas}
              <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui size-4">
                <path d="M12 3v17m-7-7 7 7 7-7" />
              </svg>
            </LinkButton>
          </div>
        </>
      ),
    },
    {
      label: pos.name,
      copy: stageCopy(
        `${pos.category} · ${common.inValidation}`,
        "Kilvora",
        "POS",
        pos.description.text,
        productHref(pos.slug),
        "Explorar o conceito",
      ),
      visual: screen(media.posVisaoGeral, common.ecosystem.posCaption, productHref(pos.slug)),
    },
    {
      label: hcm.name,
      copy: stageCopy(
        hcm.category,
        "Kilvora",
        "HCM",
        hcm.description.text,
        productHref(hcm.slug),
        "Explorar o Kilvora HCM",
      ),
      visual: screen(media.hcmDashboard, common.ecosystem.hcmCaption, productHref(hcm.slug)),
    },
    {
      label: core.name,
      copy: stageCopy(
        `${core.category} · ${common.inValidation}`,
        "Kilvora",
        "Core",
        core.description.text,
        productHref(core.slug),
        "Conhecer o Kilvora Core",
      ),
      visual: (
        <figure>
          <CoreGraph label="Representação conceptual do Kilvora Core" />
          <figcaption className="text-muted-foreground mt-3 text-left text-xs sm:text-center">
            Representação conceptual, não é uma captura do produto.
          </figcaption>
        </figure>
      ),
    },
  ];

  const plans = websites.plans.map((plan, i) => ({
    id: plan.id,
    icon: (["web", "chart", "diamond"] as const)[i] ?? "web",
    name: plan.name,
    subtitle: plan.subtitle,
    creation: {
      price: formatKz(plan.priceKz),
      items: [plan.pages, formatDeliveryDays(plan.deliveryDays), ...plan.includes.slice(2, 4)],
    },
    maintenance: {
      price: formatKz(plan.maintenance.monthlyKz),
      items: [
        `Até ${plan.maintenance.supportHours} ${plan.maintenance.supportHours === 1 ? "hora" : "horas"} de suporte por mês`,
        plan.maintenance.description,
      ],
    },
  }));

  const promo = [
    { item: hcm, accent: "HCM", picture: media.hcmDashboard },
    { item: pos, accent: "POS", picture: media.posVisaoGeral },
    { item: core, accent: "Core", picture: null },
  ] as const;

  return (
    <>
      <HomeHero
        background={
          <>
            <div aria-hidden="true" className="absolute inset-0 -z-10">
              <MediaPicture
                asset={media.heroEmpresarial}
                sizes="100vw"
                priority
                className="kg-photo size-full object-cover"
              />
              <div className="kg-veil-home absolute inset-0" />
            </div>
            <HeroRibbons />
          </>
        }
        stages={stages}
        labels={{ group: "Destaque", pause: "Pausar animação", resume: "Retomar animação" }}
      />

      <Suspense>
        <CampaignSlot position="home-destaque" />
      </Suspense>

      <AreasGrid
        areas={areas.map((area) => ({
          slug: area.slug,
          icon: areaIcons[area.slug],
          name: area.name,
          summary: area.summary,
          overview: area.overview.paragraphs[0] ?? "",
          href: areaHref(area.slug),
          links: areaLinks[area.slug],
        }))}
        labels={{
          eyebrow: pages.areas.title,
          title: "O que fazemos",
          theme: common.theme.label,
          light: common.theme.light,
          dark: common.theme.dark,
          dialogTag: pages.areas.title,
          discover: "Conhecer a área",
          talk: "Falar sobre",
          talkHref: navActions.proposal.href,
          close: "Fechar",
        }}
      />

      <Section
        id="produtos"
        tone="muted"
        eyebrow="Produtos KILVORA"
        title="Soluções para a sua empresa"
      >
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {promo.map(({ item, accent, picture }, i) => (
            <li key={item.slug} className={i === 2 ? "flex md:col-span-2 lg:col-span-1" : "flex"}>
              <article className="kg-promo group w-full">
                <div className="kg-picture">
                  {picture ? (
                    <MediaPicture asset={picture} sizes="(min-width: 1024px) 30vw, 90vw" />
                  ) : (
                    <CoreGraph
                      label="Representação conceptual do Kilvora Core"
                      className="flex h-full items-center rounded-none"
                    />
                  )}
                </div>
                <div className="flex flex-1 flex-col items-start p-6 lg:p-7">
                  <p className="kg-tag text-xs tracking-wider">{item.category}</p>
                  <h3 className="kg-heading mt-4 text-2xl sm:text-3xl">
                    Kilvora <em>{accent}</em>
                  </h3>
                  <p className="text-muted-foreground mt-3 text-sm sm:text-base">
                    {item.description.text}
                  </p>
                  {item.description.status === "provisorio" && (
                    <p className="border-warning bg-warning/15 mt-4 rounded-full border px-3 py-1 text-xs font-semibold">
                      {common.inValidation}
                    </p>
                  )}
                  <Link
                    href={productHref(item.slug)}
                    className="hover:text-gold mt-auto flex w-full items-center justify-between pt-6 text-sm font-bold"
                  >
                    Conhecer o {item.name}
                    <UiIcon name="next" className="text-gold" />
                  </Link>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-6 text-center text-sm">
          {common.media.illustrativeHint}
        </p>
      </Section>

      <WebPlans
        plans={plans}
        ctaHref={navActions.proposal.href}
        labels={{
          eyebrow: `Websites · ${websites.meta.market}`,
          title: "Escolha o seu plano",
          modes: "Tipo de valor",
          creation: "Criação do website",
          maintenance: "Manutenção mensal",
          perProject: "projecto",
          perMonth: "mês",
          cta: "Pedir proposta",
          note: websites.pricingDisclaimer,
        }}
      />

      <section
        data-surface="navy"
        data-tone="inverse"
        aria-labelledby="parceria-titulo"
        className="kg-band text-foreground border-foreground/10 border-b py-11 sm:py-16"
      >
        <div className="max-w-content px-gutter mx-auto flex w-full flex-col items-start justify-between gap-7 sm:flex-row sm:items-center">
          <div>
            <p className="kg-tag">{partnerProgram.eyebrow}</p>
            <h2 id="parceria-titulo" className="kg-heading text-subheading mt-3">
              {partnerProgram.title}
            </h2>
            <p className="text-muted-foreground mt-4 max-w-3xl">{partnerProgram.intro}</p>
          </div>
          <LinkButton href="/parceiros" variant="accent" className="shrink-0">
            Conhecer o programa
            <Arrow />
          </LinkButton>
        </div>
      </section>

      <section
        data-surface="navy"
        data-tone="inverse"
        aria-labelledby="destaque-titulo"
        className="kg-campaign text-foreground overflow-hidden"
      >
        <div className="max-w-content px-gutter mx-auto flex w-full flex-col items-start gap-8 pt-11 sm:flex-row sm:items-center sm:gap-14 sm:py-13">
          <div className="min-w-0 sm:w-7/12">
            <p className="kg-tag">Em destaque · {hcm.name}</p>
            <h2 id="destaque-titulo" className="kg-heading text-subheading mt-3">
              Veja o painel de gestão de pessoas.
            </h2>
            <p className="text-muted-foreground mt-4">
              Explore o painel executivo, o recrutamento e o portal do colaborador.
            </p>
            <LinkButton
              href={`${productHref(hcm.slug)}#experiencia`}
              variant="accent"
              className="mt-6"
            >
              Ver as quatro interfaces
              <UiIcon name="next" className="size-4" />
            </LinkButton>
          </div>
          <Link
            href={`${productHref(hcm.slug)}#experiencia`}
            aria-label={`${hcm.name}: ${common.ecosystem.hcmCaption}`}
            className="kg-peek -mb-16 w-full max-w-md self-center sm:-mb-24 sm:w-5/12 sm:-rotate-4"
          >
            <MediaPicture asset={media.hcmDashboard} sizes="(min-width: 640px) 38vw, 90vw" />
          </Link>
        </div>
      </section>

      <Suspense>
        <CampaignSlot position="home-faixa" />
      </Suspense>

      <Suspense>
        <ReviewsBlock product="todos" />
      </Suspense>

      <Section
        id="perguntas-frequentes"
        eyebrow="Centro de ajuda"
        title="Perguntas frequentes"
        className="[&>div]:max-w-5xl"
        aside={
          <Link
            href="/contactos"
            className="text-gold inline-flex items-center gap-2.5 text-sm font-bold hover:underline"
          >
            Falar com a equipa
            <Arrow />
          </Link>
        }
      >
        <Suspense fallback={<p className="text-muted-foreground">…</p>}>
          <HomeFaq />
        </Suspense>
      </Section>

      <Section
        id="apoio"
        eyebrow="Apoio ao cliente"
        title="A sua experiência connosco"
        aside={
          <Link
            href="/relacionamento"
            className="text-gold inline-flex items-center gap-2.5 text-sm font-bold hover:underline"
          >
            Consultar avaliações
            <Arrow />
          </Link>
        }
      >
        <ul className="grid gap-4 md:grid-cols-3 lg:gap-5">
          {(
            [
              [
                "forum",
                "Avaliações e comentários",
                "Dê uma a cinco estrelas e conte-nos como foi a sua experiência.",
                "/relacionamento",
              ],
              [
                "play",
                "Media & Academy",
                "Consulte apresentações, vídeos comerciais e conteúdos de formação.",
                "/academia",
              ],
              [
                "message",
                "Reclamações e sugestões",
                "Envie uma reclamação em privado ou proponha melhorias à equipa.",
                "/relacionamento",
              ],
            ] as const
          ).map(([icon, title, text, href]) => (
            <li key={title} className="flex">
              <article className="kg-card kg-card-hover relative flex w-full flex-col p-6 lg:p-8">
                <Ornament />
                <ArtIcon name={icon} className="size-13 sm:size-14.5" />
                <UiIcon name="ne" className="kg-arrow absolute top-7 right-6" />
                <h3 className="text-card mt-5 font-bold sm:mt-6">
                  <Link
                    href={href}
                    className="after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {title}
                  </Link>
                </h3>
                <p className="text-muted-foreground mt-2.5 text-sm sm:text-base">{text}</p>
              </article>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** FAQ do início: catálogo publicado completo, com pesquisa, filtros e 12 por página. */
async function HomeFaq() {
  const items = resolveFaq(site.locale, await getFaqOverlay());
  return <FaqCenter items={items} labels={faqLabels()} vote={voteFaqAction} />;
}
