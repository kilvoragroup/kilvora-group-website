import { readFileSync } from "node:fs";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { freshTotp } from "../e2e-portal-a4/support";

import { type HostedFixtures, api, previewContext } from "./support";

/**
 * E2E ALOJADO A4/A5 + G1 administrativo (G1.H.FINAL): Preview `homologacao` + Supabase de
 * homologação, depois do D13 institucional. Só as lacunas: a lógica está provada localmente
 * (pgTAP 477; E2E A4, A5 e G1) e o lado do cliente no alojado (11/11).
 *
 * Plano mínimo (dados sintéticos permanentes, mas inertes no fim): 1 admin de teste (ta, papel
 * dado pelo admin institucional), 1 operador (op, provisionado pelo ta), 1 cliente (cl) e no
 * máximo 3 pedidos (T1, T2 e o pedido comercial da ampliação). Só a chave publishable.
 */

test.describe.configure({ mode: "serial" });

type Actor = { email: string; password: string; userId: string; totpSecret?: string };

function load() {
  if (process.env.E2E_PORTAL_RUN !== "1") throw new Error("E2E alojado: exige E2E_PORTAL_RUN=1.");
  const staff = JSON.parse(readFileSync(process.env.E2E_HOSTED_STAFF ?? "", "utf8")) as Record<
    "ta" | "op" | "cl",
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

const { fx, ta, op, cl } = load();
const RUN = Date.now().toString(36);
const SUBJECT_T1 = `Website G1HF ${RUN}`;
const SUBJECT_T2 = `Consultoria G1HF ${RUN}`;
const NOTE = `NOTA-INTERNA-${RUN}`;
const EVIDENCE = `PROP-E2E-${RUN}`;
const STAFF_MESSAGE = `Estamos a preparar a proposta ${RUN}.`;
const PROVISION_EMAIL = "e2e-g1hf-prov@e2e.example.test";
const TEAM_CODE = `e2e-g1hf-${RUN}`;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

const TEXT = {
  notFound: "Página não encontrada",
  mfaTitle: "Verificação em dois passos",
  consoleTitle: "Consola interna — pedidos",
  sent: "Mensagem enviada.",
  noteAdded: "Nota interna adicionada.",
  evidenceRequired: "Indique a referência da evidência",
  unassigned: "Sem operador atribuído",
  team: "Equipa KILVORA",
  assigned: "Atribuição actualizada.",
  provisioned: "Provisionamento registado. Guarde o número:",
  already: "Já existe um provisionamento pendente",
  cancelled: "Provisionamento cancelado.",
  neutral: "Não encontrámos o que procura.",
  reasonRequired: "Indique o motivo.",
  subscriptionSaved: "Subscrição guardada.",
  documentRegistered: "Documento registado.",
  fileUnavailable: "Ficheiro indisponível",
  unread: "Nova",
  teamCreated: "Equipa criada.",
  teamSaved: "Equipa actualizada.",
  roleGranted: "Papel atribuído.",
};

const state = { t1: "", t2: "", org: "", provisioningId: "", opSecret: "" };
let clientContext: BrowserContext;
let clientPage: Page;
let adminPage: Page;

test.afterAll(async () => {
  await clientContext?.close();
  await adminPage?.context().close();
});

async function waitStreamed(page: Page) {
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await waitStreamed(page);
}

async function signIn(page: Page, actor: Actor, next: string) {
  await page.goto(`/cliente/entrar?next=${encodeURIComponent(next)}`);
  await page.locator("#entrar-email").fill(actor.email);
  await page.locator("#entrar-palavra-passe").fill(actor.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function staffSignIn(browser: Browser, actor: Actor): Promise<Page> {
  const page = await (await previewContext(browser, fx)).newPage();
  await signIn(page, actor, "/interno");
  await expect(page).toHaveURL(/\/interno\/mfa$/);
  await page.locator("#mfa-codigo").fill(await freshTotp(actor.totpSecret ?? ""));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/interno$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.consoleTitle);
  return page;
}

async function expectNotFound(page: Page, path: string, hidden: string[] = []) {
  await open(page, path);
  const body = await page.locator("main").innerText();
  expect(body).toContain(TEXT.notFound);
  for (const value of hidden) expect(body).not.toContain(value);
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

async function aal2(actor: Actor): Promise<string> {
  const aal1 = await token(actor);
  const user = await api(fx, "/auth/v1/user", { token: aal1 });
  const factor = ((user.body as { factors?: { id: string; status: string }[] }).factors ?? []).find(
    (f) => f.status === "verified",
  );
  if (!factor) throw new Error("E2E alojado: sem factor verificado.");
  const challenge = await api(fx, `/auth/v1/factors/${factor.id}/challenge`, {
    method: "POST",
    token: aal1,
    body: {},
  });
  const verified = await api(fx, `/auth/v1/factors/${factor.id}/verify`, {
    method: "POST",
    token: aal1,
    body: {
      challenge_id: (challenge.body as { id: string }).id,
      code: await freshTotp(actor.totpSecret ?? ""),
    },
  });
  const value = (verified.body as { access_token?: string }).access_token;
  if (!value) throw new Error(`E2E alojado: TOTP falhou (${verified.status}).`);
  return value;
}

const rpc = (bearer: string, fn: string, body: unknown) =>
  api(fx, `/rest/v1/rpc/${fn}`, { method: "POST", token: bearer, body });

const row = (page: Page, userId: string) => page.getByTestId(`perfil-${userId}`);

async function createTicket(page: Page, type: string, subject: string, plan?: string) {
  await page.goto("/cliente/pedidos/novo");
  await page.locator("#pedido-tipo").selectOption(type);
  if (plan) await page.locator(`input[name="planId"][value="${plan}"]`).check();
  await page.locator("#pedido-assunto").fill(subject);
  await page.locator("#pedido-descricao").fill("Descrição sintética do pedido (E2E G1.H.FINAL).");
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page).toHaveURL(/\/cliente\/pedidos\/[0-9a-f-]{36}\?aviso=criado$/);
  return UUID.exec(page.url())?.[0] ?? "";
}

async function transition(page: Page, to: string, label: string, evidence?: string) {
  await page.locator("#transicao-destino").selectOption(to);
  if (evidence !== undefined) await page.locator("#transicao-evidencia").fill(evidence);
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.locator("dl")).toContainText(label);
}

test("X-01 · A4-01/A5-01: sem sessão exige entrada; cliente cria T1 e T2 e não acede à consola", async ({
  browser,
}) => {
  const anonymous = await (await previewContext(browser, fx)).newPage();
  await anonymous.goto("/interno");
  await expect(anonymous).toHaveURL(/\/cliente\/entrar\?next=%2Finterno/);
  await anonymous.context().close();

  clientContext = await previewContext(browser, fx);
  clientPage = await clientContext.newPage();
  await signIn(clientPage, cl, "/cliente");
  await expect(clientPage).toHaveURL(/\/cliente$/);
  state.t1 = await createTicket(clientPage, "desenvolvimento_websites", SUBJECT_T1, "premium");
  state.t2 = await createTicket(clientPage, "consultoria", SUBJECT_T2);
  expect(state.t1 && state.t2).toBeTruthy();
  await expectNotFound(clientPage, "/interno", [SUBJECT_T1]);
  await expectNotFound(clientPage, "/interno/admin");
  await expectNotFound(clientPage, `/interno/pedidos/${state.t1}`, [SUBJECT_T1]);
});

test("X-02 · A5/A4-03: admin de teste (aal2) dá o papel de operador e atribui T1; sem aal2 a base nega", async ({
  browser,
}) => {
  adminPage = await staffSignIn(browser, ta);
  await expect(adminPage.getByRole("link", { name: "Administração" })).toBeVisible();

  await open(adminPage, "/interno/admin");
  const form = adminPage.getByTestId(`dar-${op.userId}`);
  await form.locator("select").selectOption("operador");
  await form.getByRole("button", { name: "Dar papel" }).click();
  await expect(row(adminPage, op.userId)).toContainText("Operador");

  const denied = await rpc(await token(ta), "assign_ticket", {
    p_ticket_id: state.t1,
    p_operator_id: op.userId,
  });
  expect(denied.status).toBeGreaterThanOrEqual(400);

  await open(adminPage, `/interno/pedidos/${state.t1}`);
  await adminPage.locator("#atribuicao-operador").selectOption(op.userId);
  await adminPage.getByRole("button", { name: "Guardar atribuição" }).click();
  await expect(adminPage.locator("#atribuicao-estado")).toHaveText(TEXT.assigned);
});

test("X-03 · A4-04: operador sem MFA bloqueado (UI e API) e inscreve TOTP até aal2", async ({
  browser,
}) => {
  const page = await (await previewContext(browser, fx)).newPage();
  await signIn(page, op, "/interno");
  await expect(page).toHaveURL(/\/interno\/mfa$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.mfaTitle);
  await page.goto(`/interno/pedidos/${state.t1}`);
  await expect(page).toHaveURL(/\/interno\/mfa$/);

  const aal1 = await token(op);
  expect(await api(fx, `/rest/v1/tickets?select=id&id=eq.${state.t1}`, { token: aal1 })).toEqual({
    status: 200,
    body: [],
  });
  const events = await rpc(aal1, "staff_ticket_events", { p_ticket_id: state.t1 });
  expect(JSON.stringify(events.body)).toContain("PT404");

  await page.getByRole("button", { name: "Gerar código QR" }).click();
  await expect(page.locator("#mfa-segredo")).toBeVisible();
  state.opSecret = (await page.locator("#mfa-segredo").innerText()).replace(/\s+/g, "");
  await page.locator("#mfa-codigo").fill("000000");
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.locator("#mfa-mensagem")).toContainText("Código inválido");
  await page.locator("#mfa-codigo").fill(await freshTotp(state.opSecret));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/interno$/);
  await waitStreamed(page);
  await expect(page.getByRole("link", { name: SUBJECT_T1 })).toBeVisible();
  await expect(page.getByText(SUBJECT_T2)).toHaveCount(0);
  await page.context().close();
  op.totpSecret = state.opSecret;
});

