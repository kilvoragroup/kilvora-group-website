import { existsSync, readFileSync } from "node:fs";

import type { Browser, BrowserContext } from "@playwright/test";

/**
 * Suporte do E2E ALOJADO (G1.H). Só a chave publishable e credenciais sintéticas.
 * O segredo de bypass do Preview vem do ambiente e é acrescentado só a pedidos para o Preview.
 */
export type HostedUser = {
  readonly label: string;
  readonly email: string;
  readonly fullName: string;
  readonly company: string;
  readonly password: string;
  readonly userId: string;
};

export type HostedFixtures = {
  readonly runId: string;
  readonly apiUrl: string;
  readonly previewUrl: string;
  readonly publishableKey: string;
  readonly preservedUserIds: string[];
  readonly users: Record<"ha" | "hb" | "hc", HostedUser>;
};

export function loadHostedFixtures(): HostedFixtures {
  if (process.env.E2E_PORTAL_RUN !== "1") throw new Error("E2E alojado: exige E2E_PORTAL_RUN=1.");
  const file = process.env.E2E_HOSTED_FIXTURES;
  if (!file || !existsSync(file)) throw new Error("E2E alojado: fixtures em falta.");
  const fx = JSON.parse(readFileSync(file, "utf8")) as HostedFixtures;
  if (fx.apiUrl !== "https://kxuxsmsqlbjpiccugquq.supabase.co") {
    throw new Error("E2E alojado: só o Supabase de homologação.");
  }
  if (!/^sb_publishable_/.test(fx.publishableKey)) {
    throw new Error("E2E alojado: só a chave publishable é aceite.");
  }
  return fx;
}

function bypassSecret(): string {
  const value = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (!value) throw new Error("E2E alojado: segredo de bypass do Preview em falta.");
  return value;
}

/** Contexto novo cujo tráfego para o Preview leva o bypass (e só esse tráfego). */
export async function previewContext(
  browser: Browser,
  fx: HostedFixtures,
): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: fx.previewUrl });
  const secret = bypassSecret();
  await context.route(`${fx.previewUrl}/**`, (route) =>
    route.continue({
      headers: { ...route.request().headers(), "x-vercel-protection-bypass": secret },
    }),
  );
  return context;
}

export async function previewFetch(fx: HostedFixtures, path: string, init: RequestInit = {}) {
  return fetch(`${fx.previewUrl}${path}`, {
    redirect: "manual",
    ...init,
    headers: { ...(init.headers ?? {}), "x-vercel-protection-bypass": bypassSecret() },
  });
}

export async function api(
  fx: HostedFixtures,
  path: string,
  init: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${fx.apiUrl}${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: fx.publishableKey,
      authorization: `Bearer ${init.token ?? fx.publishableKey}`,
      "content-type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // texto simples
  }
  return { status: response.status, body };
}

export async function passwordToken(fx: HostedFixtures, user: HostedUser): Promise<string> {
  const result = await api(fx, "/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email: user.email, password: user.password },
  });
  const token = (result.body as { access_token?: string }).access_token;
  if (!token) throw new Error(`E2E alojado: entrada falhou (${result.status}).`);
  return token;
}
