import Link from "next/link";

import { getNavigation } from "@/config/navigation";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { getContent } from "@/content";

import { AccountLink } from "./account-link";
import { BrandWordmark } from "./brand-wordmark";
import { buttonClasses } from "./button";
import { Container } from "./container";
import { MegaMenu } from "./mega-menu";
import { getHeaderAccount } from "./header-account";
import { MobileNav } from "./mobile-nav";
import { UiIcon } from "./premium-icons";
import { ThemeSwitch, ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  // Decidido no servidor (fixado no build): o interruptor não entra no bundle do navegador.
  const { main, actions } = getNavigation(site.locale, { portalEnabled: isPortalEnabled() });
  const { common } = getContent();
  // Mesma leitura por pedido nas duas vistas; P1 desligado não consulta a sessão.
  const account = actions.signIn.available ? getHeaderAccount() : undefined;

  // Sem backdrop-filter no cabeçalho: criaria um bloco de contenção que anula o
  // `position: fixed` do painel do menu móvel (defeito W2-C).
  return (
    <header
      data-surface="navy"
      data-tone="inverse"
      className="border-foreground/10 bg-surface text-foreground sticky top-0 z-40 border-b"
    >
      <Container className="h-header lg:h-header-lg flex items-center justify-between gap-4">
        <Link href="/" aria-label={`${site.name} — início`} className="shrink-0 rounded-sm">
          <BrandWordmark />
        </Link>

        <div data-public-only className="contents">
          <MegaMenu items={main} label={common.mainNavigation} overviewLabel={common.overview} />
        </div>

        <div className="flex items-center gap-2 xl:gap-4">
          <div data-public-only className="contents">
            <ThemeSwitch labels={common.theme} className="max-sm:hidden" />
          </div>
          <span data-workspace-visible className="hidden">
            <ThemeToggle labels={common.theme} />
          </span>
          <div data-public-only className="contents">
            {account ? (
              <AccountLink
                account={account}
                className="hover:text-gold [&_svg]:text-gold inline-flex items-center gap-2 text-sm font-bold max-xl:hidden"
              />
            ) : (
              <p className="text-muted-foreground hidden items-center gap-2 text-sm whitespace-nowrap xl:flex">
                <UiIcon name="user" className="text-gold size-4" />
                <span className="text-foreground font-bold">{actions.signIn.label}</span>
                <span className="border-border rounded-full border px-2 py-0.5 text-xs">
                  {common.soon}
                </span>
                <span className="sr-only">{common.clientAreaSoon}</span>
              </p>
            )}
            <Link
              href={actions.proposal.href}
              className={buttonClasses("accent", "sm", "max-sm:hidden")}
            >
              {actions.proposal.label}
              <UiIcon name="ne" className="size-4" />
            </Link>
            <MobileNav
              items={main}
              proposalHref={actions.proposal.href}
              account={account}
              themeToggle={<ThemeToggle labels={common.theme} />}
              labels={{
                navigation: common.mainNavigation,
                open: common.openMenu,
                close: common.closeMenu,
                overview: common.overview,
                signIn: actions.signIn.label,
                soon: common.soon,
                signInHint: common.clientAreaSoon,
                proposal: actions.proposal.label,
              }}
            />
          </div>
        </div>
      </Container>
    </header>
  );
}
