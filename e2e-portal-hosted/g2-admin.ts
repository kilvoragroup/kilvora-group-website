/**
 * G2.H — preparação e inertização do Service Desk ALOJADO (homologação apenas), feitas pelo
 * admin de teste (`ta`, papel `admin` dado pelo admin institucional na consola) com sessão aal2.
 * Só a chave publishable; nenhuma chave privilegiada. Fixtures sintéticas fora do repositório.
 *
 *   E2E_PORTAL_RUN=1 E2E_HOSTED_STAFF=<ficheiro> E2E_HOSTED_PUBLISHABLE_KEY=<publishable> \
 *     node e2e-portal-hosted/g2-admin.ts setup     # equipa, papéis N1/N2, fila do hcm_suporte
 *   ... node e2e-portal-hosted/g2-admin.ts cleanup  # arquiva artigos, repõe a fila, revoga, suspende
 *
 * O `cleanup` deixa o pessoal e os clientes sintéticos inertes (papéis revogados, perfis
 * suspensos). Pedidos, mensagens, notas, eventos e auditoria são imutáveis e ficam como resíduo.
 */
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const API_URL = "https://kxuxsmsqlbjpiccugquq.supabase.co";

type Actor = { email: string; password: string; userId: string; totpSecret?: string };
type Staff = Record<string, Actor> & {
  g2?: { teamId: string; assignments: string[]; previousTeam: string | null; kb?: string[] };
};

function fail(message: string): never {
  throw new Error(`G2.H admin: ${message}`);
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
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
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

const publishable = env("E2E_HOSTED_PUBLISHABLE_KEY");
if (!/^sb_publishable_/.test(publishable)) fail("só a chave publishable.");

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
  for (const label of ["ta", "ag1", "ag2", "cl", "cx"]) {
    if (!/^e2e-g2h-[a-z0-9]+@e2e\.example\.test$/.test(staff[label]?.email ?? "")) {
      fail(`actor ${label} em falta ou fora do padrão sintético.`);
    }
  }
  const token = await aal2(staff.ta);
  const mode = process.argv[2];

  if (mode === "setup") {
    const services = (await rpc(token, "sd_admin_services", {})) as {
      code: string;
      default_team_id: string | null;
    }[];
    const previousTeam = services.find((s) => s.code === "hcm_suporte")?.default_team_id ?? null;
    const teamId = String(
      await rpc(token, "admin_create_team", {
        p_code: `e2e-g2h-${Date.now().toString(36)}`,
        p_name: "Suporte HCM E2E G2H",
        p_product: "hcm",
      }),
    );
    const assignments: string[] = [];
    for (const [label, role] of [
      ["ag1", "sd_n1"],
      ["ag2", "sd_n2"],
    ] as const) {
      await rpc(token, "grant_role", { p_user_id: staff[label].userId, p_role: "operador" });
      await rpc(token, "admin_set_team_member", {
        p_team_id: teamId,
        p_user_id: staff[label].userId,
        p_active: true,
      });
      assignments.push(
        String(
          await rpc(token, "admin_grant_role_assignment", {
            p_user_id: staff[label].userId,
            p_role_code: role,
            p_team_id: teamId,
            p_reason: "E2E G2.H (sintético)",
          }),
        ),
      );
    }
    await rpc(token, "sd_admin_upsert_service", {
      p_code: "hcm_suporte",
      p_product: "hcm",
      p_name: "Kilvora HCM — Suporte",
      p_description: "Incidentes e solicitações do Kilvora HCM.",
      p_default_team_id: teamId,
      p_active: true,
    });
    staff.g2 = { teamId, assignments, previousTeam };
    writeFileSync(file, JSON.stringify(staff, null, 2));
    console.log("[G2.H] setup: equipa HCM sintética, N1/N2 e fila do hcm_suporte.");
    return;
  }

  if (mode === "cleanup") {
    const g2 = staff.g2 ?? fail("setup em falta.");
    const articles = (await rpc(token, "sd_kb_staff_list", {})) as {
      id: string;
      slug: string;
      status: string;
    }[];
    for (const article of articles.filter(
      (a) => a.slug.startsWith("e2e-g2h-") && a.status !== "arquivado",
    )) {
      await rpc(token, "sd_kb_archive", { p_id: article.id, p_reason: "Limpeza E2E G2.H" });
    }
    await rpc(token, "sd_admin_upsert_service", {
      p_code: "hcm_suporte",
      p_product: "hcm",
      p_name: "Kilvora HCM — Suporte",
      p_description: "Incidentes e solicitações do Kilvora HCM.",
      p_default_team_id: g2.previousTeam,
      p_active: true,
    });
    for (const id of g2.assignments) {
      await rpc(
        token,
        "admin_revoke_role_assignment",
        {
          p_assignment_id: id,
          p_reason: "Limpeza E2E G2.H",
        },
        ["already_revoked", "not_found"],
      );
    }
    for (const label of ["ag1", "ag2"]) {
      await rpc(
        token,
        "admin_set_team_member",
        {
          p_team_id: g2.teamId,
          p_user_id: staff[label].userId,
          p_active: false,
        },
        ["no_change"],
      );
      await rpc(token, "revoke_role", { p_user_id: staff[label].userId, p_role: "operador" }, [
        "not_found",
      ]);
    }
    for (const label of ["ag1", "ag2", "cl", "cx"]) {
      await rpc(
        token,
        "admin_set_profile_status",
        {
          p_user_id: staff[label].userId,
          p_status: "suspenso",
        },
        ["no_change"],
      );
    }
    console.log(
      "[G2.H] cleanup: artigos arquivados, fila reposta, papéis revogados, perfis suspensos.",
    );
    return;
  }
  fail("modo: setup | cleanup.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "G2.H admin: erro.");
  process.exit(1);
});
