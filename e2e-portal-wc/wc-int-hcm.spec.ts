import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { type SyntheticUser, newRun } from "../e2e-portal/support/data";
import { messageIds, waitForVerifyLink } from "../e2e-portal/support/mailpit";
import {
  A4_DB_CONTAINER,
  type A4Fixtures,
  type StaffFixture,
  freshTotp,
  loadFixtures,
  readOnly,
} from "../e2e-portal-a4/support";

/**
 * E2E REAIS diferenciais do WC.INT-HCM numa instância Supabase LOCAL ISOLADA com M1–M9. A pgTAP
 * (M9, 44 asserções) prova as regras na base e a Vitest as camadas de domínio, serviço e acção;
 * aqui prova-se a INTERFACE: percurso DEMO simplificado (regresso após entrar, valores do
 * simulador, mensagem opcional), consola comercial (aprovar, agendar na hora de Luanda, realizar),
 * acompanhamento no MY KILVORA, avaliação (padrão CSAT) e simulador → proposta recalculada.
 * Só a chave publishable; leituras de verificação na base apenas em modo só de leitura.
 */

test.describe.configure({ mode: "serial" });

type WcFixtures = A4Fixtures & { readonly com1: StaffFixture; readonly op0: StaffFixture };
const fx = loadFixtures() as WcFixtures;
const run = newRun();
const clientA = run.user("wca");
const clientB = run.user("wcb");
const NOT_FOUND = "Página não encontrada";

const state = { demoTicket: "", demoRef: "", proposalTicket: "", scheduledLocal: "" };
const pages: { a?: Page; com?: Page } = {};
const contexts: BrowserContext[] = [];

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

function db(sql: string): string {
  return readOnly(A4_DB_CONTAINER, sql);
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  return context.newPage();
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function signUp(browser: Browser, user: SyntheticUser): Promise<Page> {
  const page = await newPage(browser);
  const seen = await messageIds(fx.mailpitUrl, user.email);
  await page.goto("/cliente/criar-conta");
  await page.locator("#registo-nome").fill(user.fullName);
  await page.locator("#registo-empresa").fill(user.company);
  await page.locator("#registo-email").fill(user.email);
  await page.locator("#registo-palavra-passe").fill(user.password);
  await page.locator("#registo-confirmacao").fill(user.password);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.locator("#registo-mensagem")).toContainText("Pedido de registo recebido");
  const { link } = await waitForVerifyLink(fx.mailpitUrl, user.email, seen);
  await page.goto(link);
  await expect(page).toHaveURL(/\/cliente$/);
  return page;
}

async function staffSignIn(browser: Browser, staff: StaffFixture): Promise<Page> {
  const page = await newPage(browser);
  await page.goto(`/cliente/entrar?next=${encodeURIComponent("/interno")}`);
  await page.locator("#entrar-email").fill(staff.email);
  await page.locator("#entrar-palavra-passe").fill(staff.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/interno\/mfa$/);
  await page.locator("#mfa-codigo").fill(await freshTotp(staff.totpSecret ?? ""));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/interno$/);
  return page;
}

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
      { timeout: 15_000 },
    )
    .toBe("ok");
}

test("WC-01 percurso DEMO simplificado: sem sessão regressa ao formulário pré-preenchido", async ({
  browser,
}) => {
  const anon = await newPage(browser);
  await open(anon, "/produtos/kilvora-hcm");
  const demoLink = anon.locator('a[href^="/cliente/demonstracao?mercado="]');
  await expect(demoLink).toHaveCount(1);
  await anon.goto("/cliente/demonstracao?mercado=br&colaboradores=40");
  await expect(anon).toHaveURL(
    /\/cliente\/entrar\?next=%2Fcliente%2Fdemonstracao%3Fmercado%3DBR%26colaboradores%3D40$/i,
  );

  const a = await signUp(browser, clientA);
  pages.a = a;
  await open(a, "/cliente/demonstracao?mercado=br&colaboradores=40");
  await expect(a.locator("#wc-demo-country")).toHaveValue("BR");
  await expect(a.locator("#wc-demo-employees")).toHaveValue("40");
  // Mensagem opcional: o pedido segue só com país e colaboradores.
  await a.getByTestId("wc-demo").getByRole("button").last().click();
  await expect(a).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=demo$/);
  state.demoTicket = /pedidos\/([0-9a-f-]{36})/.exec(a.url())?.[1] ?? "";
  await expect(a.getByTestId("wc-acompanhamento")).toBeVisible();
  await expect(a.getByTestId("wc-demo-estado")).toHaveText("Pedido recebido");
  state.demoRef = db(
    `select reference from public.tickets where id = '${state.demoTicket}'`,
  ).trim();
  expect(state.demoRef).toMatch(/^KG-\d{4}-\d{6}$/);
  expect(
    db(
      `select country || '|' || employees from private.wc_demos where ticket_id = '${state.demoTicket}'`,
    ),
  ).toBe("BR|40");
});

test("WC-02 isolamento: outro cliente e pessoal sem papel comercial não vêem a DEMO", async ({
  browser,
}) => {
  const b = await signUp(browser, clientB);
  await open(b, `/cliente/pedidos/${state.demoTicket}`);
  await expect(b.getByText(NOT_FOUND)).toBeVisible();
  await expect(b.getByTestId("wc-acompanhamento")).toHaveCount(0);

  const op0 = await staffSignIn(browser, fx.op0);
  await open(op0, "/interno/comercial");
  await expect(op0.getByText(NOT_FOUND)).toBeVisible();
  await expect(op0.getByTestId("wc-demos-lista")).toHaveCount(0);
});

