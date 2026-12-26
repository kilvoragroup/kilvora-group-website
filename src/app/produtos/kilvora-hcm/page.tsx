import Image from "next/image";
import { Suspense } from "react";

import { LinkButton } from "@/components/button";
import { Hero } from "@/components/hero";
import { CheckIcon } from "@/components/icons";
import { CampaignSlot } from "@/components/campaign-slot";
import { ArtIcon, Ornament, UiIcon } from "@/components/premium-icons";
import { ProductHeroScreen, ProductShowcase } from "@/components/product-showcase";
import { ProductFaq } from "@/components/product-faq";
import { RelatedProducts } from "@/components/related-products";
import { ReviewsBlock } from "@/components/reviews-block";
import { ProcessSteps } from "@/components/process-steps";
import { Section } from "@/components/section";
import { isHcmPricingPublic } from "@/config/commercial";
import { media } from "@/config/media";
import { isPublic, contacts, mailtoHref } from "@/config/contacts";
import { isPortalEnabled } from "@/config/portal";
import { getContent } from "@/content";
import { annualPrice, formatMoney } from "@/domain/hcm-pricing";
import { pageMetadata } from "@/lib/metadata";

import { portalPaths } from "../../cliente/_lib/paths";
import { ProductMedia, ProductStrip, showcaseLabels } from "../_components/product-page";
import { FeatureExplorer } from "./_components/feature-explorer";
import { PricingSimulator } from "./_components/pricing-simulator";

const { hcm } = getContent();

export const metadata = pageMetadata({
  title: "Kilvora HCM — gestão do capital humano",
  description: hcm.page.intro,
  path: "/produtos/kilvora-hcm",
});

const th = "p-3 font-semibold";
const benefitIcons = ["layers", "chart", "people", "invoice", "learn", "lock"] as const;

/**
 * Página comercial do Kilvora HCM (WC-HCM). Preços só do catálogo central v3.1 e só quando
 * `isHcmPricingPublic()`; caso contrário nenhum valor chega ao HTML nem ao navegador.
 */
