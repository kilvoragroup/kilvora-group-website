/**
 * Preparação do pessoal SINTÉTICO dos E2E do G3 (Partner Portal, KG-B04 + R-G3-01) — só numa
 * instância Supabase LOCAL ISOLADA já com D13 e M1–M7 (`E2E_ISOLATED_PROJECT_ID`, por omissão
 * `kilvora_e2e_m4h`). Nunca na instância principal, nunca na instância pgTAP (`kilvora_e2e_m4`,
 * BS-0) e nunca no Supabase alojado. Executar com autorização expressa:
 *
 *   $env:E2E_A4_WORKDIR = "<pasta com supabase/config.toml da instância isolada>"
 *   $env:E2E_A4_FIXTURES = "<ficheiro JSON fora do repositório>"
 *   $env:E2E_PORTAL_RUN = "1"
 *   node e2e-portal-g3/prepare.ts
 *
 * Passos:
 * 1. Guardas: instância isolada, D13 concluído (um admin), M7 aplicada.
 * 2. Renovação das credenciais SINTÉTICAS do admin D13 desta instância descartável.
 * 3. Admin (aal2): três membros do pessoal provisionados pelo procedimento normal (convite, TOTP,
 *    `grant_role('operador')`): `com1` e `com2` com `commercial_admin` (segregação de funções)
 *    e `op0` sem papel comercial; uma equipa vazia da execução para o R-G3-01.
 *
 * A chave privilegiada (service role) é lida de `supabase status` só neste processo, em memória;
 * nunca é escrita, registada nem passada aos testes.
 */
import { execFileSync, execSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PROJECT_ID = process.env.E2E_ISOLATED_PROJECT_ID ?? "kilvora_e2e_m4h";
const DB_CONTAINER = `supabase_db_${PROJECT_ID}`;
const API_URL = process.env.E2E_ISOLATED_API_URL ?? "http://127.0.0.1:58321";
const DOMAIN = "e2e.example.test";
const FORBIDDEN = ["Kilvora_Group_Website", "kilvora_e2e_m4", "kilvora_e2e_a4"];

function fail(message: string): never {
  throw new Error(`Preparação G3: ${message}`);
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) fail(`variável ${name} em falta.`);
  return value;
}

function dockerBinary(): string {
  const local = process.env.LOCALAPPDATA;
  const path = local && join(local, "Programs", "DockerDesktop", "resources", "bin", "docker.exe");
  return path && existsSync(path) ? path : "docker";
}

function psql(sql: string): string {
  return execFileSync(
    dockerBinary(),
    ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-X"].concat([
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-f",
      "-",
    ]),
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}

type Status = { apiUrl: string; publishableKey: string; serviceKey: string; mailpitUrl: string };

function readStatus(workdir: string): Status {
  const output = execSync(`npx supabase status --workdir "${workdir}" -o env`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const values = new Map<string, string>();
  for (const line of output.split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) values.set(match[1], match[2].replace(/^"|"$/g, ""));
  }
  const status = {
    apiUrl: values.get("API_URL") ?? "",
    publishableKey: values.get("PUBLISHABLE_KEY") ?? "",
    serviceKey: values.get("SERVICE_ROLE_KEY") ?? "",
    mailpitUrl: values.get("MAILPIT_URL") ?? "",
  };
  if (status.apiUrl !== API_URL || !API_URL.startsWith("http://127.0.0.1:")) {
    fail("a API não é a instância isolada indicada (loopback).");
  }
  if (!/^sb_publishable_/.test(status.publishableKey) || !status.serviceKey) {
    fail("chaves locais em falta.");
  }
  return status;
}

// --- TOTP (RFC 6238) -------------------------------------------------------------------------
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

