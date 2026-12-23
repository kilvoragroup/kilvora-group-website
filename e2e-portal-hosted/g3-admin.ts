/**
 * G3.H — preparação e inertização do Partner Portal ALOJADO (homologação apenas), feitas pelo
 * admin de teste (`ta`, papel `admin` dado pelo admin institucional na consola) com sessão aal2.
 * Só a chave publishable; nenhuma chave privilegiada. Fixtures sintéticas fora do repositório.
 *
 *   E2E_PORTAL_RUN=1 E2E_HOSTED_STAFF=<ficheiro> E2E_HOSTED_PUBLISHABLE_KEY=<publishable> \
 *     node e2e-portal-hosted/g3-admin.ts setup              # operador + commercial_admin para `com`
 *   ... node e2e-portal-hosted/g3-admin.ts team-off <id>    # R-G3-01 na equipa sintética do G2.H
 *   ... node e2e-portal-hosted/g3-admin.ts cleanup          # cessa parceiros, revoga, suspende
 *
 * O `cleanup` deixa o pessoal, os parceiros e o cliente sintéticos inertes (parceiros cessados,
 * papéis revogados, perfis suspensos). Parceiros, acordos, prospectos, oportunidades, propostas,
 * preçário, histórico e auditoria são imutáveis por desenho e ficam como resíduo.
 */
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const API_URL = "https://kxuxsmsqlbjpiccugquq.supabase.co";
// Actores sintéticos: por omissão os do G3.H/KG-B05.H; o WC.H usa `E2E_HOSTED_ACTORS=ta,com,ca,cb`.
const ACTORS = (process.env.E2E_HOSTED_ACTORS ?? "ta,com,pa,pb,cl").split(",");
if (
  !ACTORS.includes("ta") ||
  !ACTORS.includes("com") ||
  ACTORS.some((a) => !/^[a-z0-9]+$/.test(a))
) {
  throw new Error("G3.H admin: lista de actores inválida.");
}
// Prefixo dos actores sintéticos: G3.H `g3h`; KG-B05.H `b5h`.
const PREFIX = process.env.E2E_HOSTED_PREFIX ?? "g3h";
if (!/^[a-z0-9]+$/.test(PREFIX)) throw new Error("G3.H admin: prefixo inválido.");
const TAG = PREFIX.toUpperCase();

type Actor = { email: string; password: string; userId: string; totpSecret?: string };
type Staff = Record<string, Actor> & { g3?: { assignment: string } };

function fail(message: string): never {
  throw new Error(`G3.H admin: ${message}`);
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) fail(`variável ${name} em falta.`);
  return value;
}

const publishable = env("E2E_HOSTED_PUBLISHABLE_KEY");
if (!/^sb_publishable_/.test(publishable)) fail("só a chave publishable é aceite.");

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

