import { randomUUID } from "node:crypto";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { type SyntheticUser, newRun } from "../e2e-portal/support/data";
import { messageIds, waitForVerifyLink } from "../e2e-portal/support/mailpit";
import {
  type A4Fixtures,
  type StaffFixture,
  aal2Token,
  api,
  freshTotp,
  loadFixtures,
  passwordToken,
} from "../e2e-portal-a4/support";

/**
 * E2E REAIS do Service Desk (G2) numa instância Supabase LOCAL ISOLADA com M1–M6.
 * Só as lacunas: a pgTAP (M6, 178 asserções) prova as regras na base e a Vitest as camadas de
 * domínio, serviço e acção. Aqui prova-se que a INTERFACE respeita essas regras nas jornadas do
 * cliente, do agente N1, do gestor e do pessoal sem papel de suporte. Só a chave publishable.
 */

test.describe.configure({ mode: "serial" });

type G2Fixtures = A4Fixtures & {
  readonly ag1: StaffFixture;
  readonly ag2: StaffFixture;
  readonly mgr: StaffFixture;
  readonly op0: StaffFixture;
};
const fx = loadFixtures() as G2Fixtures;
const run = newRun();
const client = run.user("g2c");
const outsider = run.user("g2x");
const SUBJECT = `Falha no fecho G2 ${run.runId}`;
const REPLY = `Resposta pública do agente ${run.runId}`;
const NOTE = `Nota interna confidencial ${run.runId}`;
const SOLUTION = `Solução aplicada ${run.runId}`;
const KB_SLUG = `e2e-g2-${run.runId}`.toLowerCase().slice(0, 60);
const KB_TITLE = `Guia sintético ${run.runId}`;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const NOT_FOUND = "Página não encontrada";

const state = { ticket: "" };
let clientContext: BrowserContext;
let clientPage: Page;
let agentPage: Page;
let managerPage: Page;

