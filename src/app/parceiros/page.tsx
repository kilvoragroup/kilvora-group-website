import { LinkButton } from "@/components/button";
import { Hero } from "@/components/hero";
import { ProcessSteps } from "@/components/process-steps";
import { Section } from "@/components/section";
import { contacts, isPublic, mailtoHref } from "@/config/contacts";
import { clientRoutes } from "@/config/navigation";
import { isPortalEnabled } from "@/config/portal";
import { getContent } from "@/content";
import { pageMetadata } from "@/lib/metadata";

const { partnerProgram: program } = getContent();

export const metadata = pageMetadata({
  title: "Programa de parceiros",
  description: program.intro,
  path: "/parceiros",
});

/**
 * Programa público de parceiros (WC-PARTNER): benefícios, adesão e acesso ao portal.
 * Sem percentagens, margens nem condições financeiras (informação reservada ao Partner Portal).
 */
export default function PartnersProgramPage() {
  const { partnerProgram: p } = getContent();
  const portal = isPortalEnabled();
  const contactHref = isPublic(contacts.email) ? mailtoHref(p.emailSubject) : "/contactos";

  return (
    <>
      <Hero
        eyebrow={p.eyebrow}
        title={p.title}
        description={p.intro}
        actions={
          <div className="flex flex-wrap gap-3">
            <LinkButton
              href={portal ? clientRoutes.signUp : contactHref}
              variant="accent"
              size="lg"
            >
              {portal ? p.cta.apply : p.cta.contact}
            </LinkButton>
            {portal && (
              <LinkButton href="/parceiro" variant="inverse" size="lg">
                {p.cta.portal}
              </LinkButton>
            )}
          </div>
        }
      />

      <Section id="beneficios" title={p.benefitsTitle} status={p.status}>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="parceiros-beneficios">
          {p.benefits.map((benefit) => (
            <li key={benefit.title} className="border-border rounded-xl border p-6">
              <span aria-hidden="true" className="bg-highlight mb-4 block h-0.5 w-8" />
              <h3 className="text-title font-semibold">{benefit.title}</h3>
              <p className="text-muted-foreground mt-2">{benefit.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="adesao" tone="muted" title={p.stepsTitle}>
        <ProcessSteps steps={p.steps} />
        <p
          role="note"
          className="border-border bg-background mt-8 max-w-3xl rounded-lg border p-4 text-sm"
          data-testid="parceiros-condicoes-reservadas"
        >
          {p.conditions}
        </p>
      </Section>

      <Section
        id="contacto"
        tone="inverse"
        title={p.cta.contact}
        intro={portal ? undefined : p.cta.portalUnavailable}
      >
        <div className="flex flex-wrap gap-3">
          {portal && (
            <LinkButton href="/parceiro" variant="accent" size="lg">
              {p.cta.portal}
            </LinkButton>
          )}
          <LinkButton href={contactHref} variant={portal ? "inverse" : "accent"} size="lg">
            {p.cta.contact}
          </LinkButton>
        </div>
      </Section>
    </>
  );
}