// --- Auth (GoTrue) e RPC ---------------------------------------------------------------------
async function call(
  path: string,
  init: { method: string; key: string; bearer?: string; body?: unknown },
): Promise<Record<string, unknown>> {
  const response = await fetch(`${API_URL}${path}`, {
    method: init.method,
    headers: {
      apikey: init.key,
      authorization: `Bearer ${init.bearer ?? init.key}`,
      "content-type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  if (!response.ok)
    fail(`${init.method} ${path.replace(/[0-9a-f-]{36}/g, ":id")} → ${response.status}`);
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

const syntheticPassword = () => `Kg2a${randomBytes(18).toString("base64url")}`;

type Staff = { email: string; password: string; userId: string; totpSecret?: string };

async function signIn(status: Status, staff: Staff): Promise<string> {
  const session = await call("/auth/v1/token?grant_type=password", {
    method: "POST",
    key: status.publishableKey,
    body: { email: staff.email, password: staff.password },
  });
  return String(session.access_token);
}

async function enrollTotp(status: Status, staff: Staff): Promise<string> {
  const token = await signIn(status, staff);
  const factor = await call("/auth/v1/factors", {
    method: "POST",
    key: status.publishableKey,
    bearer: token,
    body: {
      factor_type: "totp",
      friendly_name: `Consola KILVORA ${randomBytes(3).toString("hex")}`,
    },
  });
  const factorId = String(factor.id);
  const secret = String((factor.totp as Record<string, unknown>).secret);
  const challenge = await call(`/auth/v1/factors/${factorId}/challenge`, {
    method: "POST",
    key: status.publishableKey,
    bearer: token,
    body: {},
  });
  const verified = await call(`/auth/v1/factors/${factorId}/verify`, {
    method: "POST",
    key: status.publishableKey,
    bearer: token,
    body: { challenge_id: challenge.id, code: totp(secret) },
  });
  staff.totpSecret = secret;
  return String(verified.access_token);
}

async function inviteAndActivate(status: Status, email: string): Promise<Staff> {
  const invited = await call("/auth/v1/invite", {
    method: "POST",
    key: status.serviceKey,
    body: { email },
  });
  const userId = String(invited.id ?? "");
  if (!userId) fail("convite sem id.");
  const password = syntheticPassword();
  await call(`/auth/v1/admin/users/${userId}`, {
    method: "PUT",
    key: status.serviceKey,
    body: { password, email_confirm: true },
  });
  if (psql(`select kind from public.profiles where id = '${userId}';`) !== "interno") {
    fail("o convite não foi classificado como interno.");
  }
  return { email, password, userId };
}

async function rpc(status: Status, token: string, fn: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${API_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: status.publishableKey,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) fail(`rpc ${fn} → ${response.status} ${await response.text()}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function main() {
  if (FORBIDDEN.includes(PROJECT_ID)) fail("instância proibida para E2E.");
  const workdir = requiredEnv("E2E_A4_WORKDIR");
  const fixturesFile = requiredEnv("E2E_A4_FIXTURES");
  if (process.env.E2E_PORTAL_RUN !== "1") fail("exige E2E_PORTAL_RUN=1 (autorização expressa).");
  const status = readStatus(workdir);

  const guard = psql(
    `select (select count(*) from private.system_bootstrap) || '|' ||
            (select count(*) from public.user_roles where role = 'admin' and revoked_at is null) || '|' ||
            (to_regclass('private.pt_partners') is not null)::int;`,
  );
  if (guard !== "1|1|1") fail(`instância sem D13 concluído ou sem M7 (${guard}).`);

  // 2. Renovação das credenciais sintéticas do admin D13 (instância descartável).
  const [adminId, adminEmail] = psql(
    `select u.id || '|' || u.email from private.system_bootstrap b join auth.users u on u.id = b.admin_user_id;`,
  ).split("|");
  const admin: Staff = { email: adminEmail, password: syntheticPassword(), userId: adminId };
  await call(`/auth/v1/admin/users/${adminId}`, {
    method: "PUT",
    key: status.serviceKey,
    body: { password: admin.password },
  });
  const adminUser = await call(`/auth/v1/admin/users/${adminId}`, {
    method: "GET",
    key: status.serviceKey,
  });
  for (const factor of (adminUser.factors as { id: string }[] | undefined) ?? []) {
    await call(`/auth/v1/admin/users/${adminId}/factors/${factor.id}`, {
      method: "DELETE",
      key: status.serviceKey,
    });
  }
  const adminToken = await enrollTotp(status, admin);

  // 3. Pessoal comercial, operador sem papel comercial e equipa vazia da execução.
  const runId = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const email = (label: string) => `e2e-${runId}-${label}@${DOMAIN}`;
  const staff: Record<string, Staff> = {};
  for (const label of ["com1", "com2", "op0"]) {
    await rpc(status, adminToken, "admin_provision_staff", { p_email: email(label) });
    const member = await inviteAndActivate(status, email(label));
    await enrollTotp(status, member);
    await rpc(status, adminToken, "grant_role", { p_user_id: member.userId, p_role: "operador" });
    staff[label] = member;
  }
  for (const label of ["com1", "com2"]) {
    await rpc(status, adminToken, "admin_grant_role_assignment", {
      p_user_id: staff[label].userId,
      p_role_code: "commercial_admin",
      p_team_id: null,
      p_reason: "E2E G3",
    });
  }
  const teamCode = `pt-e2e-${runId}`.slice(0, 40);
  const teamId = String(
    await rpc(status, adminToken, "admin_create_team", {
      p_code: teamCode,
      p_name: `Equipa E2E G3 ${runId}`,
      p_product: "hcm",
    }),
  );

  writeFileSync(
    fixturesFile,
    JSON.stringify(
      {
        runId,
        apiUrl: status.apiUrl,
        publishableKey: status.publishableKey,
        mailpitUrl: status.mailpitUrl,
        teamId,
        teamCode,
        admin,
        op1: staff.com1,
        op2: staff.com2,
        com1: staff.com1,
        com2: staff.com2,
        op0: staff.op0,
      },
      null,
      2,
    ),
  );
  console.log(
    `[Preparação G3] concluída: execução ${runId}; dois comerciais, operador e equipa vazia.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Preparação G3: erro.");
  process.exit(1);
});
