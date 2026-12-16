/**
 * Arranque do primeiro admin (D13) — inscrição TOTP ASSISTIDA, entre a fase A e a fase B.
 *
 * Porquê: a página `/interno/mfa` só serve staff com papel (`requireStaffPendingMfa`), mas a
 * fase B exige um factor TOTP verificado ANTES de atribuir o papel `admin`. Esta ferramenta
 * faz essa inscrição pela API do Auth, com a chave PUBLISHABLE e a sessão da própria pessoa.
 *
 * Executada PELA PRÓPRIA PESSOA, no seu terminal (PowerShell), depois de definir a palavra-passe:
 *   node supabase/ops/bootstrap_admin_mfa_enroll.ts --project-ref <ref>
 *
 * Garantias:
 * - A palavra-passe é lida sem eco e só existe em memória; nada é escrito em disco, excepto o
 *   QR temporário (SVG) para leitura na aplicação de autenticação, apagado no fim.
 * - O segredo TOTP só aparece neste terminal (para introdução manual, se o QR falhar).
 * - Nunca usa chaves secretas; não altera papéis nem a base: só o factor TOTP da própria pessoa.
 */
import { execSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

function fail(message: string): never {
  console.error(`Inscrição TOTP: ${message}`);
  process.exit(1);
}

function projectRef(): string {
  const index = process.argv.indexOf("--project-ref");
  const ref = index >= 0 ? process.argv[index + 1] : "";
  if (!ref || !/^[a-z]{20}$/.test(ref)) fail("indicar --project-ref <ref> (20 letras).");
  return ref;
}

function publishableKey(ref: string): string {
  const output = execSync(`npx supabase projects api-keys --project-ref ${ref} -o json`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const keys = JSON.parse(output) as { api_key?: string }[];
  const key = keys.find((k) => /^sb_publishable_/.test(k.api_key ?? ""))?.api_key;
  if (!key) fail("chave publishable não encontrada (CLI sem sessão?).");
  return key;
}

/**
 * Aplica um bloco de teclas ao texto em curso. Remove os marcadores de colagem
 * (`ESC[200~`/`ESC[201~`, enviados pelo terminal do VS Code ao colar) e outras sequências de
 * controlo, que o `readline` deixava passar e corrompiam o texto; trata Backspace e Enter.
 */
export function applyKeys(current: string, chunk: string): { text: string; done: boolean } {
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

async function main() {
  const ref = projectRef();
  const apiUrl = `https://${ref}.supabase.co`;
  const key = publishableKey(ref);

  async function call(path: string, method: string, bearer: string, body?: unknown) {
    const response = await fetch(`${apiUrl}/auth/v1${path}`, {
      method,
      headers: {
        apikey: key,
        authorization: `Bearer ${bearer}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : {}) as Record<string, unknown>,
    };
  }

  const email = (await ask("E-mail do administrador: ")).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(`e-mail inválido: «${email}».`);
  const password = await ask("Palavra-passe (não é mostrada): ", true);
  // Confirmação sem expor o segredo: só o e-mail lido e o número de caracteres.
  console.log(
    `Lido: e-mail «${email}»; palavra-passe com ${Array.from(password).length} caracteres.`,
  );
  const session = await call("/token?grant_type=password", "POST", key, { email, password });
  const token = String(session.body.access_token ?? "");
  if (!token) {
    const code = String(session.body.error_code ?? session.body.error ?? "desconhecido");
    fail(`entrada recusada (${session.status}, ${code}). Confirmar e-mail e palavra-passe.`);
  }

  const user = await call("/user", "GET", token);
  const factors =
    (user.body.factors as { id: string; status: string; factor_type: string }[]) ?? [];
  if (factors.some((f) => f.factor_type === "totp" && f.status === "verified")) {
    console.log("Já existe um factor TOTP verificado. Nada a fazer.");
    return;
  }
  for (const stale of factors.filter((f) => f.status !== "verified")) {
    await call(`/factors/${stale.id}`, "DELETE", token);
  }

  const enrolled = await call("/factors", "POST", token, {
    factor_type: "totp",
    friendly_name: "Consola KILVORA",
    issuer: "KILVORA GROUP",
  });
  const factorId = String(enrolled.body.id ?? "");
  const totp = enrolled.body.totp as { secret?: string; qr_code?: string } | undefined;
  if (!factorId || !totp?.secret) fail(`inscrição recusada (${enrolled.status}).`);

  const qrFile = join(tmpdir(), `kilvora-totp-${process.pid}.svg`);
  try {
    const svg = String(totp.qr_code ?? "").replace(/^data:image\/svg\+xml;utf-8,/, "");
    if (svg.startsWith("<svg")) {
      writeFileSync(qrFile, svg, { mode: 0o600 });
      execSync(`start "" "${qrFile}"`, { stdio: "ignore", shell: "cmd.exe" });
      console.log("QR aberto no navegador: ler com a aplicação de autenticação.");
    }
    console.log(
      `Se preferir introdução manual, chave: ${totp.secret.replace(/(.{4})/g, "$1 ").trim()}`,
    );

    for (let attempt = 1; attempt <= 3; attempt++) {
      const code = await ask("Código de 6 algarismos da aplicação: ");
      const challenge = await call(`/factors/${factorId}/challenge`, "POST", token, {});
      const verified = await call(`/factors/${factorId}/verify`, "POST", token, {
        challenge_id: challenge.body.id,
        code,
      });
      if (verified.body.access_token) {
        console.log("TOTP verificado. Avisar o operador para executar a fase B.");
        return;
      }
      console.log(`Código recusado (${verified.status}). Tentativa ${attempt} de 3.`);
    }
    fail("três códigos recusados. Verificar a hora do telemóvel e repetir a ferramenta.");
  } finally {
    rmSync(qrFile, { force: true });
  }
}

// Só corre quando executado directamente (permite testar `applyKeys` isoladamente).
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => fail(error instanceof Error ? error.message : "erro."));
}
