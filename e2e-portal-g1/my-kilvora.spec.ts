import { randomUUID } from "node:crypto";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { type SyntheticUser, newRun } from "../e2e-portal/support/data";
import { messageIds, waitForVerifyLink } from "../e2e-portal/support/mailpit";
import {
  type StaffFixture,
  aal2Token,
  api,
  freshTotp,
  loadFixtures,
  passwordToken,
} from "../e2e-portal-a4/support";

/**
 * E2E REAIS do MY KILVORA (G1 + G1.R) numa instância Supabase LOCAL ISOLADA com M1–M5.
 * Só as lacunas: a pgTAP (M5, 164 asserções) já prova as regras na base e a Vitest as camadas
 * de domínio, serviço e acção. Aqui prova-se que a INTERFACE respeita essas regras, nos nove
 * cenários do G1 (o «portal desligado» fica nos testes dos layouts) e na visibilidade da G1.R.
 * Actores: titular A, membro B, admin (D13, aal2) e op2 (aal2). Só a chave publishable.
 */

test.describe.configure({ mode: "serial" });

const fx = loadFixtures();
const run = newRun();
const userA = run.user("g1a");
const userB = run.user("g1b");
const SUBJECT_A = `Pedido do titular G1 ${run.runId}`;
const SUBJECT_B = `Pedido do membro G1 ${run.runId}`;
const ORG_TWO = `Org Dois E2E ${run.runId}`;
const TEAM_CODE = `e2e-${run.runId}`.slice(0, 40);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

const TEXT = {
  notFound: "Página não encontrada",
  orgCreated: "Organização criada e seleccionada.",
  invited: "Convite criado.",
  memberNotice: "Como membro, vê os pedidos que criou nesta organização",
  ownOnly: "vê só os pedidos que criou",
  all: "vê todos os pedidos",
  grant: "Autorizar todos os pedidos",
  limit: "Limitar aos próprios pedidos",
  synthetic: "Dados de exemplo",
  subscriptionSaved: "Subscrição guardada.",
  capacityRequested: "Pedido de ampliação registado como pedido comercial",
  documentRegistered: "Documento registado.",
  fileUnavailable: "Ficheiro indisponível",
  unread: "Nova",
  teamCreated: "Equipa criada.",
  teamSaved: "Equipa actualizada.",
  roleGranted: "Papel atribuído.",
  roleRevoked: "Papel revogado.",
};

const state = {
  orgA1: "",
  orgTwo: "",
  orgB1: "",
  userB: "",
  ticketA: "",
  ticketB: "",
};
let contextA: BrowserContext;
let contextB: BrowserContext;
let pageA: Page;
let pageB: Page;
let adminPage: Page;

test.afterAll(async () => {
  await contextA?.close();
  await contextB?.close();
  await adminPage?.context().close();
});

async function waitStreamed(page: Page) {
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await waitStreamed(page);
}

async function expectNotFound(page: Page, path: string) {
  await open(page, path);
  await expect(page.locator("main")).toContainText(TEXT.notFound);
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

async function createTicket(page: Page, subject: string): Promise<string> {
  await open(page, "/cliente/pedidos/novo");
  await page.locator("#pedido-tipo").selectOption("consultoria");
  await page.locator("#pedido-assunto").fill(subject);
  await page.locator("#pedido-descricao").fill("Descrição sintética do pedido para os E2E do G1.");
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=criado$/);
  return UUID.exec(page.url())?.[0] ?? "";
}

/** Escolhe a organização activa pelo selector (validado no servidor). */
async function chooseOrganization(page: Page, accountId: string) {
  await open(page, "/cliente");
  await page.locator("#organizacao-activa-accountId").selectOption(accountId);
  await page.getByTestId("organizacao-activa").getByRole("button", { name: "Mudar" }).click();
  await expect(page.locator("#organizacao-activa-estado")).toHaveText(
    "Organização activa alterada.",
  );
}

/** Associações do próprio, lidas pela API com a sessão dele (como faria o cliente). */
async function myAccounts(user: SyntheticUser) {
  const token = await passwordToken(fx, user.email, user.password);
  const me = await api(fx, "/auth/v1/user", { token });
  const rows = await api(fx, "/rest/v1/rpc/my_organizations", {
    method: "POST",
    token,
    body: {},
  });
  return {
    userId: (me.body as { id: string }).id,
    orgs: rows.body as { account_id: string; name: string; member_role: string }[],
  };
}

