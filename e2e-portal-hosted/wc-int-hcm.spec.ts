import { readFileSync } from "node:fs";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { freshTotp } from "../e2e-portal-a4/support";

import { type HostedFixtures, api, previewContext } from "./support";

/**
 * WC.H — E2E ALOJADO do WC.INT-HCM (Preview `homologacao` + Supabase de homologação com M9).
 * Actores sintéticos `e2e-wch-*@e2e.example.test`: `ta` (admin de teste), `com` (operador +
 * `commercial_admin`, aal2), `ca` e `cb` (clientes). Só a chave publishable; a verificação
 * do agendamento em UTC faz-se pela RPC do próprio cliente (sem leitura privilegiada da base).
 * A integração remota HCM continua desligada (O-6, RS-2, RI-8).
 */

test.describe.configure({ mode: "serial" });

type Actor = { email: string; password: string; userId: string; totpSecret?: string };

function load() {
  if (process.env.E2E_PORTAL_RUN !== "1") throw new Error("E2E alojado: exige E2E_PORTAL_RUN=1.");
  const staff = JSON.parse(readFileSync(process.env.E2E_HOSTED_STAFF ?? "", "utf8")) as Record<
    "ta" | "com" | "ca" | "cb",
    Actor
  >;
  const publishableKey = process.env.E2E_HOSTED_PUBLISHABLE_KEY ?? "";
  if (!/^sb_publishable_/.test(publishableKey)) throw new Error("Só a chave publishable.");
  const fx = {
    apiUrl: "https://kxuxsmsqlbjpiccugquq.supabase.co",
    previewUrl: "https://kilvora-group-website-git-homologacao-adminkilvoragroup-2923.vercel.app",
    publishableKey,
  } as HostedFixtures;
  return { fx, ...staff };
}

const { fx, com, ca, cb } = load();
const NOT_FOUND = "Página não encontrada";
const PRODUCTION = "https://kilvora-group-website.vercel.app";

const state = { demoTicket: "", proposalTicket: "", scheduledLocal: "", scheduledUtc: "" };
const pages: { a?: Page; com?: Page } = {};
const contexts: BrowserContext[] = [];

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await previewContext(browser, fx);
  contexts.push(context);
  return context.newPage();
}

async function signIn(page: Page, actor: Actor, next: string) {
  await page.goto(`/cliente/entrar?next=${encodeURIComponent(next)}`);
  await page.locator("#entrar-email").fill(actor.email);
  await page.locator("#entrar-palavra-passe").fill(actor.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function staffSignIn(browser: Browser, actor: Actor): Promise<Page> {
  const page = await newPage(browser);
  await signIn(page, actor, "/interno");
  await expect(page).toHaveURL(/\/interno\/mfa$/);
  await page.locator("#mfa-codigo").fill(await freshTotp(actor.totpSecret ?? ""));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/interno$/);
  return page;
}

async function token(actor: Actor): Promise<string> {
  const result = await api(fx, "/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email: actor.email, password: actor.password },
  });
  const value = (result.body as { access_token?: string }).access_token;
  if (!value) throw new Error(`E2E alojado: entrada falhou (${result.status}).`);
  return value;
}

const rpc = (bearer: string, fn: string, body: unknown) =>
  api(fx, `/rest/v1/rpc/${fn}`, { method: "POST", token: bearer, body });

/** Submete e exige sucesso: mensagem `role=status` ou formulário substituído pela revalidação. */
async function submitOk(page: Page, formId: string) {
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined,
  );
  await page.getByTestId(formId).getByRole("button").last().click();
  await response;
  const message = page.locator(`#${formId}-estado`);
  await expect
    .poll(
      async () => {
        if ((await message.count()) > 0 && (await message.getAttribute("role")) === "alert") {
          return `recusa: ${await message.innerText()}`;
        }
        return "ok";
      },
      { timeout: 20_000 },
    )
    .toBe("ok");
}

test("WCH-01 Production sem portal; anónimo sem RPC comercial; percurso DEMO com regresso", async ({
  browser,
}) => {
  for (const path of ["/cliente/demonstracao", "/cliente/proposta", "/interno/comercial"]) {
    const prod = await fetch(`${PRODUCTION}${path}`, { redirect: "manual" });
    expect(prod.status, `Production ${path}`).toBe(404);
  }
  const anon = await rpc(fx.publishableKey, "wc_request_demo", {
    p_account_id: null,
    p_country: "AO",
    p_employees: 10,
    p_preferred_period: "manha",
    p_preferred_from: null,
    p_message: "Pedido anónimo de teste",
  });
  expect([401, 403, 404]).toContain(anon.status);

  const a = await newPage(browser);
  pages.a = a;
  await a.goto("/cliente/demonstracao?mercado=br&colaboradores=40");
  await expect(a).toHaveURL(/\/cliente\/entrar\?next=%2Fcliente%2Fdemonstracao/);
  await a.locator("#entrar-email").fill(ca.email);
  await a.locator("#entrar-palavra-passe").fill(ca.password);
  await a.getByRole("button", { name: "Entrar" }).click();
  await expect(a).toHaveURL(/\/cliente\/demonstracao\?mercado=br&colaboradores=40$/);
  await expect(a.locator("#wc-demo-country")).toHaveValue("BR");
  await expect(a.locator("#wc-demo-employees")).toHaveValue("40");
  await a.getByTestId("wc-demo").getByRole("button").last().click();
  await expect(a).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=demo$/);
  state.demoTicket = /pedidos\/([0-9a-f-]{36})/.exec(a.url())?.[1] ?? "";
  await expect(a.getByTestId("wc-demo-estado")).toHaveText("Pedido recebido");
});