async function http(path: string, method: string, bearer: string, body?: unknown) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      apikey: publishable,
      authorization: `Bearer ${bearer}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json: unknown = text;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // texto
  }
  return { status: response.status, ok: response.ok, json };
}

async function aal2(actor: Actor): Promise<string> {
  const session = await http("/auth/v1/token?grant_type=password", "POST", publishable, {
    email: actor.email,
    password: actor.password,
  });
  const aal1 = String((session.json as { access_token?: string }).access_token ?? "");
  if (!aal1) fail(`entrada falhou (${session.status}).`);
  const user = await http("/auth/v1/user", "GET", aal1);
  const factor = ((user.json as { factors?: { id: string; status: string }[] }).factors ?? []).find(
    (f) => f.status === "verified",
  );
  if (!factor) fail("sem factor TOTP verificado.");
  const challenge = await http(`/auth/v1/factors/${factor.id}/challenge`, "POST", aal1, {});
  const verified = await http(`/auth/v1/factors/${factor.id}/verify`, "POST", aal1, {
    challenge_id: (challenge.json as { id: string }).id,
    code: totp(actor.totpSecret ?? ""),
  });
  const token = String((verified.json as { access_token?: string }).access_token ?? "");
  if (!token) fail(`TOTP falhou (${verified.status}).`);
  return token;
}

async function rpc(token: string, fn: string, body: unknown, tolerate: string[] = []) {
  const result = await http(`/rest/v1/rpc/${fn}`, "POST", token, body);
  if (!result.ok && !tolerate.some((reason) => JSON.stringify(result.json).includes(reason))) {
    fail(`${fn} → ${result.status} ${JSON.stringify(result.json).slice(0, 160)}`);
  }
  return result.json;
}

async function main() {
  if (process.env.E2E_PORTAL_RUN !== "1") fail("exige E2E_PORTAL_RUN=1.");
  const file = env("E2E_HOSTED_STAFF");
  const staff = JSON.parse(readFileSync(file, "utf8")) as Staff;
  for (const label of ACTORS) {
    if (
      !new RegExp(`^e2e-${PREFIX}-[a-z0-9]+@e2e\\.example\\.test$`).test(staff[label]?.email ?? "")
    ) {
      fail(`actor ${label} em falta ou fora do padrão sintético.`);
    }
  }
  const token = await aal2(staff.ta);
  const mode = process.argv[2];

  if (mode === "setup") {
    await rpc(token, "grant_role", { p_user_id: staff.com.userId, p_role: "operador" });
    const assignment = String(
      await rpc(token, "admin_grant_role_assignment", {
        p_user_id: staff.com.userId,
        p_role_code: "commercial_admin",
        p_team_id: null,
        p_reason: "E2E G3.H (sintético)",
      }),
    );
    staff.g3 = { assignment };
    writeFileSync(file, JSON.stringify(staff, null, 2));
    console.log("[G3.H] setup: com com operador e commercial_admin.");
    return;
  }

  if (mode === "team-off") {
    // R-G3-01: a RPC volta a verificar membros, atribuições, serviços e pedidos abertos.
    const teamId = process.argv[3] ?? "";
    if (!/^[0-9a-f-]{36}$/.test(teamId)) fail("indicar o id da equipa.");
    await rpc(token, "admin_set_team_active", {
      p_team_id: teamId,
      p_active: false,
      p_reason: "Equipa sintética do G2.H sem membros nem serviço (R-G3-01, G3.H)",
    });
    console.log("[G3.H] team-off: equipa sintética do G2.H desactivada.");
    return;
  }

  if (mode === "cleanup") {
    const partners = (await rpc(token, "pt_admin_partners", { p_status: null })) as {
      id: string;
      status: string;
      version: number;
      display_name: string;
    }[];
    for (const partner of partners.filter(
      (p) => p.display_name.includes(TAG) && !["cessado", "recusado"].includes(p.status),
    )) {
      if (partner.status === "pendente") {
        await rpc(token, "pt_admin_decide_partner", {
          p_id: partner.id,
          p_approve: false,
          p_reason: "Limpeza E2E G3.H",
          p_expected_version: partner.version,
        });
      } else {
        await rpc(token, "pt_admin_set_partner_status", {
          p_id: partner.id,
          p_to: "cessado",
          p_reason: "Limpeza E2E G3.H",
          p_expected_version: partner.version,
        });
      }
    }
    if (staff.g3?.assignment) {
      await rpc(
        token,
        "admin_revoke_role_assignment",
        { p_assignment_id: staff.g3.assignment, p_reason: "Limpeza E2E G3.H" },
        ["already_revoked", "not_found"],
      );
    }
    await rpc(token, "revoke_role", { p_user_id: staff.com.userId, p_role: "operador" }, [
      "not_found",
    ]);
    for (const label of ACTORS.filter((actor) => actor !== "ta")) {
      await rpc(
        token,
        "admin_set_profile_status",
        { p_user_id: staff[label].userId, p_status: "suspenso" },
        ["no_change"],
      );
    }
    console.log("[G3.H] cleanup: parceiros cessados, papéis revogados, perfis suspensos.");
    return;
  }
  fail("modo: setup | team-off <id> | cleanup.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "G3.H admin: erro.");
  process.exit(1);
});
