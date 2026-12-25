import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";

/**
 * Cliente Supabase SEM sessão (papel `anon`) para leituras públicas de conteúdo publicado no
 * servidor (WEB-PREMIUM-02). Não lê nem escreve cookies, por isso pode ser usado dentro de
 * `"use cache"`. Só chave publishable. Sem a M11 a base recusa (42501) e os serviços
 * devolvem conteúdo vazio. C9-R aprovada (M11): só as 4 leituras `web_public_*` e a contagem
 * `web_track_campaign` são executáveis por `anon`; ver `src/config/web-content.ts`.
 */
export function createSupabasePublicClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
