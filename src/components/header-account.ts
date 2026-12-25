import "server-only";

import { portalPaths } from "@/app/cliente/_lib/paths";
import { navActions } from "@/config/navigation";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { portalStaff } from "@/content/portal-staff";
import { resolve } from "@/content/types";
import { decideClientAccess, decideStaffAccess } from "@/domain/portal/access";
import { consolePaths, getViewer, PortalDataError } from "@/lib/portal/dal";

import type { AccountTarget } from "./account-link";

/**
 * Apenas orientação: o destino volta a verificar o acesso e a exigir MFA.
 * Nunca enviar o Viewer para o menu móvel nem guardar o resultado entre pedidos.
 */
export async function getHeaderAccount(): Promise<AccountTarget> {
  const { href, label } = navActions.signIn;
  const signIn = { href, label };
  const viewer = await getViewer().catch((error: unknown) => {
    if (error instanceof PortalDataError) return null;
    throw error;
  });
  if (!viewer) return signIn;
  if (decideClientAccess(viewer).allowed) {
    return { href: portalPaths.home, label: myKilvora.brand };
  }
  const staff = decideStaffAccess(viewer);
  if (staff.allowed || staff.reason === "mfa_required") {
    return { href: consolePaths.home, label: resolve(portalStaff.nav.label, site.locale) };
  }
  return signIn;
}