test("G1-01 · várias organizações: criar, seleccionar e listar só os pedidos da activa", async ({
  browser,
}) => {
  contextA = await signUp(browser, userA);
  pageA = await contextA.newPage();
  state.ticketA = await createTicket(pageA, SUBJECT_A);

  await open(pageA, "/cliente/organizacao");
  await pageA.locator("#criar-organizacao-form-name").fill(ORG_TWO);
  await pageA.getByRole("button", { name: "Criar organização" }).click();
  await expect(pageA.locator("#criar-organizacao-form-estado")).toHaveText(TEXT.orgCreated);

  const accounts = await myAccounts(userA);
  state.orgA1 = accounts.orgs.find((o) => o.name === userA.company)?.account_id ?? "";
  state.orgTwo = accounts.orgs.find((o) => o.name === ORG_TWO)?.account_id ?? "";
  expect(state.orgA1).toMatch(UUID);
  expect(state.orgTwo).toMatch(UUID);

  // A nova organização ficou activa: o pedido de A1 não aparece no início.
  await open(pageA, "/cliente");
  await expect(pageA.locator("#organizacao-activa-accountId option")).toHaveCount(2);
  await expect(pageA.getByText(ORG_TWO).first()).toBeVisible();
  await expect(pageA.getByRole("link", { name: SUBJECT_A })).toHaveCount(0);

  await chooseOrganization(pageA, state.orgA1);
  await open(pageA, "/cliente");
  await expect(pageA.getByRole("link", { name: SUBJECT_A })).toBeVisible();
});

test("G1-02 · convite: o titular convida, o convidado aceita e passa a membro", async ({
  browser,
}) => {
  contextB = await signUp(browser, userB);
  pageB = await contextB.newPage();

  await open(pageA, "/cliente/organizacao");
  await pageA.locator("#convidar-email").fill(userB.email);
  await pageA.getByRole("button", { name: "Convidar" }).click();
  await expect(pageA.locator("#convidar-estado")).toHaveText(TEXT.invited);

  await open(pageB, "/cliente/organizacao");
  await pageB.locator('[data-testid^="aceitar-"]').getByRole("button", { name: "Aceitar" }).click();
  // Esperar pelo fim da Server Action (o convite sai da lista) antes de navegar.
  await expect(pageB.locator('[data-testid^="aceitar-"]')).toHaveCount(0);
  await open(pageB, "/cliente");
  await expect(
    pageB.locator("#organizacao-activa-accountId option", { hasText: `${userA.company} (membro)` }),
  ).toHaveCount(1);

  const accounts = await myAccounts(userB);
  state.userB = accounts.userId;
  state.orgB1 = accounts.orgs.find((o) => o.member_role === "titular")?.account_id ?? "";
  expect(accounts.orgs.map((o) => o.account_id)).toContain(state.orgA1);
});

test("G1-03 · G1.R: o membro vê só os seus pedidos, salvo autorização expressa do titular", async () => {
  await chooseOrganization(pageB, state.orgA1);
  await open(pageB, "/cliente");
  await expect(pageB.getByText(TEXT.memberNotice)).toBeVisible();
  await expect(pageB.getByRole("link", { name: SUBJECT_A })).toHaveCount(0);
  state.ticketB = await createTicket(pageB, SUBJECT_B);
  await open(pageB, "/cliente");
  await expect(pageB.getByRole("link", { name: SUBJECT_B })).toBeVisible();
  await expectNotFound(pageB, `/cliente/pedidos/${state.ticketA}`);
  await expect(pageB.locator("main")).not.toContainText(SUBJECT_A);

  // O titular vê os dois e autoriza expressamente o membro.
  await open(pageA, "/cliente");
  await expect(pageA.getByRole("link", { name: SUBJECT_B })).toBeVisible();
  await open(pageA, "/cliente/organizacao");
  const access = pageA.getByTestId(`acesso-${state.userB}`);
  await expect(pageA.locator("main")).toContainText(TEXT.ownOnly);
  await access.getByRole("button", { name: TEXT.grant }).click();
  await expect(access.getByRole("button", { name: TEXT.limit })).toBeVisible();
  await expect(pageA.locator("main")).toContainText(TEXT.all);

  await open(pageB, "/cliente");
  await expect(pageB.getByRole("link", { name: SUBJECT_A })).toBeVisible();
  await open(pageB, `/cliente/pedidos/${state.ticketA}`);
  await expect(pageB.locator("main")).toContainText(SUBJECT_A);

  // Retirar a autorização volta a limitar (efeito imediato, sem nova sessão).
  await access.getByRole("button", { name: TEXT.limit }).click();
  await expect(access.getByRole("button", { name: TEXT.grant })).toBeVisible();
  await open(pageB, "/cliente");
  await expect(pageB.getByRole("link", { name: SUBJECT_A })).toHaveCount(0);
  await expectNotFound(pageB, `/cliente/pedidos/${state.ticketA}`);
});

