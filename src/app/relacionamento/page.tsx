import { LinkButton } from "@/components/button";
import { Hero } from "@/components/hero";
import { ProcessSteps } from "@/components/process-steps";
import { Section } from "@/components/section";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { resolve, type Text } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { pageMetadata } from "@/lib/metadata";

const t = (value: Text) => resolve(value, site.locale) as string;

export const metadata = pageMetadata({
  title: "Reclamações, sugestões e elogios",
  description: t(webPremium.relationship.intro),
  path: "/relacionamento",
});

/**
 * Canal de relacionamento (DP-WEB). O registo exige conta MY KILVORA (protocolo, privacidade e
 * protecção contra abuso; sem escrita anónima — C9/F2). Sem conta: canais oficiais de contacto.
 */
export default function RelationshipPage() {
  const r = webPremium.relationship;
  const portal = isPortalEnabled();
  return (
    <>
      <Hero eyebrow={r.eyebrow} title={t(r.title)} description={t(r.intro)} />
      <Section id="como-funciona" title="Como funciona">
        <ProcessSteps steps={r.steps.map((s) => ({ title: t(s.title), text: t(s.text) }))} />
      </Section>
      <Section id="privacidade" tone="muted" title="Privacidade">
        <div className="grid max-w-prose gap-3">
          <p>{t(r.privacy)}</p>
          <p className="text-muted-foreground text-sm">{t(r.attachments)}</p>
        </div>
      </Section>
      <Section id="registar" tone="inverse" title={portal ? t(r.cta) : r.contacts}>
        <p className="text-inverse-muted mb-6 max-w-prose">
          {portal ? t(r.noAccount) : t(r.portalOff)}
        </p>
        <div className="flex flex-wrap gap-3">
          {portal && (
            <LinkButton href="/cliente/relacionamento" variant="accent" size="lg">
              {t(r.cta)}
            </LinkButton>
          )}
          <LinkButton href="/contactos" variant="inverse" size="lg">
            {r.contacts}
          </LinkButton>
        </div>
      </Section>
    </>
  );
}