export default function KilvoraHcmPage() {
  const { hcm: content, common } = getContent();
  const { page, catalog, captures } = content;
  const pricing = isHcmPricingPublic();
  const email = isPublic(contacts.email);
  // WC.INT-HCM: com o portal activo, a DEMO é pedida no MY KILVORA (formulário com referência,
  // agendamento e acompanhamento; exige sessão de cliente vinculado). Sem portal, email aprovado.
  const portal = isPortalEnabled();
  const demoHref = portal
    ? portalPaths.demo
    : email
      ? mailtoHref("Pedido de demonstração — Kilvora HCM")
      : "/contactos";
  // Título com a segunda frase a dourado (referência Premium Transversal).
  const [first, ...rest] = page.title.split(". ");
  const titleMain = rest.length ? `${first}.` : page.title;
  const titleAccent = rest.length ? rest.join(". ") : undefined;
  const hcmViews = [
    {
      asset: media.hcmDashboard,
      title: "Dashboard executivo",
      text: "Indicadores de pessoas, assiduidade, desempenho e custos numa visão integrada.",
    },
    {
      asset: media.hcmColaboradores,
      title: "Gestão de colaboradores",
      text: "Cadastro, histórico profissional, estrutura e documentação dos colaboradores.",
    },
    {
      asset: media.hcmRecrutamento,
      title: "Recrutamento e simulação",
      text: "Acompanhe o ciclo de recrutamento e explore cenários de planeamento de efectivos.",
    },
    {
      asset: media.hcmPortalColaborador,
      title: "Portal do colaborador",
      text: "Autosserviço, férias, documentos, formação e acompanhamento do desempenho.",
    },
  ];
  const proposalHref = email ? mailtoHref("Pedido de proposta — Kilvora HCM") : "/contactos";
  const both = (price: { ao: number | null; br: number | null }) =>
    price.ao === null || price.br === null
      ? "Sob orçamento"
      : price.ao === 0
        ? "Incluído"
        : `${formatMoney(price.ao, "ao")} · ${formatMoney(price.br, "br")}`;

  return (
    <>
      <Hero
        size="product"
        longTitle
        eyebrow={`${page.eyebrow} · Human Capital Management`}
        title={titleMain}
        accent={titleAccent}
        description={page.intro}
        actions={
          <>
            <LinkButton href={demoHref} variant="accent">
              {page.cta.demo}
              <UiIcon name="ne" className="size-4" />
            </LinkButton>
            <LinkButton href={proposalHref} variant="inverse">
              {page.cta.proposal}
              <UiIcon name="next" className="size-4" />
            </LinkButton>
            <a
              href={page.catalogPdf.href}
              download
              className="hover:text-gold focus-visible:ring-ring inline-flex min-h-12 items-center rounded-md px-1 text-sm font-bold underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
            >
              {page.cta.catalog}
              <span className="sr-only">, {page.catalogPdf.size}</span>
            </a>
          </>
        }
        aside={
          <ProductHeroScreen
            views={hcmViews}
            labels={showcaseLabels()}
            caption={common.media.illustrativeHint}
          />
        }
      />

      <ProductStrip items={page.profiles} />

      <Suspense>
        <CampaignSlot position="produto-faixa" product="hcm" />
      </Suspense>

      <Section id="visao-geral" title={page.benefitsTitle} status={page.status}>
        <p
          role="note"
          className="border-warning bg-warning/15 mb-8 max-w-3xl rounded-lg border p-4 text-sm"
        >
          {page.availability}
        </p>
        <ul
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5"
          data-testid="hcm-beneficios"
        >
          {page.benefits.map((benefit, i) => (
            <li key={benefit.title} className="kg-card p-6 lg:p-7">
              <Ornament />
              <ArtIcon name={benefitIcons[i % benefitIcons.length]!} className="size-11" />
              <h3 className="text-card mt-5 font-bold">{benefit.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm sm:text-base">{benefit.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 max-w-prose text-lg text-pretty">{page.tagline}</p>
      </Section>

      <Section
        id="funcionalidades"
        eyebrow="Catálogo funcional · em homologação"
        title={page.featuresTitle}
        intro={page.featuresIntro}
      >
        <FeatureExplorer
          categories={page.categories}
          features={page.features}
          labels={page.featureLabels}
        />
      </Section>

      {/* Ilustrações (dados fictícios), separadas da galeria de capturas reais homologadas. */}
      <Section
        id="experiencia"
        eyebrow={`Experiência do produto · ${common.media.illustrative}`}
        title="Conheça o Kilvora HCM."
      >
        <span id="ilustracoes" />
        <ProductShowcase layout="tour" views={hcmViews} labels={showcaseLabels()} />
      </Section>

      <Section id="perfis" tone="muted" title={page.profilesTitle}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {page.profiles.map((profile) => (
            <li key={profile.title} className="kg-card p-6">
              <h3 className="text-card font-bold">{profile.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{profile.text}</p>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-8 max-w-prose text-sm">{page.devices}</p>
      </Section>

      <Section id="capturas" tone="muted" title={page.gallery.title}>
        {captures.length > 0 ? (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {captures.map((capture) => (
              <li key={capture.id}>
                <figure className="kg-card overflow-hidden">
                  <Image
                    src={capture.src}
                    alt={capture.alt}
                    width={capture.width}
                    height={capture.height}
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="h-auto w-full"
                  />
                  <figcaption className="text-muted-foreground p-3 text-sm">
                    {capture.caption}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        ) : (
          <p className="max-w-prose" data-testid="hcm-galeria-vazia">
            {page.gallery.empty}
          </p>
        )}
      </Section>

      <Section
        id="precos"
        title={page.pricing.title}
        intro={page.pricing.intro}
        status={catalog.status}
      >
        {pricing ? (
          <>
            <p
              role="note"
              className="border-warning bg-warning/15 mb-8 max-w-3xl rounded-lg border p-4 text-sm"
            >
              Catálogo v{catalog.version} · {catalog.notices[0]} {catalog.notices[1]}
            </p>
            <div className="grid gap-8 xl:grid-cols-2" data-testid="hcm-precario">
              {(["ao", "br"] as const).map((market) => (
                <div key={market} className="overflow-x-auto">
                  <table className="border-border w-full min-w-md border text-left text-sm">
                    <caption className="text-title mb-3 text-left font-semibold">
                      {page.pricing.markets[market]}
                    </caption>
                    <thead className="bg-muted">
                      <tr>
                        <th scope="col" className={th}>
                          Escalão
                        </th>
                        <th scope="col" className={th}>
                          Colaboradores
                        </th>
                        <th scope="col" className={th}>
                          Documentos
                        </th>
                        <th scope="col" className={th}>
                          Mensal
                        </th>
                        <th scope="col" className={th}>
                          {page.pricing.cycles.annual}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-border divide-y">
                      {catalog.tiers.map((tier) => (
                        <tr key={tier.id}>
                          <th scope="row" className="p-3 font-medium">
                            {tier.name}
                          </th>
                          <td className="p-3 tabular-nums">
                            {tier.minEmployees}–{tier.maxEmployees.toLocaleString("pt-PT")}
                          </td>
                          <td className="p-3 tabular-nums">{tier.storageGb} GB</td>
                          <td className="p-3 tabular-nums">
                            {formatMoney(tier.monthly[market], market)}
                          </td>
                          <td className="p-3 tabular-nums">
                            {formatMoney(annualPrice(catalog, tier.monthly[market]), market)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <article className="kg-card p-6">
                <h3 className="text-title font-semibold">Incluído em todos os escalões</h3>
                <ul className="mt-4 space-y-2 text-sm">
                  {catalog.includedInAllTiers.map((item) => (
                    <li key={item} className="flex gap-2">
                      <CheckIcon className="text-gold mt-0.5 size-4 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
              <article
                className="kg-card kg-card-feature text-foreground p-6"
                data-surface="navy"
                data-testid="hcm-corporate"
              >
                <h3 className="text-title font-semibold">
                  {catalog.corporate.name} · sob consulta
                </h3>
                <p className="text-muted-foreground mt-1">{catalog.corporate.audience}</p>
                <ul className="mt-4 space-y-2 text-sm">
                  {catalog.corporate.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            </div>
          </>
        ) : (
          <p className="max-w-prose" data-testid="hcm-precario-oculto">
            {page.pricing.hidden}
          </p>
        )}
      </Section>

      {pricing && (
        <Section
          id="simulador"
          tone="muted"
          title={page.simulator.title}
          intro={page.simulator.intro}
        >
          <PricingSimulator
            catalog={catalog}
            labels={{
              markets: page.pricing.markets,
              cycles: page.pricing.cycles,
              proposal: page.cta.proposal,
              portalProposal: page.cta.portalProposal,
              demo: page.cta.demo,
            }}
            portalProposalPath={portal ? portalPaths.proposal : null}
            portalDemoPath={portal ? portalPaths.demo : null}
          />
        </Section>
      )}

      <Section id="servicos" title={page.servicesTitle}>
        <div className="grid gap-6 lg:grid-cols-3">
          <article className="kg-card p-6">
            <h3 className="text-title font-semibold">Implementação</h3>
            <ul className="mt-4 space-y-4 text-sm">
              {catalog.implementation.map((item) => (
                <li key={item.id}>
                  <p className="font-semibold">
                    {item.label}
                    {pricing && (
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · {item.price.ao === 0 ? "gratuita" : both(item.price)}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground">{item.note}</p>
                </li>
              ))}
            </ul>
          </article>
          <article className="kg-card p-6">
            <h3 className="text-title font-semibold">Migração, formação e consultoria</h3>
            <ul className="divide-border mt-4 divide-y text-sm">
              {catalog.services.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-2">
                  <span>{item.label}</span>
                  {pricing && <span className="text-right tabular-nums">{both(item.price)}</span>}
                </li>
              ))}
            </ul>
          </article>
          <article className="kg-card p-6">
            <h3 className="text-title font-semibold">Recursos opcionais (mensais)</h3>
            <ul className="divide-border mt-4 divide-y text-sm">
              {[...catalog.storage, catalog.testEnvironment].map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-2">
                  <span>{item.label}</span>
                  {pricing && <span className="text-right tabular-nums">{both(item.price)}</span>}
                </li>
              ))}
              {catalog.recurringOnRequest.map((item) => (
                <li key={item} className="flex justify-between gap-4 py-2">
                  <span>{item}</span>
                  {pricing && <span>Sob orçamento</span>}
                </li>
              ))}
            </ul>
          </article>
        </div>

        <div className="mt-8 grid gap-8 xl:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="border-border w-full min-w-md border text-left text-sm">
              <caption className="text-title mb-3 text-left font-semibold">
                Níveis de suporte
              </caption>
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className={th}>
                    Nível
                  </th>
                  <th scope="col" className={th}>
                    Canal proposto
                  </th>
                  <th scope="col" className={th}>
                    Janela proposta
                  </th>
                  {pricing && (
                    <th scope="col" className={th}>
                      Mensal
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {catalog.support.map((level) => (
                  <tr key={level.id}>
                    <th scope="row" className="p-3 font-medium">
                      {level.label}
                    </th>
                    <td className="p-3">{level.channel}</td>
                    <td className="p-3">{level.window}</td>
                    {pricing && <td className="p-3 tabular-nums">{both(level.price)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <table
              className="border-border w-full min-w-md border text-left text-sm"
              data-testid="hcm-sla"
            >
              <caption className="text-title mb-3 text-left font-semibold">
                SLA · metas de resposta inicial
              </caption>
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className={th}>
                    Prioridade
                  </th>
                  <th scope="col" className={th}>
                    Standard
                  </th>
                  <th scope="col" className={th}>
                    Priority
                  </th>
                  <th scope="col" className={th}>
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {catalog.sla.map((row) => (
                  <tr key={row.priority}>
                    <th scope="row" className="p-3 font-medium">
                      {row.priority}
                      <span className="text-muted-foreground block text-xs font-normal">
                        {row.impact}
                      </span>
                    </th>
                    <td className="p-3">{row.standard}</td>
                    <td className="p-3">{row.priorityLevel}</td>
                    <td className="p-3">{row.premium}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <ul className="text-muted-foreground mt-6 grid gap-2 text-sm sm:grid-cols-2">
          <li>{catalog.availabilityTarget}</li>
          {catalog.notices.slice(2).map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      </Section>

      <Section id="arranque" tone="muted" title="Da demonstração ao arranque">
        <ProcessSteps steps={page.steps} />
      </Section>

      <Suspense>
        <ProductMedia product="hcm" />
      </Suspense>

      <Suspense>
        <ReviewsBlock product="hcm" tone="muted" />
      </Suspense>

      <Suspense>
        <ProductFaq area="hcm" name="Kilvora HCM" limit={10} />
      </Suspense>

      <RelatedProducts current="hcm" title="Produtos e serviços relacionados" />

      <Section
        id="contacto"
        tone="inverse"
        title={common.cta.requestProposal}
        intro={page.availability}
      >
        <div className="flex flex-wrap gap-3">
          <LinkButton href={proposalHref} variant="accent">
            {page.cta.proposal}
            <UiIcon name="ne" className="size-4" />
          </LinkButton>
          <LinkButton href={demoHref} variant="inverse">
            {page.cta.demo}
            <UiIcon name="next" className="size-4" />
          </LinkButton>
        </div>
      </Section>
    </>
  );
}