test.afterAll(async () => {
  await clientContext?.close();
  await agentPage?.context().close();
  await managerPage?.context().close();
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function signUp(browser: Browser, user: SyntheticUser): Promise<BrowserContext> {
  const context = await browser.newContext();
  const page = await context.newPage();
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
  await page.close();
  return context;
}

async function staffSignIn(browser: Browser, staff: StaffFixture): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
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

/** Submete um formulário de acção e espera pela mensagem de sucesso no estado do formulário. */
async function submit(page: Page, formId: string, button: string, success: string) {
  await page.getByTestId(formId).getByRole("button", { name: button }).click();
  await expect(page.locator(`#${formId}-estado`)).toHaveText(success);
}

async function rpcStatus(token: string, fn: string, body: unknown) {
  return api(fx, `/rest/v1/rpc/${fn}`, { method: "POST", token, body });
}

test("G2-01 · cliente abre um incidente; anexos bloqueados; referência e prazo SLA visíveis", async ({
  browser,
}) => {
  clientContext = await signUp(browser, client);
  clientPage = await clientContext.newPage();
  await open(clientPage, "/cliente/suporte");
  await clientPage.getByTestId("sd-novo").click();
  await expect(clientPage).toHaveURL(/\/cliente\/suporte\/novo$/);
  await expect(clientPage.getByTestId("anexos-bloqueados")).toBeVisible();
  await expect(clientPage.locator('input[type="file"]')).toHaveCount(0);
  // RF05: o pedido comercial segue pelo circuito próprio (sem alterar contratos).
  await expect(
    clientPage.getByTestId("sd-encaminhamento-comercial").getByRole("link"),
  ).toHaveAttribute("href", "/cliente/pedidos/novo");

  await clientPage.locator("#sd-novo-pedido-serviceCode").selectOption("hcm_suporte");
  await clientPage.locator("#sd-novo-pedido-kind").selectOption("incidente");
  await clientPage.locator("#sd-novo-pedido-subject").fill(SUBJECT);
  await clientPage
    .locator("#sd-novo-pedido-description")
    .fill("O fecho do período falha sempre na etapa final (dados sintéticos).");
  await clientPage.locator("#sd-novo-pedido-impact").selectOption("alto");
  await clientPage.locator("#sd-novo-pedido-urgency").selectOption("media");
  await clientPage.getByRole("button", { name: "Abrir pedido" }).click();
  await expect(clientPage).toHaveURL(/\/cliente\/suporte\/[0-9a-f-]{36}$/);
  state.ticket = UUID.exec(clientPage.url())?.[0] ?? "";
  await expect(clientPage.getByTestId("sd-referencia")).toHaveText(/^SD-\d{4}-\d{6}$/);
  await expect(clientPage.getByTestId("sd-estado")).toContainText(/Aberto|Em triagem/);
  await expect(clientPage.locator("main")).toContainText("Primeira resposta prevista até");

  await open(clientPage, "/cliente/suporte");
  await expect(clientPage.getByTestId("sd-lista")).toContainText(SUBJECT);
});

test("G2-02 · isolamento: outra organização não vê o pedido (interface e API)", async ({
  browser,
}) => {
  const context = await signUp(browser, outsider);
  const page = await context.newPage();
  await open(page, `/cliente/suporte/${state.ticket}`);
  await expect(page.locator("main")).toContainText(NOT_FOUND);
  await expect(page.locator("main")).not.toContainText(SUBJECT);
  await open(page, "/cliente/suporte");
  await expect(page.locator("main")).not.toContainText(SUBJECT);

  const token = await passwordToken(fx, outsider.email, outsider.password);
  const direct = await rpcStatus(token, "sd_client_ticket", { p_ticket_id: state.ticket });
  expect(direct.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(direct.body)).not.toContain(SUBJECT);
  // O cliente não acede às funções do agente.
  const staffOnly = await rpcStatus(token, "sd_staff_ticket", { p_ticket_id: state.ticket });
  expect(staffOnly.status).toBeGreaterThanOrEqual(400);
  await context.close();
});

test("G2-03 · pessoal sem papel de suporte: sem acesso ao Agent Workspace", async ({ browser }) => {
  const page = await staffSignIn(browser, fx.op0);
  await open(page, "/interno/suporte");
  await expect(page.locator("main")).toContainText("papel de suporte");
  await expect(page.locator("main")).not.toContainText(SUBJECT);
  await open(page, `/interno/suporte/${state.ticket}`);
  await expect(page.locator("main")).not.toContainText(SUBJECT);
  const token = await aal2Token(fx, fx.op0);
  const direct = await rpcStatus(token, "sd_staff_ticket", { p_ticket_id: state.ticket });
  expect(direct.status).toBeGreaterThanOrEqual(400);
  await page.context().close();
});

test("G2-04 · agente N1 (aal2): fila, triagem, atribuição, tratamento, nota interna e resposta", async ({
  browser,
}) => {
  agentPage = await staffSignIn(browser, fx.ag1);
  await open(agentPage, "/interno/suporte");
  await expect(agentPage.getByTestId("sd-contexto")).toContainText("N1");
  await expect(agentPage.getByTestId("sd-fila-tabela")).toContainText(SUBJECT);
  await agentPage.getByTestId("sd-fila-tabela").locator(`a[href$="${state.ticket}"]`).click();
  await expect(agentPage).toHaveURL(new RegExp(`/interno/suporte/${state.ticket}$`));
  await expect(agentPage.getByText("A carregar…")).toHaveCount(0);

  await submit(agentPage, "sd-triagem-form", "Guardar triagem", "Triagem registada.");
  await agentPage.locator("#sd-atribuir-assigneeId").selectOption(fx.ag1.userId);
  await submit(agentPage, "sd-atribuir", "Atribuir", "Atribuição registada.");
  // Transições que mudam o estado: o formulário dá lugar ao seguinte (efeito verificado).
  await agentPage
    .getByTestId("sd-iniciar")
    .getByRole("button", { name: "Iniciar tratamento" })
    .click();
  await expect(agentPage.getByTestId("sd-aguardar")).toBeVisible();
  await agentPage.locator("#sd-nota-form-body").fill(NOTE);
  await submit(agentPage, "sd-nota-form", "Guardar nota", "Nota registada.");
  await expect(agentPage.getByTestId("anexos-bloqueados")).toBeVisible();
  await agentPage.locator("#sd-agente-responder-body").fill(REPLY);
  await submit(agentPage, "sd-agente-responder", "Enviar resposta", "Resposta enviada.");
  await expect(agentPage.getByTestId("sd-cronologia")).toContainText(NOTE);
  await expect(agentPage.getByTestId("sd-cronologia")).toContainText(REPLY);
});

test("G2-05 · cliente vê a resposta pública, nunca a nota interna nem o responsável", async () => {
  await open(clientPage, `/cliente/suporte/${state.ticket}`);
  await expect(clientPage.getByTestId("sd-mensagens")).toContainText(REPLY);
  await expect(clientPage.getByTestId("sd-mensagens")).toContainText("Equipa KILVORA");
  await expect(clientPage.locator("main")).not.toContainText(NOTE);
  await expect(clientPage.locator("main")).not.toContainText(fx.ag1.email);
  await expect(clientPage.locator("main")).toContainText("Primeira resposta em");
  const token = await passwordToken(fx, client.email, client.password);
  const messages = await rpcStatus(token, "sd_public_messages", { p_ticket_id: state.ticket });
  expect(JSON.stringify(messages.body)).not.toContain(NOTE);
});

test("G2-06 · N1 não resolve; escalonamento; N2 resolve; cliente confirma; CSAT único", async ({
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
  // Acima do seu nível, o N1 passa a só leitura: os formulários de trabalho desaparecem.
  await expect(agentPage.getByTestId("sd-escalonar-form")).toHaveCount(0);
  await expect(agentPage.getByTestId("sd-ficha")).toContainText("N2");
  await expect(agentPage.getByTestId("sd-resolver-form")).toHaveCount(0);

  // O N2 da equipa assume o pedido escalonado, trata-o e resolve-o.
  const n2Page = await staffSignIn(browser, fx.ag2);
  await open(n2Page, `/interno/suporte/${state.ticket}`);
  await expect(n2Page.getByTestId("sd-ficha")).toContainText("N2");
  await n2Page.locator("#sd-atribuir-assigneeId").selectOption(fx.ag2.userId);
  await submit(n2Page, "sd-atribuir", "Atribuir", "Atribuição registada.");
  await n2Page
    .getByTestId("sd-iniciar")
    .getByRole("button", { name: "Iniciar tratamento" })
    .click();
  await expect(n2Page.getByTestId("sd-resolver-form")).toBeVisible();
  await n2Page.locator("#sd-resolver-form-solution").fill(SOLUTION);
  await n2Page
    .getByTestId("sd-resolver-form")
    .getByRole("button", { name: "Marcar como resolvido" })
    .click();
  await expect(n2Page.getByTestId("sd-encerrar-form")).toBeVisible();
  await n2Page.context().close();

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
  // Segunda avaliação do mesmo ciclo recusada na base.
  const token = await passwordToken(fx, client.email, client.password);
  const again = await rpcStatus(token, "sd_submit_survey", {
    p_ticket_id: state.ticket,
    p_rating: 1,
    p_comment: null,
  });
  expect(again.status).toBeGreaterThanOrEqual(400);
});

test("G2-07 · base de conhecimento: rascunho → revisão por outro → publicado e pesquisável", async ({
  browser,
}) => {
  await open(agentPage, "/interno/suporte/conhecimento");
  await agentPage.getByText("Novo artigo").click();
  await agentPage.locator("#kb-novo-slug").fill(KB_SLUG);
  await agentPage.locator("#kb-novo-title").fill(KB_TITLE);
  await agentPage
    .locator("#kb-novo-body")
    .fill("Passos sintéticos para resolver a falha no fecho do período.");
  await agentPage.locator("#kb-novo-visibility").selectOption("publico");
  await submit(agentPage, "kb-novo", "Guardar rascunho", "Artigo guardado em rascunho.");
  await open(agentPage, "/interno/suporte/conhecimento");
  const item = agentPage.getByTestId("kb-artigos").locator("li", { hasText: KB_SLUG });
  await item.getByRole("button", { name: "Enviar para revisão" }).click();
  await expect(item).toContainText("Em revisão");
  // O autor não pode aprovar o próprio artigo.
  await expect(item.getByRole("button", { name: "Aprovar e publicar" })).toHaveCount(0);

  // Antes da publicação, o cliente não o encontra.
  await open(clientPage, `/cliente/suporte?q=${encodeURIComponent(KB_TITLE)}`);
  await expect(clientPage.locator("main")).not.toContainText(KB_TITLE);

  managerPage = await staffSignIn(browser, fx.mgr);
  await open(managerPage, "/interno/suporte/conhecimento");
  const review = managerPage.getByTestId("kb-artigos").locator("li", { hasText: KB_SLUG });
  await review.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(review).toContainText("Publicado");

  await open(clientPage, `/cliente/suporte?q=${encodeURIComponent(KB_TITLE)}`);
  await expect(clientPage.getByTestId("sd-kb-resultados")).toContainText(KB_TITLE);
  await open(clientPage, `/cliente/suporte/conhecimento/${KB_SLUG}`);
  await expect(clientPage.getByTestId("sd-artigo")).toContainText("Passos sintéticos");
});

test("G2-08 · gestor: indicadores, monitorização SLA manual e notificações internas", async () => {
  await open(managerPage, "/interno/suporte");
  await expect(managerPage.getByTestId("sd-indicadores")).toContainText("CSAT");
  await expect(managerPage.getByTestId("sd-indicadores")).toContainText("Backlog");
  await submit(managerPage, "sd-monitorizar", "Verificar prazos agora", "Monitorização concluída.");
  // O agente N1 não executa a monitorização (função de gestão).
  const token = await aal2Token(fx, fx.ag1);
  const denied = await rpcStatus(token, "sd_sla_scan", {});
  expect(denied.status).toBeGreaterThanOrEqual(400);
  // Notificações internas do cliente (resposta, resolução) visíveis na caixa do portal.
  await open(clientPage, "/cliente/suporte");
  await expect(clientPage.getByTestId("sd-notificacoes-lista")).toBeVisible();
  // Um identificador inexistente devolve a página neutra.
  await open(managerPage, `/interno/suporte/${randomUUID()}`);
  await expect(managerPage.locator("main")).not.toContainText(SUBJECT);
});
