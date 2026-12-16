import Link from "next/link";

import { portalAuth } from "@/content/portal-auth";
import { myKilvora } from "@/content/my-kilvora";
import type { OrganizationContext } from "@/services/portal/active-organization";

import { selectOrganizationAction } from "../my-kilvora-actions";
import { portalPaths } from "../_lib/paths";
import { t } from "../_lib/text";
import { ActionForm } from "./action-form";

/**
 * Barra da organização activa (D-2). O selector só lista as associações ACTIVAS devolvidas pela
 * base; a escolha volta a ser validada no servidor (`selectOrganizationAction`).
 */
export function OrganizationBar({ context }: { context: OrganizationContext }) {
  const s = myKilvora.switcher;
  const { organizations, active } = context;

  if (!active) {
    return (
      <div className="border-warning bg-warning/15 grid gap-2 rounded-xl border p-4 text-sm">
        <p>{t(s.none)}</p>
        <Link
          href={portalPaths.organization}
          className="text-primary font-semibold underline-offset-4 hover:underline"
        >
          {t(myKilvora.common.goToOrganization)}
        </Link>
      </div>
    );
  }

  const label = (role: keyof typeof s.role) => t(s.role[role]);

  return (
    <div className="border-border bg-muted/40 flex flex-wrap items-end justify-between gap-4 rounded-xl border p-4">
      <div className="grid gap-0.5">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          {t(s.label)}
        </p>
        <p className="font-semibold">
          {active.name}{" "}
          <span className="text-muted-foreground text-sm">({label(active.role)})</span>
        </p>
      </div>
      {organizations.length > 1 && (
        <ActionForm
          id="organizacao-activa"
          inline
          variant="outline"
          action={selectOrganizationAction}
          submit={t(s.submit)}
          sending={t(portalAuth.common.sending)}
          fields={[
            {
              kind: "select",
              name: "accountId",
              label: t(s.label),
              defaultValue: active.id,
              options: organizations.map((org) => ({
                value: org.id,
                label: `${org.name} (${label(org.role)})`,
              })),
            },
          ]}
        />
      )}
    </div>
  );
}
