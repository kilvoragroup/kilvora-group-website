import { readFileSync } from "node:fs";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { freshTotp } from "../e2e-portal-a4/support";

import { type HostedFixtures, api, previewContext } from "./support";

/**
 * E2E ALOJADO do Service Desk (G2.H) — Preview `homologacao` + Supabase de homologação com M6.
 * Reutiliza as evidências locais (pgTAP 655, E2E G2 8/8, GraphQL 18/18): aqui só se prova que o
 * ambiente alojado se comporta igual, com dados sintéticos mínimos, mais regressão dirigida G1.
 * Actores (fixtures fora do repositório, `e2e-g2h-*@e2e.example.test`): ag1 (N1), ag2 (N2),
 * cl (cliente) e cx (cliente de outra organização). Preparação: `g2-admin.ts setup`.
 * Executar só este ficheiro:
 *   npx playwright test -c playwright.portal-hosted.config.ts e2e-portal-hosted/g2-service-desk.spec.ts
 */

test.describe.configure({ mode: "serial" });

type Actor = { email: string; password: string; userId: string; totpSecret?: string };

function load() {
  if (process.env.E2E_PORTAL_RUN !== "1") throw new Error("E2E alojado: exige E2E_PORTAL_RUN=1.");
  const staff = JSON.parse(readFileSync(process.env.E2E_HOSTED_STAFF ?? "", "utf8")) as Record<
    "ag1" | "ag2" | "cl" | "cx",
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

const { fx, ag1, ag2, cl, cx } = load();
const RUN = Date.now().toString(36);
const SUBJECT = `Falha no fecho G2H ${RUN}`;
const COMMERCIAL = `Consultoria G2H ${RUN}`;
const REPLY = `Resposta pública do agente ${RUN}`;
const NOTE = `NOTA-INTERNA-G2H-${RUN}`;
const SOLUTION = `Solução aplicada ${RUN}`;
const KB_SLUG = `e2e-g2h-${RUN}`;
const KB_TITLE = `Guia sintético G2H ${RUN}`;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const PRODUCTION = "https://kilvora-group-website.vercel.app";

const state = { ticket: "" };
let clientContext: BrowserContext;
let clientPage: Page;
let agentPage: Page;

test.afterAll(async () => {
  await clientContext?.close();
  await agentPage?.context().close();
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function signIn(page: Page, actor: Actor, next: string) {
  await page.goto(`/cliente/entrar?next=${encodeURIComponent(next)}`);
  await page.locator("#entrar-email").fill(actor.email);
  await page.locator("#entrar-palavra-passe").fill(actor.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function clientSignIn(browser: Browser, actor: Actor): Promise<Page> {
  const page = await (await previewContext(browser, fx)).newPage();
  await signIn(page, actor, "/cliente");
  await expect(page).toHaveURL(/\/cliente$/);
  return page;
}

async function staffSignIn(browser: Browser, actor: Actor): Promise<Page> {
  const page = await (await previewContext(browser, fx)).newPage();
  await signIn(page, actor, "/interno");
  await expect(page).toHaveURL(/\/interno\/mfa$/);
  await page.locator("#mfa-codigo").fill(await freshTotp(actor.totpSecret ?? ""));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/interno$/);
  return page;
}

async function submit(page: Page, formId: string, button: string, success: string) {
  await page.getByTestId(formId).getByRole("button", { name: button }).click();
  await expect(page.locator(`#${formId}-estado`)).toHaveText(success);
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

test("H2-01 · cliente abre um incidente no Preview; anexos bloqueados; encaminhamento comercial", async ({
  browser,
}) => {
  clientPage = await clientSignIn(browser, cl);
  clientContext = clientPage.context();
  await open(clientPage, "/cliente/suporte/novo");
  await expect(clientPage.getByTestId("anexos-bloqueados")).toBeVisible();
  await expect(clientPage.locator('input[type="file"]')).toHaveCount(0);
  await expect(
    clientPage.getByTestId("sd-encaminhamento-comercial").getByRole("link"),
  ).toHaveAttribute("href", "/cliente/pedidos/novo");
  await clientPage.locator("#sd-novo-pedido-serviceCode").selectOption("hcm_suporte");
  await clientPage.locator("#sd-novo-pedido-kind").selectOption("incidente");
  await clientPage.locator("#sd-novo-pedido-subject").fill(SUBJECT);
  await clientPage
    .locator("#sd-novo-pedido-description")
    .fill("Falha sintética no fecho do período (E2E G2.H).");
  await clientPage.locator("#sd-novo-pedido-impact").selectOption("alto");
  await clientPage.locator("#sd-novo-pedido-urgency").selectOption("media");
  await clientPage.getByRole("button", { name: "Abrir pedido" }).click();
  await expect(clientPage).toHaveURL(/\/cliente\/suporte\/[0-9a-f-]{36}$/);
  state.ticket = UUID.exec(clientPage.url())?.[0] ?? "";
  await expect(clientPage.getByTestId("sd-referencia")).toHaveText(/^SD-\d{4}-\d{6}$/);
  await expect(clientPage.locator("main")).toContainText("Primeira resposta prevista até");
});

test("H2-02 · isolamento multiempresa: outra organização não vê o pedido (UI e API)", async ({
  browser,
}) => {
  const page = await clientSignIn(browser, cx);
  await open(page, `/cliente/suporte/${state.ticket}`);
  await expect(page.locator("main")).toContainText("Página não encontrada");
  await expect(page.locator("main")).not.toContainText(SUBJECT);
  const bearer = await token(cx);
  for (const fn of ["sd_client_ticket", "sd_staff_ticket"]) {
    const direct = await rpc(bearer, fn, { p_ticket_id: state.ticket });
    expect(direct.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(direct.body)).not.toContain(SUBJECT);
  }
  await page.context().close();
});

test("H2-03 · agente N1 (aal2): fila, triagem, atribuição, tratamento, nota interna e resposta", async ({
  browser,
}) => {
  agentPage = await staffSignIn(browser, ag1);
  await open(agentPage, "/interno/suporte");
  await expect(agentPage.getByTestId("sd-fila-tabela")).toContainText(SUBJECT);
  await open(agentPage, `/interno/suporte/${state.ticket}`);
  await submit(agentPage, "sd-triagem-form", "Guardar triagem", "Triagem registada.");
  await agentPage.locator("#sd-atribuir-assigneeId").selectOption(ag1.userId);
  await submit(agentPage, "sd-atribuir", "Atribuir", "Atribuição registada.");
  await agentPage
    .getByTestId("sd-iniciar")
    .getByRole("button", { name: "Iniciar tratamento" })
    .click();
  await expect(agentPage.getByTestId("sd-aguardar")).toBeVisible();
  await agentPage.locator("#sd-nota-form-body").fill(NOTE);
  await submit(agentPage, "sd-nota-form", "Guardar nota", "Nota registada.");
  await agentPage.locator("#sd-agente-responder-body").fill(REPLY);
  await submit(agentPage, "sd-agente-responder", "Enviar resposta", "Resposta enviada.");
  await expect(agentPage.getByTestId("sd-cronologia")).toContainText(NOTE);
});

test("H2-04 · cliente vê a resposta pública, nunca a nota interna nem o agente", async () => {
  await open(clientPage, `/cliente/suporte/${state.ticket}`);
  await expect(clientPage.getByTestId("sd-mensagens")).toContainText(REPLY);
  await expect(clientPage.getByTestId("sd-mensagens")).toContainText("Equipa KILVORA");
  await expect(clientPage.locator("main")).not.toContainText(NOTE);
  await expect(clientPage.locator("main")).not.toContainText(ag1.email);
  const messages = await rpc(await token(cl), "sd_public_messages", { p_ticket_id: state.ticket });
  expect(JSON.stringify(messages.body)).not.toContain(NOTE);
});

test("H2-05 · N1 não resolve; escalonamento; N2 resolve; cliente confirma; CSAT único", async ({
  browser,
}) => {
  await open(agentPage, `/interno/suporte/${state.ticket}`);
  await agentPage.locator("#sd-resolver-form-solution").fill(SOLUTION);
  await agentPage
    .getByTestId("sd-resolver-form")
    .getByRole("button", { name: "Marcar como resolvido" })
    .click();
  await expect(agentPage.locator("#sd-resolver-form-estado")).toContainText("exige N2");
  await agentPage.locator("#sd-escalonar-form-level").selectOption("2");
  await agentPage.locator("#sd-escalonar-form-reason").fill("Exige análise de N2 (sintético).");
  await agentPage
    .getByTestId("sd-escalonar-form")
    .getByRole("button", { name: "Escalonar" })
    .click();
  await expect(agentPage.getByTestId("sd-escalonar-form")).toHaveCount(0);

  const n2 = await staffSignIn(browser, ag2);
  await open(n2, `/interno/suporte/${state.ticket}`);
  await expect(n2.getByTestId("sd-ficha")).toContainText("N2");
  await n2.locator("#sd-atribuir-assigneeId").selectOption(ag2.userId);
  await submit(n2, "sd-atribuir", "Atribuir", "Atribuição registada.");
  await n2.getByTestId("sd-iniciar").getByRole("button", { name: "Iniciar tratamento" }).click();
  await expect(n2.getByTestId("sd-resolver-form")).toBeVisible();
  await n2.locator("#sd-resolver-form-solution").fill(SOLUTION);
  await n2
    .getByTestId("sd-resolver-form")
    .getByRole("button", { name: "Marcar como resolvido" })
    .click();
  await expect(n2.getByTestId("sd-encerrar-form")).toBeVisible();

  await open(clientPage, `/cliente/suporte/${state.ticket}`);
  await expect(clientPage.getByTestId("sd-solucao")).toContainText(SOLUTION);
  await clientPage
    .getByTestId("sd-confirmar-form")
    .getByRole("button", { name: "Confirmar e encerrar" })
    .click();
  await expect(clientPage.getByTestId("sd-confirmar-form")).toHaveCount(0);
  await open(clientPage, `/cliente/suporte/${state.ticket}`);
  await expect(clientPage.getByTestId("sd-estado")).toContainText("Encerrado");
  await clientPage.locator("#sd-avaliar-form-rating").selectOption("5");
  await clientPage
    .getByTestId("sd-avaliar-form")
    .getByRole("button", { name: "Enviar avaliação" })
    .click();
  await expect(clientPage.getByTestId("sd-avaliar-form")).toHaveCount(0);
  const again = await rpc(await token(cl), "sd_submit_survey", {
    p_ticket_id: state.ticket,
    p_rating: 1,
    p_comment: null,
  });
  expect(again.status).toBeGreaterThanOrEqual(400);

  // Base de conhecimento: N1 escreve, N2 (outra pessoa) publica, o cliente encontra.
  await open(agentPage, "/interno/suporte/conhecimento");
  await agentPage.getByText("Novo artigo").click();
  await agentPage.locator("#kb-novo-slug").fill(KB_SLUG);
  await agentPage.locator("#kb-novo-title").fill(KB_TITLE);
  await agentPage.locator("#kb-novo-body").fill("Passos sintéticos para a falha no fecho (G2.H).");
  await agentPage.locator("#kb-novo-visibility").selectOption("publico");
  await submit(agentPage, "kb-novo", "Guardar rascunho", "Artigo guardado em rascunho.");
  await open(agentPage, "/interno/suporte/conhecimento");
  const item = agentPage.getByTestId("kb-artigos").locator("li", { hasText: KB_SLUG });
  await item.getByRole("button", { name: "Enviar para revisão" }).click();
  await expect(item).toContainText("Em revisão");
  await expect(item.getByRole("button", { name: "Aprovar e publicar" })).toHaveCount(0);
  await open(n2, "/interno/suporte/conhecimento");
  const review = n2.getByTestId("kb-artigos").locator("li", { hasText: KB_SLUG });
  await review.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(review).toContainText("Publicado");
  await open(clientPage, `/cliente/suporte?q=${encodeURIComponent(KB_TITLE)}`);
  await expect(clientPage.getByTestId("sd-kb-resultados")).toContainText(KB_TITLE);
  await n2.context().close();
});

test("H2-06 · regressão G1 dirigida: pedido comercial, organização e consola; Production isolada", async () => {
  // Pedido comercial (domínio G1) continua independente do suporte.
  await open(clientPage, "/cliente/pedidos/novo");
  await clientPage.locator("#pedido-tipo").selectOption("consultoria");
  await clientPage.locator("#pedido-assunto").fill(COMMERCIAL);
  await clientPage
    .locator("#pedido-descricao")
    .fill("Pedido comercial sintético (regressão G1, G2.H).");
  await clientPage.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(clientPage).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=criado$/);
  await open(clientPage, "/cliente");
  await expect(clientPage.getByRole("link", { name: COMMERCIAL })).toBeVisible();
  await expect(clientPage.locator("main")).not.toContainText(SUBJECT);
  await open(clientPage, "/cliente/organizacao");
  await expect(clientPage.locator("main")).toContainText("titular");
  // Agente de suporte sem papel na consola de pedidos comerciais não vê o pedido comercial.
  await open(agentPage, "/interno");
  await expect(agentPage.locator("main")).not.toContainText(COMMERCIAL);
  // Production: portal e suporte continuam desligados.
  for (const path of ["/cliente", "/cliente/suporte", "/interno", "/interno/suporte"]) {
    const prod = await fetch(`${PRODUCTION}${path}`, { redirect: "manual" });
    expect(prod.status).toBe(404);
  }
});
