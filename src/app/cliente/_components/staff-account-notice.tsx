import Link from "next/link";

import { buttonClasses } from "@/components/button";
import { portalClient } from "@/content/portal-client";
import { consolePaths } from "@/lib/portal/dal";

import { signOutAction } from "../actions";
import { t } from "../_lib/text";

/**
 * UX-PREMIUM.R1 — Orientação para uma conta interna activa que abre a ENTRADA de MY KILVORA ou do
 * Partner Portal. Não lê nem mostra dados protegidos: só encaminha para a consola (que volta a
 * exigir papel e `aal2`) ou para terminar a sessão e entrar com outra conta.
 */
export function StaffAccountNotice() {
  const s = portalClient.staffAccount;
  return (
    <section
      aria-labelledby="conta-interna-titulo"
      data-testid="conta-interna"
      className="border-border bg-elevated shadow-card grid max-w-3xl gap-4 rounded-xl border p-6"
    >
      <h2 id="conta-interna-titulo" className="text-lg font-semibold">
        {t(s.title)}
      </h2>
      <p className="text-muted-foreground text-sm">{t(s.body)}</p>
      <p className="text-muted-foreground text-sm">{t(s.hint)}</p>
      <div className="flex flex-wrap gap-3">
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
  );
}
