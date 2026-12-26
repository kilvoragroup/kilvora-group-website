import Link from "next/link";

import { contacts, isPublic, mailtoHref, publicWhatsapp } from "@/config/contacts";
import { getNavigation, navActions } from "@/config/navigation";
import { site } from "@/config/site";
import { getContent } from "@/content";

import { BrandWordmark } from "./brand-wordmark";
import { buttonClasses } from "./button";
import { UiIcon } from "./premium-icons";
import { Container } from "./container";

const footerLink = "text-muted-foreground hover:text-gold transition-colors";
const footerHeading = "kg-tag mb-1";

export function SiteFooter() {
  const { main, resources } = getNavigation();
  const { common } = getContent();
  const whatsapp = publicWhatsapp();
  const groups = main.filter((item) => item.children?.length);
  const pagesLinks = main.filter((item) => !item.children?.length);

  return (
    <footer data-surface="navy" data-tone="inverse" className="bg-surface text-foreground">
      <Container className="grid grid-cols-2 gap-x-6 gap-y-10 pt-11 pb-8 md:grid-cols-3 lg:grid-cols-6">
        <div className="col-span-2 md:col-span-3 lg:col-span-2">
          <Link href="/" aria-label={`${site.name} — início`} className="inline-block rounded-sm">
            <BrandWordmark />
          </Link>
          <p className="text-muted-foreground mt-4 max-w-xs text-sm">{site.tagline}</p>
          <Link href={navActions.proposal.href} className={buttonClasses("accent", "sm", "mt-5")}>
            {navActions.proposal.label}
            <UiIcon name="ne" className="size-4" />
          </Link>
        </div>

        {groups.map((group) => (
          <nav key={group.id} aria-labelledby={`rodape-${group.id}`}>
            <h2 id={`rodape-${group.id}`} className={footerHeading}>
              {group.label}
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {group.children?.map((child) => (
                <li key={child.href}>
                  <Link href={child.href} className={footerLink}>
                    {child.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div className="col-span-2 grid gap-10 sm:grid-cols-3 md:col-span-3 lg:col-span-2 lg:grid-cols-2">
          <nav aria-labelledby="rodape-empresa">
            <h2 id="rodape-empresa" className={footerHeading}>
              {common.footer.company}
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {pagesLinks.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className={footerLink}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-labelledby="rodape-apoio">
            <h2 id="rodape-apoio" className={footerHeading}>
              Apoio
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {resources.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={footerLink}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <h2 className={footerHeading}>{common.footer.contact}</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {isPublic(contacts.email) && (
                <li>
                  <a href={mailtoHref()} className={`${footerLink} break-all`}>
                    {contacts.email.value}
                  </a>
                </li>
              )}
              {whatsapp && (
                <li>
                  <a
                    href={whatsapp.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={footerLink}
                  >
                    WhatsApp {whatsapp.label}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>
      </Container>
      <Container>
        <div className="border-foreground/20 text-muted-foreground flex flex-col gap-2 border-t py-5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {common.footer.rights}</p>
          <a href="#conteudo" className="hover:text-gold inline-flex items-center gap-3">
            Voltar ao topo
            <UiIcon name="ne" className="size-4 -rotate-45" />
          </a>
        </div>
      </Container>
    </footer>
  );
}