test("WC-03 consola: aprovar e agendar na hora de Luanda (UTC na base)", async ({ browser }) => {
  const com = await staffSignIn(browser, fx.com1);
  pages.com = com;
  await open(com, "/interno/comercial");
  await expect(com.getByTestId("wc-integracao")).toContainText("O-6, RS-2 e RI-8");
  await expect(com.getByTestId("wc-demos-lista")).toContainText(state.demoRef);

  await open(com, `/interno/comercial/${state.demoTicket}`);
  await com.locator("#wc-consola-demo-to").selectOption("aprovado");
  await submitOk(com, "wc-consola-demo");
  await expect(com.getByTestId("wc-consola-estado")).toHaveText("Aprovado — a agendar");

  // DEMO do Brasil: a consola introduz a hora local do país (Brasília = UTC−3, sem horário de
  // Verão); a conversão AO (Luanda = UTC+1) está coberta na Vitest.
  const utcMs = Math.ceil((Date.now() + 120_000) / 60_000) * 60_000;
  const brasilia = new Date(utcMs - 3 * 3_600_000).toISOString().slice(0, 16);
  state.scheduledLocal = brasilia;
  await open(com, `/interno/comercial/${state.demoTicket}`);
  await com.locator("#wc-consola-demo-to").selectOption("agendado");
  await com.locator("#wc-consola-demo-scheduledAt").fill(brasilia);
  await com.locator("#wc-consola-demo-note").fill("Sessão por videoconferência.");
  await submitOk(com, "wc-consola-demo");
  await expect(com.getByTestId("wc-consola-estado")).toHaveText("Agendada");
  await expect(com.getByTestId("wc-consola-data")).toContainText(brasilia.slice(11, 16));
  await expect(com.getByTestId("wc-consola-data")).toContainText("Brasília");
  const stored = db(
    `select to_char(scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') from private.wc_demos where ticket_id = '${state.demoTicket}'`,
  ).trim();
  expect(stored).toBe(new Date(utcMs).toISOString().slice(0, 16));
  await expect(com.getByTestId("wc-consola-historico")).toContainText(
    "Estado da demonstração alterado",
  );
});

test("WC-04 MY KILVORA: acompanhamento com data no fuso do país", async () => {
  const a = pages.a as Page;
  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await expect(a.getByTestId("wc-demo-estado")).toHaveText("Agendada");
  await expect(a.getByTestId("wc-demo-data")).toContainText(state.scheduledLocal.slice(11, 16));
  await expect(a.getByTestId("wc-demo-data")).toContainText("Brasília");
  await expect(a.getByTestId("wc-acompanhamento")).toContainText("Sessão por videoconferência.");
  await expect(a.locator("#wc-avaliacao")).toHaveCount(0);
});

test("WC-05 realizada após a hora marcada; avaliação única (padrão CSAT)", async () => {
  test.setTimeout(420_000);
  const com = pages.com as Page;
  const a = pages.a as Page;
  const due = db(
    `select extract(epoch from scheduled_at)::bigint from private.wc_demos where ticket_id = '${state.demoTicket}'`,
  ).trim();
  const wait = Number(due) * 1000 + 5_000 - Date.now();
  if (wait > 0) await com.waitForTimeout(wait);
  await open(com, `/interno/comercial/${state.demoTicket}`);
  await com.locator("#wc-consola-demo-to").selectOption("realizado");
  await submitOk(com, "wc-consola-demo");
  await expect(com.getByTestId("wc-consola-estado")).toHaveText("Realizada");

  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await expect(a.getByTestId("wc-demo-estado")).toHaveText("Realizada");
  await a.locator("#wc-avaliacao-product").selectOption("5");
  await a.locator("#wc-avaliacao-demo").selectOption("4");
  await a.locator("#wc-avaliacao-service").selectOption("5");
  await submitOk(a, "wc-avaliacao");
  await open(a, `/cliente/pedidos/${state.demoTicket}`);
  await expect(a.getByTestId("wc-avaliacao-enviada")).toContainText("5/5");
  await expect(a.locator("#wc-avaliacao")).toHaveCount(0);
  expect(
    db(
      `select product_rating || '|' || demo_rating || '|' || service_rating from private.wc_feedback where ticket_id = '${state.demoTicket}'`,
    ).trim(),
  ).toBe("5|4|5");
});

test("WC-06 simulador → proposta recalculada no servidor e visível na consola", async () => {
  const a = pages.a as Page;
  const com = pages.com as Page;
  await open(a, "/produtos/kilvora-hcm");
  const proposalLink = a.locator('a[href^="/cliente/proposta?"]');
  await expect(proposalLink).toHaveCount(1);
  const href = (await proposalLink.getAttribute("href")) ?? "";
  // Totais vindos do navegador são ignorados: um parâmetro estranho não altera nada.
  await open(a, `${href}&total=1`);
  await expect(a.getByTestId("wc-simulacao")).toBeVisible();
  const firstYear = (await a.getByTestId("wc-primeiro-ano").innerText()).trim();
  await a.locator("#wc-proposta-message").fill("Pedimos proposta formal com base nesta simulação.");
  await a.getByTestId("wc-proposta").getByRole("button").last().click();
  await expect(a).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=proposta$/);
  state.proposalTicket = /pedidos\/([0-9a-f-]{36})/.exec(a.url())?.[1] ?? "";
  await expect(a.getByTestId("wc-simulacao-enviada")).toBeVisible();
  await expect(a.getByTestId("wc-simulacao-enviada")).toContainText(firstYear);
  expect(
    db(
      `select catalog_version from private.wc_simulations where ticket_id = '${state.proposalTicket}'`,
    ).trim(),
  ).toBe("3.1");

  await open(com, `/interno/comercial/${state.proposalTicket}`);
  await expect(com.getByTestId("wc-consola-primeiro-ano")).toHaveText(firstYear);
});
