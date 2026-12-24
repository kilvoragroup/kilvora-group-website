import Link from "next/link";

import { buttonClasses } from "@/components/button";
import { Container } from "@/components/container";
import { portalClient } from "@/content/portal-client";
import { consolePaths } from "@/lib/portal/dal";

import { signOutAction } from "../actions";
import { t } from "../_lib/text";
import { Loading } from "./auth-shell";

/**
 * UX-PREMIUM.R1/R2 — Página de orientação para uma conta interna activa que abre a ENTRADA de MY
 * KILVORA ou do Partner Portal. Página própria, SEM o enquadramento do portal (navegação lateral,
 * títulos e menus de cliente/parceiro ficam ocultos). Não lê nem mostra dados protegidos: só
 * encaminha para a consola (que volta a exigir papel e `aal2`) ou para terminar a sessão.
 */
export function StaffAccountNotice() {
  const s = portalClient.staffAccount;
  return (
    <Container className="py-section">
      <section
        aria-labelledby="conta-interna-titulo"
        data-testid="conta-interna"
        className="border-border bg-elevated shadow-raised mx-auto grid max-w-2xl gap-5 rounded-2xl border p-8"
      >
        <p className="text-muted-foreground text-sm font-semibold tracking-wider uppercase">
          {t(s.eyebrow)}
        </p>
        <h1 id="conta-interna-titulo" className="text-heading font-semibold">
          {t(s.title)}
        </h1>
        <p className="text-muted-foreground">{t(s.body)}</p>
        <p className="text-muted-foreground">{t(s.hint)}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href={consolePaths.home} className={buttonClasses("primary", "md")}>
            {t(s.console)}
          </Link>
          <form action={signOutAction}>
            <button type="submit" className={buttonClasses("outline", "md")}>
              {t(portalClient.nav.signOut)}
            </button>
          </form>
        </div>
      </section>
    </Container>
  );
}

/** Espera neutra das entradas dos portais: nenhum menu é mostrado antes de o perfil ser conhecido. */
export function EntryLoading() {
  return (
    <Container className="py-section">
      <Loading />
    </Container>
  );
}
