/**
 * Preparação do E2E ALOJADO consolidado (G1.H) — Supabase de HOMOLOGAÇÃO apenas.
 *
 * Cria 3 clientes SINTÉTICOS (`e2e-<execução>-<rótulo>@e2e.example.test`) pela API de
 * administração do Auth, já confirmados (sem SMTP). Nunca cria pessoal nem usa o arranque D13
 * (irreversível por desenho: `system_bootstrap` é imutável). Nunca cria pedidos (eventos e
 * mensagens são imutáveis e impediriam a limpeza).
 *
 * A chave secreta (`SUPABASE_SECRET_KEY`, temporária) só existe neste processo, em memória;
 * nunca é escrita, registada nem passada aos testes. O ficheiro de fixtures (fora do
 * repositório) contém só a chave publishable e credenciais sintéticas.
 *
 *   E2E_PORTAL_RUN=1 E2E_HOSTED_FIXTURES=<ficheiro fora do repo> node e2e-portal-hosted/prepare.ts
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

export const HOSTED_REF = "kxuxsmsqlbjpiccugquq";
export const HOSTED_API_URL = `https://${HOSTED_REF}.supabase.co`;
export const PREVIEW_URL =
  "https://kilvora-group-website-git-homologacao-adminkilvoragroup-2923.vercel.app";
export const SYNTHETIC_EMAIL = /^e2e-[a-z0-9]+-[a-z0-9]+@e2e\.example\.test$/;

function fail(message: string): never {
  throw new Error(`Preparação alojada: ${message}`);
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) fail(`variável ${name} em falta.`);
  return value;
}

async function admin(path: string, secret: string, init: { method: string; body?: unknown }) {
  const response = await fetch(`${HOSTED_API_URL}/auth/v1${path}`, {
    method: init.method,
    headers: {
      apikey: secret,
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) fail(`${init.method} ${path} → ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

async function main() {
  if (process.env.E2E_PORTAL_RUN !== "1") fail("exige E2E_PORTAL_RUN=1 (autorização expressa).");
  const secret = env("SUPABASE_SECRET_KEY");
  const publishableKey = env("E2E_HOSTED_PUBLISHABLE_KEY");
  const fixturesFile = env("E2E_HOSTED_FIXTURES");
  if (!/^sb_secret_/.test(secret)) fail("chave secreta com formato inesperado.");
  if (!/^sb_publishable_/.test(publishableKey)) fail("só a chave publishable vai para os testes.");

  // Linha de base: utilizadores não sintéticos (preservados e verificados na limpeza).
  const listed = await admin("/admin/users?per_page=1000", secret, { method: "GET" });
  const users = (listed.users as { id: string; email?: string }[]) ?? [];
  const preserved = users.filter((u) => !SYNTHETIC_EMAIL.test((u.email ?? "").toLowerCase()));

  const runId = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const created: Record<string, unknown> = {};
  for (const label of ["ha", "hb", "hc"]) {
    const user = {
      label,
      email: `e2e-${runId}-${label}@e2e.example.test`,
      fullName: `E2E Teste ${label.toUpperCase()}`,
      company: `E2E Empresa ${label.toUpperCase()} ${runId}`,
      password: `Kg1a${randomBytes(18).toString("base64url")}`,
    };
    const result = await admin("/admin/users", secret, {
      method: "POST",
      body: {
        email: user.email,
        password: user.password,
        email_confirm: true,
        user_metadata: { full_name: user.fullName, company: user.company, locale: "pt-AO" },
      },
    });
    created[label] = { ...user, userId: String(result.id ?? "") };
  }

  writeFileSync(
    fixturesFile,
    JSON.stringify(
      {
        runId,
        apiUrl: HOSTED_API_URL,
        previewUrl: PREVIEW_URL,
        publishableKey,
        preservedUserIds: preserved.map((u) => u.id),
        users: created,
      },
      null,
      2,
    ),
  );
  console.log(
    `[Preparação alojada] execução ${runId}: 3 clientes sintéticos; ${preserved.length} utilizador(es) não sintético(s) preservado(s).`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Preparação alojada: erro.");
  process.exit(1);
});
