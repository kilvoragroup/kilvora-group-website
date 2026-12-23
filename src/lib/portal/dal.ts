import "server-only";

import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { clientRoutes } from "@/config/navigation";
import {
  type AccessDecision,
  ALL_STAFF_ROLES,
  decideClientAccess,
  isStaffAtClientEntry,
  decideStaffAccess,
} from "@/domain/portal/access";
import {
  type PortalSession,
  type StaffRole,
  type Viewer,
  toAal,
  toPortalLocale,
} from "@/domain/portal/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { PROFILE_VIEWER_COLUMNS, USER_ROLE_ACTIVE_COLUMNS } from "./columns";

/**
 * Camada de acesso a dados (DAL) do portal: o ponto de verificação de autorização de cada
 * página e Server Action (portão S2). O proxy nunca substitui esta verificação.
 *
 * - Usa só o cliente de servidor com a sessão do utilizador e a chave publishable: todas as
 *   leituras passam pela RLS da M3. Nenhum acesso privilegiado.
 * - A sessão vem de `auth.getClaims()` (JWT verificado), nunca de `getSession()`.
 * - Os papéis vêm de `public.user_roles` (sem `revoked_at`), nunca de `user_metadata` nem de
 *   `app_metadata`.
 * - `cache()` do React: no máximo uma leitura por pedido; nada é partilhado entre pedidos.
 *   Quem chama tem de estar atrás de `<Suspense>` e fora de `use cache` (lê cookies).
 */

/** Erro de leitura da base (rede, PostgREST). Não contém detalhes da base. */
export class PortalDataError extends Error {
  constructor() {
    super("Não foi possível verificar o acesso ao portal.");
    this.name = "PortalDataError";
  }
}

const getClient = cache(createSupabaseServerClient);

/** Sessão verificada, ou `null` sem sessão válida. */
export const getSession = cache(async (): Promise<PortalSession | null> => {
  const supabase = await getClient();
  let result: Awaited<ReturnType<typeof supabase.auth.getClaims>>;
  try {
    result = await supabase.auth.getClaims();
  } catch {
    return null;
  }
  const claims = result.data?.claims;
  if (result.error || !claims || typeof claims.sub !== "string" || claims.sub === "") return null;
  return { userId: claims.sub, aal: toAal(claims.aal) };
});

/**
 * Utilizador autenticado com perfil e papéis activos, ou `null` sem sessão ou sem perfil
 * visível. Lança `PortalDataError` se a base não responder (falha fechada: nunca concede acesso).
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getSession();
  if (!session) return null;

  const supabase = await getClient();
  const [profileResult, rolesResult] = await Promise.all([
    supabase.from("profiles").select(PROFILE_VIEWER_COLUMNS).eq("id", session.userId).maybeSingle(),
    supabase
      .from("user_roles")
      .select(USER_ROLE_ACTIVE_COLUMNS)
      .eq("user_id", session.userId)
      .is("revoked_at", null),
  ]);

  if (profileResult.error || rolesResult.error) throw new PortalDataError();
  const profile = profileResult.data;
  if (!profile) return null;

  const roles = (rolesResult.data ?? [])
    .map((row) => row.role)
    .filter((role): role is StaffRole => ALL_STAFF_ROLES.includes(role));

  return {
    session,
    profile: {
      id: profile.id,
      kind: profile.kind,
      status: profile.status,
      fullName: profile.full_name,
      locale: toPortalLocale(profile.locale),
    },
    roles: [...new Set(roles)],
  };
});

export async function checkClientAccess(): Promise<{
  viewer: Viewer | null;
  decision: AccessDecision;
}> {
  const viewer = await getViewer();
  return { viewer, decision: decideClientAccess(viewer) };
}

export async function checkStaffAccess(
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES,
): Promise<{ viewer: Viewer | null; decision: AccessDecision }> {
  const viewer = await getViewer();
  return { viewer, decision: decideStaffAccess(viewer, allowedRoles) };
}

/**
 * Sem sessão → entrada. Qualquer outra recusa → «não encontrado» neutro, para não revelar que a
 * zona ou o recurso existe. Quem precisar de distinguir `mfa_required` (consola, A4) usa
 * `checkStaffAccess`.
 */
function enforce(
  result: { viewer: Viewer | null; decision: AccessDecision },
  returnTo?: string,
): Viewer {
  if (result.decision.allowed && result.viewer) return result.viewer;
  if (!result.decision.allowed && result.decision.reason === "unauthenticated") {
    redirect(
      returnTo
        ? `${clientRoutes.signIn}?next=${encodeURIComponent(returnTo)}`
        : clientRoutes.signIn,
    );
  }
  notFound();
}

/**
 * Exige um cliente activo. `returnTo` (caminho interno) devolve o visitante ao mesmo ecrã após
 * entrar; a página de entrada volta a sanear o destino com `safeNext()`.
 */
export async function requireClient(returnTo?: string): Promise<Viewer> {
  return enforce(await checkClientAccess(), returnTo);
}

/**
 * UX-PREMIUM.R1 — Variante de `requireClient` exclusiva das páginas de ENTRADA (`/cliente`,
 * `/parceiro`): devolve `"staff_account"` a uma conta interna activa, para a página mostrar a
 * orientação para a consola. Nenhum dado protegido é lido nesse caso.
 */
export async function requireClientEntry(returnTo?: string): Promise<Viewer | "staff_account"> {
  const result = await checkClientAccess();
  if (isStaffAtClientEntry(result.viewer, result.decision)) return "staff_account";
  return enforce(result, returnTo);
}

/** Caminhos da consola interna (A4). */
export const consolePaths = { home: "/interno", mfa: "/interno/mfa" } as const;

/**
 * Exige staff para a consola (A4, portão S7): sem sessão → entrada (com regresso à consola);
 * staff sem `aal2` → verificação TOTP; qualquer outra recusa → «não encontrado» neutro.
 */
export async function requireConsoleStaff(
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES,
): Promise<Viewer> {
  const { viewer, decision } = await checkStaffAccess(allowedRoles);
  if (decision.allowed && viewer) return viewer;
  if (!decision.allowed && decision.reason === "unauthenticated") {
    redirect(`${clientRoutes.signIn}?next=${encodeURIComponent(consolePaths.home)}`);
  }
  if (!decision.allowed && decision.reason === "mfa_required") redirect(consolePaths.mfa);
  notFound();
}

/**
 * Página de verificação TOTP: só para staff a quem falta apenas o `aal2`. Com `aal2` → consola;
 * sem sessão → entrada; quem não é staff → «não encontrado».
 */
export async function requireStaffPendingMfa(): Promise<Viewer> {
  const { viewer, decision } = await checkStaffAccess();
  if (decision.allowed) redirect(consolePaths.home);
  if (decision.reason === "unauthenticated") {
    redirect(`${clientRoutes.signIn}?next=${encodeURIComponent(consolePaths.mfa)}`);
  }
  if (decision.reason === "mfa_required" && viewer) return viewer;
  notFound();
}

/** Exige staff `interno`, activo, com um dos papéis indicados e `aal2`. */
export async function requireStaff(
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES,
): Promise<Viewer> {
  return enforce(await checkStaffAccess(allowedRoles));
}
