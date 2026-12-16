/**
 * Preparação do PESSOAL SINTÉTICO do E2E alojado A4/A5 (G1.H.FINAL) — homologação apenas.
 *
 * Prefixo do e-mail: `E2E_HOSTED_PREFIX` (por omissão `g1hf`; o G2.H usa `g2h`).
 * Pré-condição: o e-mail já foi provisionado na consola (`admin_provision_staff`). O convite pela
 * API do Auth faz o perfil ser classificado `interno` (F2). A palavra-passe é sintética e
 * aleatória; com `--totp`, o factor é inscrito e verificado pela própria sessão (publishable).
 *
 * A chave secreta (`SUPABASE_SECRET_KEY`, temporária) só existe neste processo; nunca é escrita.
 * O ficheiro de fixtures (fora do repositório) guarda só credenciais sintéticas.
 *
 *   E2E_PORTAL_RUN=1 E2E_HOSTED_STAFF=<ficheiro> E2E_HOSTED_PUBLISHABLE_KEY=<publishable> \
 *     node e2e-portal-hosted/prepare-staff.ts --label ta --totp
 */
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const API_URL = "https://kxuxsmsqlbjpiccugquq.supabase.co";
const SYNTHETIC = /^e2e-[a-z0-9]+-[a-z0-9]+@e2e\.example\.test$/;

function fail(message: string): never {
  throw new Error(`Preparação do pessoal: ${message}`);
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) fail(`variável ${name} em falta.`);
  return value;
}

function base32(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) fail("segredo TOTP inválido.");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret: string): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)));
  const hmac = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function call(path: string, method: string, key: string, bearer = key, body?: unknown) {
  const response = await fetch(`${API_URL}/auth/v1${path}`, {
    method,
    headers: { apikey: key, authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  if (!response.ok) fail(`${method} ${path} → ${response.status} ${String(json.error_code ?? "")}`);
  return json;
}

async function main() {
  if (process.env.E2E_PORTAL_RUN !== "1") fail("exige E2E_PORTAL_RUN=1.");
  const secret = env("SUPABASE_SECRET_KEY");
  const publishable = env("E2E_HOSTED_PUBLISHABLE_KEY");
  const file = env("E2E_HOSTED_STAFF");
  const index = process.argv.indexOf("--label");
  const label = index >= 0 ? process.argv[index + 1] : "";
  if (!/^[a-z0-9]+$/.test(label ?? "")) fail("indicar --label <rótulo>.");
  const prefix = process.env.E2E_HOSTED_PREFIX ?? "g1hf";
  if (!/^[a-z0-9]+$/.test(prefix)) fail("prefixo inválido.");
  const email = `e2e-${prefix}-${label}@e2e.example.test`;
  if (!SYNTHETIC.test(email)) fail("e-mail fora do padrão sintético.");

  const all = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>)
    : {};
  const password = `Kg1a${randomBytes(18).toString("base64url")}`;
  let userId: string;

  if (process.argv.includes("--client")) {
    // Cliente sintético: criado já confirmado (sem SMTP); o gatilho cria perfil e organização.
    const created = await call("/admin/users", "POST", secret, secret, {
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: `E2E Teste ${label.toUpperCase()}`,
        company: `E2E Empresa ${label.toUpperCase()} ${prefix.toUpperCase()}`,
        locale: "pt-AO",
      },
    });
    userId = String(created.id ?? "");
  } else {
    if (process.argv.includes("--provision-by-ta")) {
      // Provisionamento pelo admin de teste (aal2), como na consola: RPC admin_provision_staff.
      const ta = all.ta as { email: string; password: string; totpSecret: string } | undefined;
      if (!ta?.totpSecret) fail("admin de teste sem fixtures.");
      const session = await call("/token?grant_type=password", "POST", publishable, publishable, {
        email: ta.email,
        password: ta.password,
      });
      const aal1 = String(session.access_token);
      const user = await call("/user", "GET", publishable, aal1);
      const factorId = (user.factors as { id: string; status: string }[]).find(
        (f) => f.status === "verified",
      )?.id;
      const challenge = await call(`/factors/${factorId}/challenge`, "POST", publishable, aal1, {});
      const verified = await call(`/factors/${factorId}/verify`, "POST", publishable, aal1, {
        challenge_id: challenge.id,
        code: totp(ta.totpSecret),
      });
      const response = await fetch(`${API_URL}/rest/v1/rpc/admin_provision_staff`, {
        method: "POST",
        headers: {
          apikey: publishable,
          authorization: `Bearer ${String(verified.access_token)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ p_email: email }),
      });
      if (!response.ok) fail(`admin_provision_staff → ${response.status}`);
    }
    const invited = await call("/invite", "POST", secret, secret, { email });
    userId = String(invited.id ?? "");
    await call(`/admin/users/${userId}`, "PUT", secret, secret, { password, email_confirm: true });
  }

  let totpSecret: string | undefined;
  if (process.argv.includes("--totp")) {
    const session = await call("/token?grant_type=password", "POST", publishable, publishable, {
      email,
      password,
    });
    const token = String(session.access_token);
    const factor = await call("/factors", "POST", publishable, token, {
      factor_type: "totp",
      friendly_name: "Consola KILVORA",
    });
    totpSecret = String((factor.totp as Record<string, unknown>).secret);
    const challenge = await call(
      `/factors/${String(factor.id)}/challenge`,
      "POST",
      publishable,
      token,
      {},
    );
    await call(`/factors/${String(factor.id)}/verify`, "POST", publishable, token, {
      challenge_id: challenge.id,
      code: totp(totpSecret),
    });
  }

  all[label] = { email, password, userId, totpSecret };
  writeFileSync(file, JSON.stringify(all, null, 2));
  console.log(
    `[Pessoal] ${label}: convidado, palavra-passe sintética${totpSecret ? ", TOTP verificado" : ""}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Preparação do pessoal: erro.");
  process.exit(1);
});
