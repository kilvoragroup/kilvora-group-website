/**
 * R-G3-05 — execução de uma reposição/revogação do MFA de PARCEIRO já APROVADA na consola
 * (`/interno/parceiros/mfa`). A base não lê nem apaga factores do Auth (o esquema `auth` não está
 * acessível às funções do portal); esta ferramenta faz a remoção pela API Admin do Auth e só
 * depois conclui o pedido na base.
 *
 * Executada por um ADMINISTRADOR, no seu terminal (PowerShell):
 *   node supabase/ops/partner_mfa_reset.ts --project-ref <ref> --recovery <uuid>
 *   node supabase/ops/partner_mfa_reset.ts --api-url http://127.0.0.1:<porta> --recovery <uuid>
 *
 * Passos:
 *   1. entrada do administrador (e-mail, palavra-passe e código TOTP → aal2), chave publishable;
 *   2. `pb_admin_mfa_recovery_ticket` (só pedidos `aprovado`; só admin aal2) → utilizador alvo;
 *   3. com uma chave SECRETA TEMPORÁRIA (pedida sem eco ou `SUPABASE_SECRET_KEY`, nunca gravada):
 *      lista e remove os factores do utilizador alvo e confirma que não resta nenhum;
 *   4. `pb_admin_complete_mfa_recovery` → `executado` (auditado).
 * Se o passo 3 falhar, o pedido fica `aprovado` e a ferramenta pode ser repetida.
 * A chave secreta deve ser criada para a operação e eliminada logo a seguir.
 */
import { execSync } from "node:child_process";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

// Leitura do terminal sem eco (mesma lógica de bootstrap_admin_mfa_enroll.ts; ferramentas autónomas).
function applyKeys(current: string, chunk: string): { text: string; done: boolean } {
  const cleaned = chunk
    .replace(/\x1b\[20[01]~/g, "")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b./g, "");
  let text = current;
  for (const char of cleaned) {
    if (char === "\r" || char === "\n") return { text, done: true };
    if (char === "\u007f" || char === "\b") text = Array.from(text).slice(0, -1).join("");
    else if (char >= " ") text += char;
  }
  return { text, done: false };
}

/** Lê uma linha do terminal em modo raw (Windows incluído); `hidden` não ecoa nada. */
function ask(question: string, hidden = false): Promise<string> {
  const stdin = process.stdin;
  process.stdout.write(question);
  if (!stdin.isTTY) {
    const rl = createInterface({ input: stdin, terminal: false });
    return new Promise((resolve) =>
      rl.once("line", (line) => {
        rl.close();
        resolve(applyKeys("", line).text.trim());
      }),
    );
  }
  return new Promise((resolve) => {
    let text = "";
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk: string) => {
      if (chunk.includes("\u0003")) {
        stdin.setRawMode(false);
        process.stdout.write("\n");
        process.exit(130);
      }
      const before = text;
      const result = applyKeys(text, chunk);
      text = result.text;
      if (!hidden && text.length >= before.length) process.stdout.write(text.slice(before.length));
      if (!hidden && text.length < before.length) process.stdout.write("\b \b");
      if (result.done) {
        stdin.off("data", onData);
        stdin.setRawMode(false);
        stdin.pause();
        process.stdout.write("\n");
        resolve(text.trim());
      }
    };
    stdin.on("data", onData);
  });
}

function fail(message: string): never {
  console.error(`Reposição do MFA de parceiro: ${message}`);
  process.exit(1);
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? "") : "";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function target(): { apiUrl: string; ref: string | null; recovery: string } {
  const recovery = arg("--recovery");
  if (!UUID.test(recovery)) fail("indicar --recovery <uuid do pedido aprovado>.");
  const ref = arg("--project-ref");
  const apiUrl = arg("--api-url");
  if (ref && /^[a-z]{20}$/.test(ref))
    return { apiUrl: `https://${ref}.supabase.co`, ref, recovery };
  if (/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(apiUrl)) {
    return { apiUrl, ref: null, recovery };
  }
  return fail("indicar --project-ref <ref> ou --api-url http://127.0.0.1:<porta> (só local).");
}

