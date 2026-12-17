import Link from "next/link";

import { partner } from "@/content/partner";
import { partnerB05 } from "@/content/partner-b05";

import { t } from "../../cliente/_lib/text";
import { partnerAdminPaths } from "../../parceiro/_lib/paths";

/** Navegação das secções da gestão comercial de parceiros (consola interna, KG-G3). */
export function PartnerAdminNav() {
  const s = partner.admin.sections;
  const b5 = partnerB05.admin.nav;
  const links = [
    { href: partnerAdminPaths.home, label: t(s.partners) },
    { href: partnerAdminPaths.conflicts, label: t(s.conflicts) },
    { href: partnerAdminPaths.proposals, label: t(s.proposals) },
    { href: partnerAdminPaths.prices, label: t(s.prices) },
    { href: partnerAdminPaths.commissions, label: t(b5.commissions) },
    { href: partnerAdminPaths.library, label: t(b5.library) },
    { href: partnerAdminPaths.demos, label: t(b5.demos) },
    { href: partnerAdminPaths.mfa, label: t(b5.mfa) },
  ];
  return (
    <nav aria-label={t(partner.admin.title)} className="mb-6">
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-primary underline-offset-4 hover:underline">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