test("G1-04 · cookie da organização forjado: ignorado, sem erro nem fuga", async () => {
  for (const forged of [randomUUID(), state.orgTwo, "nao-e-um-uuid"]) {
    await contextB.addCookies([
      { name: "kg-org", value: forged, domain: "localhost", path: "/cliente" },
    ]);
    await open(pageB, "/cliente");
    // A primeira associação activa (titular primeiro) e nenhum dado da organização forjada.
    await expect(pageB.getByText(`${userB.company} (titular)`).first()).toBeVisible();
    await expect(pageB.locator("main")).not.toContainText(ORG_TWO);
    await expect(pageB.locator("main").getByRole("alert")).toHaveCount(0);
  }
});

test("G1-05 · ampliação: o titular pede (sintético); o membro não vê pedidos do titular", async ({
  browser,
}) => {
  adminPage = await staffSignIn(browser, fx.admin);
  await open(adminPage, `/interno/admin/organizacoes?conta=${state.orgA1}`);
  await adminPage.locator("#definir-subscricao-serviceCode").selectOption("hcm_starter");
  await adminPage.locator("#definir-subscricao-plan").fill("Exemplo E2E");
  await adminPage.locator("#definir-subscricao-licensesTotal").fill("10");
  await adminPage.locator("#definir-subscricao-licensesUsed").fill("8");
  await adminPage.locator("#definir-subscricao-status").selectOption("activa");
  await adminPage.getByRole("button", { name: "Guardar subscrição" }).click();
  await expect(adminPage.locator("#definir-subscricao-estado")).toHaveText(TEXT.subscriptionSaved);

  await open(pageA, "/cliente/servicos");
  await expect(pageA.getByText(TEXT.synthetic).first()).toBeVisible();
  await pageA.getByText("Pedir ampliação").first().click();
  const form = pageA.locator('[data-testid^="ampliar-"]');
  await form.locator('input[name="requestedTotal"]').fill("15");
  await form.locator('textarea[name="justification"]').fill("Novas contratações sintéticas.");
  await form.getByRole("button", { name: "Enviar pedido" }).click();
  // Com o pedido pendente, o formulário deixa de ser oferecido.
  await expect(pageA.locator('[data-testid^="ampliar-"]')).toHaveCount(0);
  await open(pageA, "/cliente/servicos");
  await expect(pageA.locator('section[aria-labelledby="ampliacoes-titulo"]')).toContainText(
    /KG-\d{4}-\d{6}/,
  );

  await chooseOrganization(pageB, state.orgA1);
  await open(pageB, "/cliente/servicos");
  await expect(pageB.getByText("Exemplo E2E").first()).toBeVisible();
  await expect(pageB.locator('[data-testid^="ampliar-"]')).toHaveCount(0);
  await expect(pageB.locator("#ampliacoes-titulo")).toHaveCount(0);
  await expect(pageB.locator("main").getByRole("alert")).toHaveCount(0);
});

test("G1-06 · documentos: registo pelo admin; titular vê 2, membro vê 1; sem ficheiros", async () => {
  for (const [title, visibility] of [
    [`Proposta E2E ${run.runId}`, "organizacao"],
    [`Contrato E2E ${run.runId}`, "titular"],
  ] as const) {
    await open(adminPage, `/interno/admin/organizacoes?conta=${state.orgA1}`);
    await adminPage.locator("#registar-documento-title").fill(title);
    await adminPage.locator("#registar-documento-category").selectOption("proposta");
    await adminPage.locator("#registar-documento-visibility").selectOption(visibility);
    await adminPage.getByTestId("registar-documento").getByRole("button").click();
    await expect(adminPage.locator("#registar-documento-estado")).toHaveText(
      TEXT.documentRegistered,
    );
  }
  await open(pageA, "/cliente/documentos");
  await expect(pageA.getByText(TEXT.fileUnavailable)).toHaveCount(2);
  await open(pageB, "/cliente/documentos");
  await expect(pageB.getByText(TEXT.fileUnavailable)).toHaveCount(1);
  await expect(pageB.locator("main")).not.toContainText(`Contrato E2E ${run.runId}`);
});