test("WCH-02 isolamento: outro cliente não vê a DEMO (interface e API)", async ({ browser }) => {
  const b = await newPage(browser);
  await signIn(b, cb, "/cliente");
  await expect(b).toHaveURL(/\/cliente$/);
  await open(b, `/cliente/pedidos/${state.demoTicket}`);
  await expect(b.getByText(NOT_FOUND)).toBeVisible();
  const other = await rpc(await token(cb), "wc_my_commercial", { p_ticket_id: state.demoTicket });
  expect(JSON.stringify(other.body)).toContain("PT404");
  const noMfa = await rpc(await token(com), "wc_admin_demos", { p_status: null });
  expect(JSON.stringify(noMfa.body)).toContain("PT404");
});

test("WCH-03 consola: aprovar e agendar na hora de Brasília (UTC na base)", async ({ browser }) => {
  const page = await staffSignIn(browser, com);
  pages.com = page;
  await open(page, "/interno/comercial");
  await expect(page.getByTestId("wc-integracao")).toContainText("O-6, RS-2 e RI-8");
  await open(page, `/interno/comercial/${state.demoTicket}`);
  await page.locator("#wc-consola-demo-to").selectOption("aprovado");
  await submitOk(page, "wc-consola-demo");
  await expect(page.getByTestId("wc-consola-estado")).toHaveText("Aprovado — a agendar");

  const utcMs = Math.ceil((Date.now() + 120_000) / 60_000) * 60_000;
  state.scheduledUtc = new Date(utcMs).toISOString().slice(0, 16);
  state.scheduledLocal = new Date(utcMs - 3 * 3_600_000).toISOString().slice(0, 16);
  await open(page, `/interno/comercial/${state.demoTicket}`);
  await page.locator("#wc-consola-demo-to").selectOption("agendado");
  await page.locator("#wc-consola-demo-scheduledAt").fill(state.scheduledLocal);
  await page.locator("#wc-consola-demo-note").fill("Sessão por videoconferência (sintético).");
  await submitOk(page, "wc-consola-demo");
  await expect(page.getByTestId("wc-consola-estado")).toHaveText("Agendada");
  await expect(page.getByTestId("wc-consola-data")).toContainText(
    state.scheduledLocal.slice(11, 16),
  );
  await expect(page.getByTestId("wc-consola-data")).toContainText("Brasília");
});

test("WCH-04 MY KILVORA: acompanhamento no fuso do país e UTC pela RPC do cliente", async () => {
  const a = pages.a as Page;
  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await expect(a.getByTestId("wc-demo-estado")).toHaveText("Agendada");
  await expect(a.getByTestId("wc-demo-data")).toContainText(state.scheduledLocal.slice(11, 16));
  await expect(a.getByTestId("wc-demo-data")).toContainText("Brasília");
  const own = await rpc(await token(ca), "wc_my_commercial", { p_ticket_id: state.demoTicket });
  const scheduled = (own.body as { demo?: { scheduled_at?: string } }).demo?.scheduled_at ?? "";
  expect(new Date(scheduled).toISOString().slice(0, 16)).toBe(state.scheduledUtc);
});

test("WCH-05 realizada após a hora marcada; avaliação única", async () => {
  test.setTimeout(420_000);
  const page = pages.com as Page;
  const a = pages.a as Page;
  const wait = Date.parse(`${state.scheduledUtc}:00Z`) + 10_000 - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  await open(page, `/interno/comercial/${state.demoTicket}`);
  await page.locator("#wc-consola-demo-to").selectOption("realizado");
  await submitOk(page, "wc-consola-demo");
  await expect(page.getByTestId("wc-consola-estado")).toHaveText("Realizada");

  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await a.locator("#wc-avaliacao-product").selectOption("5");
  await a.locator("#wc-avaliacao-demo").selectOption("4");
  await a.locator("#wc-avaliacao-service").selectOption("5");
  await submitOk(a, "wc-avaliacao");
  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await expect(a.getByTestId("wc-avaliacao-enviada")).toContainText("5/5");
  await expect(a.locator("#wc-avaliacao")).toHaveCount(0);
  const again = await rpc(await token(ca), "wc_submit_feedback", {
    p_ticket_id: state.demoTicket,
    p_product: 1,
    p_demo: 1,
    p_service: 1,
    p_comment: null,
  });
  expect(again.status).toBeGreaterThanOrEqual(400);
});

test("WCH-06 simulador → proposta recalculada (catálogo 3.1) e visível na consola", async () => {
  const a = pages.a as Page;
  const page = pages.com as Page;
  await open(a, "/produtos/kilvora-hcm");
  const link = a.locator('a[href^="/cliente/proposta?"]');
  await expect(link).toHaveCount(1);
  await open(a, `${(await link.getAttribute("href")) ?? ""}&total=1`);
  const firstYear = (await a.getByTestId("wc-primeiro-ano").innerText()).trim();
  await a.locator("#wc-proposta-message").fill("Pedimos proposta formal (pedido sintético WC.H).");
  await a.getByTestId("wc-proposta").getByRole("button").last().click();
  await expect(a).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=proposta$/);
  state.proposalTicket = /pedidos\/([0-9a-f-]{36})/.exec(a.url())?.[1] ?? "";
  await expect(a.getByTestId("wc-simulacao-enviada")).toContainText(firstYear);
  const own = await rpc(await token(ca), "wc_my_commercial", { p_ticket_id: state.proposalTicket });
  expect(
    (own.body as { simulation?: { catalog_version?: string } }).simulation?.catalog_version,
  ).toBe("3.1");
  await open(page, `/interno/comercial/${state.proposalTicket}`);
  await expect(page.getByTestId("wc-consola-primeiro-ano")).toHaveText(firstYear);
});
