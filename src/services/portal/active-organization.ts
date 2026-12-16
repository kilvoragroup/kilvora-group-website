import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import {
  ACTIVE_ORG_COOKIE,
  type Organization,
  chooseActiveOrganization,
} from "@/domain/portal/my-kilvora";

import type { Outcome } from "./client-portal";
import { listMyOrganizations } from "./my-kilvora";
import { ok } from "./outcome";

/**
 * Organização activa do cliente (D-2), resolvida SEMPRE no servidor:
 * associações activas lidas da base (`my_organizations`) + preferência do cookie `kg-org`.
 * O cookie nunca autoriza nada: um valor forjado, de outra pessoa ou de uma associação revogada
 * é ignorado e cada RPC volta a validar a associação. `cache()`: uma leitura por pedido.
 * Quem chama verificou o cliente na DAL e está atrás de `<Suspense>` (lê cookies).
 */
export type OrganizationContext = {
  readonly organizations: readonly Organization[];
  readonly active: Organization | null;
};

export const getActiveOrganization = cache(async (): Promise<Outcome<OrganizationContext>> => {
  const result = await listMyOrganizations();
  if (!result.ok) return result;
  const store = await cookies();
  const preferred = store.get(ACTIVE_ORG_COOKIE)?.value ?? null;
  return ok({
    organizations: result.value,
    active: chooseActiveOrganization(result.value, preferred),
  });
});

/** Opções do cookie: httpOnly, só para a área do cliente, `Secure` fora do loopback HTTP. */
export function activeOrganizationCookie(secure: boolean) {
  return {
    name: ACTIVE_ORG_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/cliente",
    maxAge: 60 * 60 * 24 * 180,
  };
}