test("G1-07 · notificações: resposta da equipa → «Nova»; marcar lidas; membro sem autorização não vê", async () => {
  const adminToken = await aal2Token(fx, fx.admin);
  const reply = await api(fx, "/rest/v1/rpc/add_ticket_message", {
    method: "POST",
    token: adminToken,
    body: { p_ticket_id: state.ticketA, p_body: "Resposta sintética da equipa (E2E G1)." },
  });
  expect(reply.status).toBe(200);

  await open(pageA, "/cliente/notificacoes");
  await expect(pageA.getByText(TEXT.unread, { exact: true }).first()).toBeVisible();
  await pageA.getByRole("button", { name: "Marcar todas como lidas" }).click();
  await expect(pageA.getByText(TEXT.unread, { exact: true })).toHaveCount(0);

  await open(pageB, "/cliente/notificacoes");
  await expect(pageB.locator("main")).not.toContainText(SUBJECT_A);
});

test("G1-08 · equipas e papéis: admin gere; parceiro recusado; operador sem acesso", async ({
  browser,
}) => {
  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#criar-equipa-code").fill(TEAM_CODE);
  await adminPage.locator("#criar-equipa-name").fill(`Equipa E2E ${run.runId}`);
  await adminPage.locator("#criar-equipa-product").selectOption("hcm");
  await adminPage.getByTestId("criar-equipa").getByRole("button").click();
  await expect(adminPage.locator("#criar-equipa-estado")).toHaveText(TEXT.teamCreated);

  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#equipa-add-teamId").selectOption({ label: `Equipa E2E ${run.runId}` });
  await adminPage.locator("#equipa-add-userId").selectOption(fx.op2.userId);
  await adminPage.getByTestId("equipa-add").getByRole("button").click();
  await expect(adminPage.locator("#equipa-add-estado")).toHaveText(TEXT.teamSaved);

  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#atribuir-papel-userId").selectOption(fx.op2.userId);
  await adminPage.locator("#atribuir-papel-roleCode").selectOption("sd_n1");
  await adminPage.locator("#atribuir-papel-reason").fill("Atribuição sintética E2E G1.");
  await adminPage.getByTestId("atribuir-papel").getByRole("button").click();
  await expect(adminPage.locator("#atribuir-papel-estado")).toHaveText(TEXT.roleGranted);
  // A interface nem oferece papéis de parceiro: a recusa prova-se na RPC.
  await expect(adminPage.locator("#atribuir-papel-roleCode option[value='partner']")).toHaveCount(
    0,
  );
  const adminToken = await aal2Token(fx, fx.admin);
  const partner = await api(fx, "/rest/v1/rpc/admin_grant_role_assignment", {
    method: "POST",
    token: adminToken,
    body: {
      p_user_id: fx.op2.userId,
      p_role_code: "partner",
      p_team_id: null,
      p_reason: "Tentativa sintética de parceiro.",
    },
  });
  expect(partner.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(partner.body)).toContain("role_scope_unavailable");

  await open(adminPage, "/interno/admin/equipas");
  const revoke = adminPage.locator('[data-testid^="revogar-papel-"]').first();
  await revoke.locator('input[name="reason"]').fill("Revogação sintética E2E G1.");
  await revoke.getByRole("button").click();
  await expect(adminPage.locator('[data-testid^="revogar-papel-"]')).toHaveCount(0);
  await open(adminPage, "/interno/admin/equipas");
  await expect(adminPage.locator('[data-testid^="revogar-papel-"]')).toHaveCount(0);

  const op2 = await staffSignIn(browser, fx.op2);
  await expectNotFound(op2, "/interno/admin/equipas");
  await expectNotFound(op2, "/interno/admin/organizacoes");
  await op2.context().close();
});

test("G1-09 · revogação: o membro perde a organização e os pedidos (incluindo os seus)", async () => {
  await open(pageA, "/cliente/organizacao");
  await pageA
    .getByTestId(`remover-${state.userB}`)
    .getByRole("button", { name: "Remover" })
    .click();
  await expect(pageA.getByTestId(`remover-${state.userB}`)).toHaveCount(0);

  await open(pageB, "/cliente");
  await expect(pageB.locator("main")).not.toContainText(userA.company);
  await expectNotFound(pageB, `/cliente/pedidos/${state.ticketA}`);
  await expectNotFound(pageB, `/cliente/pedidos/${state.ticketB}`);
  const accounts = await myAccounts(userB);
  expect(accounts.orgs.map((o) => o.account_id)).toEqual([state.orgB1]);
});
