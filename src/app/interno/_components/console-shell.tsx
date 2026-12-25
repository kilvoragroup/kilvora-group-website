import type { ReactNode } from "react";

import { buttonClasses } from "@/components/button";
import { WorkspaceShell } from "@/components/workspace-shell";
import { commercialHcm } from "@/content/commercial-hcm";
import { partner } from "@/content/partner";
import { portalStaff, portalStaffStatus } from "@/content/portal-staff";
import { support } from "@/content/support";
import { consolePaths } from "@/lib/portal/dal";

import { signOutAction } from "../../cliente/actions";
import { t } from "../../cliente/_lib/text";
import { partnerAdminPaths } from "../../parceiro/_lib/paths";
import { commercialPaths, supportPaths, webAdminPaths } from "../_lib/paths";

/**
 * Enquadramento da consola interna (A4). Componente de servidor SEM leitura de sessão: cada
 * página verifica o staff na DAL dentro do seu `<Suspense>`. `nav = false` na verificação TOTP.
 */
export function ConsoleShell({
  title,
  intro,
  nav = true,
  children,
}: {
  title: string;
  intro?: string;
  nav?: boolean;
  children: ReactNode;
}) {
  const s = portalStaff.nav;
  const links = nav
    ? [
        { href: consolePaths.home, label: t(s.tickets) },
        { href: supportPaths.queue, label: t(support.agent.nav) },
        { href: partnerAdminPaths.home, label: t(partner.admin.nav) },
        { href: commercialPaths.home, label: t(commercialHcm.console.nav) },
        { href: webAdminPaths.home, label: "Conteúdos" },
        { href: webAdminPaths.relationship, label: "Relacionamento" },
      ]
    : [];
  return (
    <WorkspaceShell
      headingId="consola-titulo"
      brand={t(s.label)}
      navLabel={t(s.label)}
      links={links}
      title={title}
      intro={intro}
      provisional={portalStaffStatus === "provisorio"}
      signOut={
        // Saída só por POST (Server Action da A2).
        <form action={signOutAction}>
          <button type="submit" className={buttonClasses("outline", "sm")}>
            {t(s.signOut)}
          </button>
        </form>
      }
    >
      {children}
    </WorkspaceShell>
  );
}