test("X-04 · A4-05: operador trabalha T1 — transições, mensagem, nota e evidência", async ({
  browser,
}) => {
  const page = await staffSignIn(browser, op);
  await open(page, `/interno/pedidos/${state.t1}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SUBJECT_T1);
  await transition(page, "em_analise", "Em análise");
  await page.locator("#staff-mensagem-corpo").fill(STAFF_MESSAGE);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.locator("#staff-mensagem-estado")).toHaveText(TEXT.sent);
  await page.locator("#nota-corpo").fill(NOTE);
  await page.getByRole("button", { name: "Adicionar nota" }).click();
  await expect(page.locator("#nota-estado")).toHaveText(TEXT.noteAdded);
  await transition(page, "em_preparacao_proposta", "Proposta em preparação");
  await transition(page, "proposta_enviada", "Proposta enviada");
  await page.locator("#transicao-destino").selectOption("aceite");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.locator("#transicao-evidencia-erro")).toContainText(TEXT.evidenceRequired);
  await transition(page, "aceite", "Aceite", EVIDENCE);
  await expect(page.locator('section[aria-labelledby="staff-historico"]')).toContainText(
    `Evidência: ${EVIDENCE}`,
  );
  await page.context().close();
});

test("X-05 · A4-06/A5-02: operador não vê T2 nem administra (UI e RPC)", async ({ browser }) => {
  const page = await staffSignIn(browser, op);
  await expect(page.getByRole("link", { name: "Administração" })).toHaveCount(0);
  await expectNotFound(page, `/interno/pedidos/${state.t2}`, [SUBJECT_T2]);
  await expectNotFound(page, "/interno/admin");
  await expectNotFound(page, "/interno/admin/auditoria");
  await page.context().close();

  const bearer = await aal2(op);
  expect(await api(fx, `/rest/v1/tickets?select=id&id=eq.${state.t2}`, { token: bearer })).toEqual({
    status: 200,
    body: [],
  });
  for (const [fn, body] of [
    ["add_internal_note", { p_ticket_id: state.t2, p_body: "intrusão" }],
    ["assign_ticket", { p_ticket_id: state.t2, p_operator_id: op.userId }],
    ["admin_audit_log", {}],
    ["grant_role", { p_user_id: op.userId, p_role: "admin" }],
    ["admin_provision_staff", { p_email: PROVISION_EMAIL }],
  ] as const) {
    const result = await rpc(bearer, fn, body);
    expect(result.status, fn).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(result.body), fn).toContain("PT404");
  }
});

test("X-06 · A4-08: admin vê todos os pedidos, a nota e a evidência", async () => {
  await open(adminPage, "/interno");
  await expect(adminPage.getByRole("link", { name: SUBJECT_T1 })).toBeVisible();
  await expect(adminPage.locator("li").filter({ hasText: SUBJECT_T2 })).toContainText(
    TEXT.unassigned,
  );
  await open(adminPage, `/interno/pedidos/${state.t1}`);
  await expect(adminPage.getByText(NOTE)).toBeVisible();
  await expect(adminPage.getByText(`Evidência: ${EVIDENCE}`)).toBeVisible();
});

test("X-07 · A4-09/G1-07: cliente vê o progresso e a notificação; nunca dados internos", async () => {
  await open(clientPage, `/cliente/pedidos/${state.t1}`);
  await expect(clientPage.locator("dl")).toContainText("Aceite");
  await expect(clientPage.locator("li").filter({ hasText: STAFF_MESSAGE })).toContainText(
    TEXT.team,
  );

  const html = await (
    await clientContext.request.get(`${fx.previewUrl}/cliente/pedidos/${state.t1}`, {
      headers: { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? "" },
      maxRedirects: 0,
    })
  ).text();
  for (const hidden of [NOTE, EVIDENCE, "evidence_ref", op.userId, op.email, ta.userId]) {
    expect(html).not.toContain(hidden);
  }
  const bearer = await token(cl);
  expect(
    await api(fx, `/rest/v1/ticket_internal_notes?select=id&ticket_id=eq.${state.t1}`, {
      token: bearer,
    }),
  ).toEqual({ status: 200, body: [] });
  const events = await rpc(bearer, "staff_ticket_events", { p_ticket_id: state.t1 });
  expect(JSON.stringify(events.body)).toContain("PT404");

  await open(clientPage, "/cliente/notificacoes");
  await expect(clientPage.getByText(TEXT.unread, { exact: true }).first()).toBeVisible();
  await clientPage.getByRole("button", { name: "Marcar todas como lidas" }).click();
  await expect(clientPage.getByText(TEXT.unread, { exact: true })).toHaveCount(0);
});

test("X-08 · A5-08: cliente cancela T2; admin reabre com motivo obrigatório", async () => {
  await open(clientPage, `/cliente/pedidos/${state.t2}`);
  await clientPage.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(clientPage.locator("dl")).toContainText("Cancelado");

  await open(adminPage, `/interno/pedidos/${state.t2}`);
  await adminPage.getByRole("button", { name: "Reabrir" }).click();
  await expect(adminPage.locator("#reabrir-motivo-erro")).toHaveText(TEXT.reasonRequired);
  await adminPage.locator("#reabrir-motivo").fill(`Reavaliação ${RUN}`);
  await adminPage.getByRole("button", { name: "Reabrir" }).click();
  await expect(adminPage.locator("dl")).toContainText("Em análise");

  await open(clientPage, `/cliente/pedidos/${state.t2}`);
  const history = clientPage.locator('section[aria-labelledby="pedido-historico-titulo"]');
  await expect(history).toContainText("Pedido reaberto");
});

test("X-09 · A5-04/05: revogar o operador retira-lhe T1; suspender bloqueia; repor", async ({
  browser,
}) => {
  await open(adminPage, "/interno/admin");
  await row(adminPage, op.userId).getByRole("button", { name: "Retirar Operador" }).click();
  await expect(row(adminPage, op.userId)).toContainText("sem papel");
  const ticket = await api(fx, `/rest/v1/tickets?select=assigned_operator_id&id=eq.${state.t1}`, {
    token: await aal2(ta),
  });
  expect(ticket.body).toEqual([{ assigned_operator_id: null }]);

  const form = adminPage.getByTestId(`dar-${op.userId}`);
  await form.locator("select").selectOption("operador");
  await form.getByRole("button", { name: "Dar papel" }).click();
  await expect(row(adminPage, op.userId)).toContainText("Operador");

  await row(adminPage, op.userId).getByRole("button", { name: "Suspender" }).click();
  await expect(row(adminPage, op.userId)).toContainText("Suspenso");
  const page = await (await previewContext(browser, fx)).newPage();
  await signIn(page, op, "/interno");
  await waitStreamed(page);
  await expect(page.locator("main")).toContainText(TEXT.notFound);
  await page.context().close();
  await row(adminPage, op.userId).getByRole("button", { name: "Reactivar" }).click();
  await expect(row(adminPage, op.userId)).toContainText("Activo");
});

test("X-10 · A5-06: auto-protecção do admin (UI e RPC)", async () => {
  const self = row(adminPage, ta.userId);
  await expect(self).toContainText("(você)");
  await expect(self.getByRole("button")).toHaveCount(0);
  const bearer = await aal2(ta);
  for (const [fn, body, reason] of [
    ["revoke_role", { p_user_id: ta.userId, p_role: "admin" }, "self_revoke_forbidden"],
    [
      "admin_set_profile_status",
      { p_user_id: ta.userId, p_status: "suspenso" },
      "self_status_change_forbidden",
    ],
  ] as const) {
    const result = await rpc(bearer, fn, body);
    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(result.body)).toContain(reason);
  }
});

test("X-11 · A5-07: provisionamento — registar, duplicado recusado, cancelar", async () => {
  await adminPage.locator("#provisionar-email").fill(PROVISION_EMAIL);
  await adminPage.getByRole("button", { name: "Provisionar" }).click();
  const message = adminPage.locator("#provisionar-estado");
  await expect(message).toContainText(TEXT.provisioned);
  state.provisioningId = /(\d+)\s*$/.exec(await message.innerText())?.[1] ?? "";
  expect(state.provisioningId).toMatch(/^\d+$/);
  await adminPage.locator("#provisionar-email").fill(PROVISION_EMAIL.toUpperCase());
  await adminPage.getByRole("button", { name: "Provisionar" }).click();
  await expect(message).toContainText(TEXT.already);

  const cancel = adminPage.locator("#cancelar-prov-estado");
  await adminPage.locator("#cancelar-prov-id").fill(state.provisioningId);
  await adminPage.getByRole("button", { name: "Cancelar provisionamento" }).click();
  await expect(cancel).toHaveText(TEXT.cancelled);
  await adminPage.locator("#cancelar-prov-id").fill(state.provisioningId);
  await adminPage.getByRole("button", { name: "Cancelar provisionamento" }).click();
  await expect(cancel).toHaveText(TEXT.neutral);
});

test("X-12 · G1-05: subscrição sintética, pedido de ampliação do titular e decisão do admin", async () => {
  const orgs = await rpc(await token(cl), "my_organizations", {});
  state.org =
    (orgs.body as { account_id: string; member_role: string }[]).find(
      (o) => o.member_role === "titular",
    )?.account_id ?? "";
  expect(state.org).toMatch(UUID);

  await open(adminPage, `/interno/admin/organizacoes?conta=${state.org}`);
  await adminPage.locator("#definir-subscricao-serviceCode").selectOption("hcm_starter");
  await adminPage.locator("#definir-subscricao-plan").fill("Exemplo E2E");
  await adminPage.locator("#definir-subscricao-licensesTotal").fill("10");
  await adminPage.locator("#definir-subscricao-licensesUsed").fill("8");
  await adminPage.locator("#definir-subscricao-status").selectOption("activa");
  await adminPage.getByRole("button", { name: "Guardar subscrição" }).click();
  await expect(adminPage.locator("#definir-subscricao-estado")).toHaveText(TEXT.subscriptionSaved);

  await open(clientPage, "/cliente/servicos");
  await clientPage.getByText("Pedir ampliação").first().click();
  const form = clientPage.locator('[data-testid^="ampliar-"]');
  await form.locator('input[name="requestedTotal"]').fill("15");
  await form.locator('textarea[name="justification"]').fill("Novas contratações sintéticas.");
  await form.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(clientPage.locator('[data-testid^="ampliar-"]')).toHaveCount(0);

  await open(adminPage, "/interno/admin/organizacoes");
  const decide = adminPage.locator('[data-testid^="decidir-"]').first();
  await decide.locator('select[name="decision"]').selectOption("aprovado");
  await decide.getByRole("button", { name: "Registar decisão" }).click();
  await expect(adminPage.locator('[data-testid^="decidir-"]')).toHaveCount(0);
});

test("X-13 · G1-06: documento registado pelo admin; cliente vê o registo, sem ficheiro", async () => {
  await open(adminPage, `/interno/admin/organizacoes?conta=${state.org}`);
  await adminPage.locator("#registar-documento-title").fill(`Proposta E2E ${RUN}`);
  await adminPage.locator("#registar-documento-category").selectOption("proposta");
  await adminPage.locator("#registar-documento-visibility").selectOption("organizacao");
  await adminPage.getByTestId("registar-documento").getByRole("button").click();
  await expect(adminPage.locator("#registar-documento-estado")).toHaveText(TEXT.documentRegistered);
  await open(clientPage, "/cliente/documentos");
  await expect(clientPage.getByText(TEXT.fileUnavailable)).toHaveCount(1);
});

test("X-14 · G1-08: equipas e papéis granulares; parceiro recusado; operador sem acesso", async ({
  browser,
}) => {
  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#criar-equipa-code").fill(TEAM_CODE);
  await adminPage.locator("#criar-equipa-name").fill(`Equipa E2E ${RUN}`);
  await adminPage.locator("#criar-equipa-product").selectOption("hcm");
  await adminPage.getByTestId("criar-equipa").getByRole("button").click();
  await expect(adminPage.locator("#criar-equipa-estado")).toHaveText(TEXT.teamCreated);

  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#equipa-add-teamId").selectOption({ label: `Equipa E2E ${RUN}` });
  await adminPage.locator("#equipa-add-userId").selectOption(op.userId);
  await adminPage.getByTestId("equipa-add").getByRole("button").click();
  await expect(adminPage.locator("#equipa-add-estado")).toHaveText(TEXT.teamSaved);

  await open(adminPage, "/interno/admin/equipas");
  await adminPage.locator("#atribuir-papel-userId").selectOption(op.userId);
  await adminPage.locator("#atribuir-papel-roleCode").selectOption("sd_n1");
  await adminPage.locator("#atribuir-papel-reason").fill("Atribuição sintética E2E G1.H.FINAL.");
  await adminPage.getByTestId("atribuir-papel").getByRole("button").click();
  await expect(adminPage.locator("#atribuir-papel-estado")).toHaveText(TEXT.roleGranted);
  await expect(adminPage.locator("#atribuir-papel-roleCode option[value='partner']")).toHaveCount(
    0,
  );
  const partner = await rpc(await aal2(ta), "admin_grant_role_assignment", {
    p_user_id: op.userId,
    p_role_code: "partner",
    p_team_id: null,
    p_reason: "Tentativa sintética de parceiro.",
  });
  expect(partner.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(partner.body)).toContain("role_scope_unavailable");

  await open(adminPage, "/interno/admin/equipas");
  const revoke = adminPage.locator('[data-testid^="revogar-papel-"]').first();
  await revoke.locator('input[name="reason"]').fill("Revogação sintética E2E G1.H.FINAL.");
  await revoke.getByRole("button").click();
  await expect(adminPage.locator('[data-testid^="revogar-papel-"]')).toHaveCount(0);

  const page = await staffSignIn(browser, op);
  await expectNotFound(page, "/interno/admin/equipas");
  await expectNotFound(page, "/interno/admin/organizacoes");
  await page.context().close();
});

test("X-15 · A5-09: auditoria regista e filtra; cliente sem eventos internos", async () => {
  await open(adminPage, "/interno/admin/auditoria");
  const main = adminPage.locator("main");
  for (const action of [
    "ticket_assigned",
    "role_revoked",
    "role_granted",
    "profile_status_changed",
    "staff_provisioned",
    "staff_provisioning_cancelled",
    "ticket_reopened",
  ]) {
    await expect(main).toContainText(action);
  }
  await open(adminPage, "/interno/admin/auditoria?tipo=user_role");
  await expect(main).toContainText("role_granted");
  await expect(main).not.toContainText("ticket_assigned");

  const html = await (
    await clientContext.request.get(`${fx.previewUrl}/cliente/pedidos/${state.t1}`, {
      headers: { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? "" },
      maxRedirects: 0,
    })
  ).text();
  for (const hidden of ["Pedido encaminhado", op.userId, ta.userId]) {
    expect(html).not.toContain(hidden);
  }
});

test("X-16 · inertização: operador sem papel e suspenso; cliente suspenso; sem acesso", async ({
  browser,
}) => {
  await open(adminPage, "/interno/admin");
  await row(adminPage, op.userId).getByRole("button", { name: "Retirar Operador" }).click();
  await expect(row(adminPage, op.userId)).toContainText("sem papel");
  await row(adminPage, op.userId).getByRole("button", { name: "Suspender" }).click();
  await expect(row(adminPage, op.userId)).toContainText("Suspenso");

  const suspended = await rpc(await aal2(ta), "admin_set_profile_status", {
    p_user_id: cl.userId,
    p_status: "suspenso",
  });
  expect([200, 204]).toContain(suspended.status);

  for (const [actor, next] of [
    [op, "/interno"],
    [cl, "/cliente"],
  ] as const) {
    const page = await (await previewContext(browser, fx)).newPage();
    await signIn(page, actor, next);
    await waitStreamed(page);
    await page.goto(next);
    await waitStreamed(page);
    await expect(page.locator("main")).not.toContainText(SUBJECT_T1);
    await page.context().close();
  }
});
