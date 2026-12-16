import "server-only";

import { mapPortalError } from "@/domain/portal/errors";
import type { FieldIssues } from "@/domain/portal/tickets";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { Outcome } from "./client-portal";

/**
 * Utilitários comuns dos serviços MY KILVORA (KG-G1): o mesmo contrato `Outcome` da A3/A5.
 * Sucesso só depois da resposta da base; erros sempre traduzidos por `mapPortalError`.
 */

export type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const fail = <T>(error: unknown, issues?: FieldIssues): Outcome<T> => ({
  ok: false,
  error: mapPortalError(error),
  ...(issues ? { issues } : {}),
});

export const invalid = <T>(issues: FieldIssues): Outcome<T> => fail({ code: "22023" }, issues);

export const UNAVAILABLE = new TypeError("unavailable");

/**
 * Argumento SQL obrigatório que aceita NULL (p. ex. `p_team_id` sem equipa, `p_note` vazia).
 * O gerador de tipos da CLI Supabase não modela argumentos anuláveis e tipa-os como `string`;
 * a RPC valida o NULL do lado da base. Usar só nesses argumentos, nunca para silenciar tipos.
 */
export const nullableArg = <T>(value: T | null): T => value as T;

/** Interruptor do portal + cliente de servidor com a sessão do utilizador (chave publishable). */
export async function openClient(): Promise<ServerClient | null> {
  try {
    assertPortalEnabled();
    return await createSupabaseServerClient();
  } catch {
    return null;
  }
}