function publishableKey(ref: string | null): string {
  const fromEnv = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  if (/^sb_publishable_/.test(fromEnv)) return fromEnv;
  if (!ref) fail("definir SUPABASE_PUBLISHABLE_KEY para a instância local.");
  const output = execSync(`npx supabase projects api-keys --project-ref ${ref} -o json`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const keys = JSON.parse(output) as { api_key?: string }[];
  const key = keys.find((k) => /^sb_publishable_/.test(k.api_key ?? ""))?.api_key;
  return key ?? fail("chave publishable não encontrada (CLI sem sessão?).");
}

type Reply = { status: number; body: unknown };

async function main() {
  const { apiUrl, ref, recovery } = target();
  const key = publishableKey(ref);

  async function call(
    path: string,
    method: string,
    apikey: string,
    bearer: string,
    body?: unknown,
  ): Promise<Reply> {
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: { apikey, authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }
  const obj = (value: unknown) =>
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  // 1. Administrador com aal2.
  const email = (await ask("E-mail do administrador: ")).toLowerCase();
  const password = await ask("Palavra-passe (não é mostrada): ", true);
  const session = await call("/auth/v1/token?grant_type=password", "POST", key, key, {
    email,
    password,
  });
  let token = String(obj(session.body).access_token ?? "");
  if (!token) fail(`entrada recusada (${session.status}).`);
  const user = await call("/auth/v1/user", "GET", key, token);
  const factor = (
    (obj(user.body).factors as { id: string; status: string; factor_type: string }[]) ?? []
  ).find((f) => f.factor_type === "totp" && f.status === "verified");
  if (!factor) fail("o administrador não tem TOTP verificado.");
  const code = await ask("Código TOTP do administrador: ");
  const challenge = await call(`/auth/v1/factors/${factor.id}/challenge`, "POST", key, token, {});
  const verified = await call(`/auth/v1/factors/${factor.id}/verify`, "POST", key, token, {
    challenge_id: obj(challenge.body).id,
    code,
  });
  token = String(obj(verified.body).access_token ?? "");
  if (!token) fail(`código TOTP recusado (${verified.status}).`);

  // 2. Pedido aprovado → utilizador alvo (a base volta a exigir admin aal2).
  const ticket = await call("/rest/v1/rpc/pb_admin_mfa_recovery_ticket", "POST", key, token, {
    p_id: recovery,
  });
  const userId = String(obj(ticket.body).user_id ?? "");
  if (ticket.status !== 200 || !UUID.test(userId)) {
    fail(`pedido inexistente, não aprovado ou sem permissão (${ticket.status}).`);
  }

  // 3. Remoção dos factores com a chave secreta temporária (nunca gravada nem mostrada).
  const secret =
    process.env.SUPABASE_SECRET_KEY ||
    (await ask("Chave secreta temporária (não é mostrada): ", true));
  if (!/^sb_secret_/.test(secret)) fail("chave secreta inválida.");
  const list = async () => {
    const reply = await call(`/auth/v1/admin/users/${userId}/factors`, "GET", secret, secret);
    if (reply.status !== 200 || !Array.isArray(reply.body))
      fail(`listagem de factores recusada (${reply.status}).`);
    return (reply.body as { id: string }[]).map((f) => f.id);
  };
  const before = await list();
  for (const id of before) {
    const removed = await call(
      `/auth/v1/admin/users/${userId}/factors/${id}`,
      "DELETE",
      secret,
      secret,
    );
    if (removed.status !== 200 && removed.status !== 204)
      fail(`remoção recusada (${removed.status}).`);
  }
  const after = await list();
  if (after.length > 0)
    fail(`ainda restam ${after.length} factor(es); pedido mantido como aprovado.`);
  console.log(`Factores removidos: ${before.length}. Nenhum factor restante.`);

  // 4. Conclusão auditada.
  const done = await call("/rest/v1/rpc/pb_admin_complete_mfa_recovery", "POST", key, token, {
    p_id: recovery,
  });
  if (done.status !== 200) fail(`conclusão recusada (${done.status}); repetir a ferramenta.`);
  console.log(
    "Pedido concluído (executado). O parceiro volta a inscrever o TOTP em /parceiro/mfa.",
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => fail(error instanceof Error ? error.message : "erro."));
}
