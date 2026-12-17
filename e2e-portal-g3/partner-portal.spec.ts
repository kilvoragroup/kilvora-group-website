import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { type SyntheticUser, newRun } from "../e2e-portal/support/data";
import { messageIds, waitForVerifyLink } from "../e2e-portal/support/mailpit";
import {
  A4_DB_CONTAINER,
  type A4Fixtures,
  type StaffFixture,
  aal2Token,
  api,
  freshTotp,
  loadFixtures,
  passwordToken,
  readOnly,
} from "../e2e-portal-a4/support";

/**
 * E2E REAIS do Partner Portal (G3: KG-B04 PP01–04 e PP08 + R-G3-01) numa instância Supabase
 * LOCAL ISOLADA com M1–M7. Só as lacunas: a pgTAP (M7, 139 asserções) prova as regras na base e
 * a Vitest as camadas de domínio, serviço e acção. Aqui prova-se que a INTERFACE respeita essas
 * regras nas jornadas do parceiro, do comercial, do cliente, do operador e do admin. Só a chave
 * publishable; leituras de verificação na base apenas em modo só de leitura.
 */

test.describe.configure({ mode: "serial" });

type G3Fixtures = A4Fixtures & {
  readonly teamId: string;
  readonly com1: StaffFixture;
  readonly com2: StaffFixture;
  readonly op0: StaffFixture;
};
const fx = loadFixtures() as G3Fixtures;
const run = newRun();
const partnerA = run.user("g3a");
const partnerB = run.user("g3b");
const client = run.user("g3c");
const NAME_A = `Parceira A ${run.runId}`;
const NAME_B = `Parceiro B ${run.runId}`;
const COMPANY = `Empresa Alfa ${run.runId}, Lda.`;
const COMPANY_VARIANT = `EMPRESA  ALFA ${run.runId.toUpperCase()} LDA`;
const TITLE = `Implementação HCM ${run.runId}`;
const PRICE = 1000 + (Date.now() % 900);
const NOT_FOUND = "Página não encontrada";

const state = { partnerA: "", partnerB: "", opportunity: "", proposal: "" };
const contexts: BrowserContext[] = [];

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

function db(sql: string): string {
  return readOnly(A4_DB_CONTAINER, sql);
}

async function signUp(browser: Browser, user: SyntheticUser): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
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
  return page;
}

async function staffSignIn(browser: Browser, staff: StaffFixture): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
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

/** Clica em submeter e espera pela resposta da acção de servidor (nunca lê o estado anterior). */
async function send(page: Page, formId: string) {
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined,
  );
  await page.getByTestId(formId).getByRole("button").click();
  await response;
}

/**
 * Submete o formulário e exige SUCESSO devolvido pela base: mensagem `role=status`, ou o
 * formulário substituído pela revalidação da página (o estado novo é verificado a seguir).
 * Uma recusa (`role=alert`) falha de imediato com o texto apresentado.
 */
async function submitOk(page: Page, formId: string) {
  await send(page, formId);
  const message = page.locator(`#${formId}-estado`);
  await expect
    .poll(
      async () => {
        if ((await message.count()) > 0 && (await message.getAttribute("role")) === "alert") {
          return `recusa: ${await message.innerText()}`;
        }
        if ((await message.count()) > 0) return "ok";
        return (await page.getByTestId(formId).count()) === 0 ? "ok" : "pendente";
      },
      { timeout: 15_000 },
    )
    .toBe("ok");
}

/** Submete o formulário e exige uma RECUSA (role=alert), sem efeito. */
async function submitRefused(page: Page, formId: string, text?: string) {
  await send(page, formId);
  const message = page.locator(`#${formId}-estado`);
  await expect(message).toHaveAttribute("role", "alert");
  if (text) await expect(message).toContainText(text);
}

async function selectByText(page: Page, selector: string, text: string) {
  const value = await page
    .locator(selector)
    .locator("option", { hasText: text })
    .getAttribute("value");
  await page.locator(selector).selectOption(value ?? "");
}

async function apply(page: Page, name: string) {
  await open(page, "/parceiro");
  await page.locator("#pt-candidatura-displayName").fill(name);
  await page.locator("#pt-candidatura-country").selectOption("AO");
  await page.locator("#pt-candidatura-sector").fill("Tecnologia");
  await page.locator("#pt-candidatura-presentation").fill("Revenda e implementação sintética.");
  await submitOk(page, "pt-candidatura");
}

async function registerAgreement(page: Page, kind: "nda" | "contrato", reference: string) {
  await page.locator("#pt-registar-documento-kind").selectOption(kind);
  await page.locator("#pt-registar-documento-versionLabel").fill("v1.0");
  await page.locator("#pt-registar-documento-reference").fill(reference);
  await page
    .locator("#pt-registar-documento-validFrom")
    .fill(new Date().toISOString().slice(0, 10));
  await submitOk(page, "pt-registar-documento");
  await page.reload();
}

/** Aprovação central (segregação): um comercial regista, outro confirma a assinatura e aprova. */
async function approvePartner(
  register: Page,
  decide: Page,
  name: string,
  withContract: boolean,
): Promise<string> {
  await open(register, "/interno/parceiros");
  await register.getByTestId("pt-admin-parceiros").getByRole("link", { name }).click();
  await expect(register).toHaveURL(/\/interno\/parceiros\/[0-9a-f-]{36}$/);
  const id = register.url().split("/").pop() ?? "";
  await expect(register.getByTestId("anexos-bloqueados")).toBeVisible();
  await expect(register.locator('input[type="file"]')).toHaveCount(0);
  await registerAgreement(register, "nda", `NDA-${run.runId}-${id.slice(0, 4)}`);
  if (withContract)
    await registerAgreement(register, "contrato", `CT-${run.runId}-${id.slice(0, 4)}`);

  // Quem registou não aprova (segregação de funções): sem formulário na interface e recusa na API.
  await expect(register.locator('[data-testid^="pt-decidir-documento-"]')).toHaveCount(0);
  const agreement = db(
    `select id from private.pt_agreements where partner_id = '${id}' and status = 'registado' limit 1;`,
  );
  const self = await api(fx, "/rest/v1/rpc/pt_admin_decide_agreement", {
    method: "POST",
    token: await aal2Token(fx, fx.com1),
    body: { p_id: agreement, p_approve: true, p_signature_confirmed: true, p_reason: null },
  });
  expect(self.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(self.body)).toContain("self_review_forbidden");

  await open(decide, `/interno/parceiros/${id}`);
  for (let i = 0; i < (withContract ? 2 : 1); i += 1) {
    const form = decide.locator('[data-testid^="pt-decidir-documento-"]').first();
    const formId = (await form.getAttribute("data-testid")) ?? "";
    await decide.locator(`#${formId}-decision`).selectOption("aprovar");
    // A assinatura nunca é presumida: sem confirmação, recusa.
    if (i === 0) {
      await submitRefused(decide, formId);
      // O React repõe o formulário após cada submissão: escolhas indicadas de novo.
      await decide.locator(`#${formId}-decision`).selectOption("aprovar");
    }
    await decide.locator(`#${formId}-signatureConfirmed`).selectOption("sim");
    await submitOk(decide, formId);
    await decide.reload();
  }
  await decide.locator("#pt-decidir-parceiro-decision").selectOption("aprovar");
  await submitOk(decide, "pt-decidir-parceiro");
  await decide.reload();
  await expect(decide.getByTestId("estado-parceiro").first()).toContainText(/activ/i);
  return id;
}

let pageA: Page;
let pageB: Page;
let pageClient: Page;
let com1: Page;
let com2: Page;

test("G3-01 · PP01: candidatura individual pendente sem acesso comercial; anexos bloqueados", async ({
  browser,
}) => {
  pageA = await signUp(browser, partnerA);
  pageB = await signUp(browser, partnerB);
  pageClient = await signUp(browser, client);
  await apply(pageA, NAME_A);
  await apply(pageB, NAME_B);

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText("Candidatura em análise");
  await open(pageA, "/parceiro/carteira");
  await expect(pageA.getByTestId("pt-sem-acesso")).toBeVisible();
  await open(pageA, "/parceiro/documentos");
  await expect(pageA.getByTestId("anexos-bloqueados")).toBeVisible();
  await expect(pageA.locator('input[type="file"]')).toHaveCount(0);

  // Cliente que não se candidatou: só vê a candidatura; sem carteira.
  await open(pageClient, "/parceiro");
  await expect(pageClient.getByTestId("pt-candidatura")).toBeVisible();
  await open(pageClient, "/parceiro/carteira");
  await expect(pageClient.getByTestId("pt-sem-acesso")).toBeVisible();
});

test("G3-02 · PP01/PP02: NDA e contrato como metadados, segregação e aprovação central", async ({
  browser,
}) => {
  com1 = await staffSignIn(browser, fx.com1);
  com2 = await staffSignIn(browser, fx.com2);
  state.partnerA = await approvePartner(com1, com2, NAME_A, true);
  state.partnerB = await approvePartner(com1, com2, NAME_B, false);

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText(/activ/i);
  await expect(pageA.getByTestId("pt-indicadores")).toBeVisible();
  await open(pageA, "/parceiro/documentos");
  await expect(pageA.getByTestId("pt-documentos-lista")).toContainText(`NDA-${run.runId}`);
});

test("G3-03 · PP03/PP04: carteira, oportunidade e proposta ao preço oficial (só leitura)", async () => {
  await open(com1, "/interno/parceiros/precos");
  await com1.locator("#pt-publicar-serviceCode").selectOption("hcm_starter");
  await com1.locator("#pt-publicar-currency").selectOption("AOA");
  await com1.locator("#pt-publicar-unitPrice").fill(String(PRICE));
  await submitOk(com1, "pt-publicar");

  await open(pageA, "/parceiro/precos");
  await expect(pageA.getByTestId("pt-precario-lista")).toContainText("hcm_starter");
  await expect(
    pageA.getByTestId("pt-precario-lista").locator("input, select, textarea, button"),
  ).toHaveCount(0);

  await open(pageA, "/parceiro/carteira");
  await pageA.locator("#pt-prospecto-companyName").fill(COMPANY);
  await pageA.locator("#pt-prospecto-country").selectOption("AO");
  await submitOk(pageA, "pt-prospecto");
  await pageA.reload();
  await expect(pageA.getByTestId("pt-carteira-lista")).toContainText(COMPANY);

  await open(pageA, "/parceiro/oportunidades");
  await selectByText(pageA, "#pt-oportunidade-prospectId", COMPANY);
  await pageA.locator("#pt-oportunidade-product").selectOption("hcm");
  await pageA.locator("#pt-oportunidade-title").fill(TITLE);
  await pageA.locator("#pt-oportunidade-estimatedValue").fill("2500000");
  await pageA.getByTestId("pt-oportunidade").getByRole("button").click();
  await expect(pageA).toHaveURL(/\/parceiro\/oportunidades\/[0-9a-f-]{36}$/);
  state.opportunity = pageA.url().split("/").pop() ?? "";

  await submitOk(pageA, "pt-avancar");
  await pageA.reload();
  await pageA.getByTestId("pt-nova-proposta").getByRole("button").click();
  await expect(pageA).toHaveURL(/\/parceiro\/propostas\/[0-9a-f-]{36}$/);
  state.proposal = pageA.url().split("/").pop() ?? "";

  // O parceiro nunca indica preços: só serviço e quantidade.
  await expect(pageA.getByTestId("pt-linha").locator('[name*="price" i]')).toHaveCount(0);
  await pageA.locator("#pt-linha-serviceCode").selectOption("hcm_starter");
  await pageA.locator("#pt-linha-quantity").fill("2");
  await submitOk(pageA, "pt-linha");
  await pageA.reload();
  expect(
    db(
      `select unit_price::text from private.pt_proposal_lines where proposal_id = '${state.proposal}';`,
    ),
  ).toBe(PRICE.toFixed(2));
  await submitOk(pageA, "pt-submeter");
  await pageA.reload();
  await expect(pageA.getByTestId("estado-proposta")).toContainText(/submetida/i);
});

test("G3-04 · PP03 + isolamento: conflito sem revelar o detentor; parceiro, cliente e operador", async ({
  browser,
}) => {
  await open(pageB, "/parceiro/carteira");
  await pageB.locator("#pt-prospecto-companyName").fill(COMPANY_VARIANT);
  await pageB.locator("#pt-prospecto-country").selectOption("AO");
  await pageB.getByTestId("pt-prospecto").getByRole("button").click();
  await expect(pageB.locator("#pt-prospecto-estado")).toBeVisible();
  await expect(pageB.locator("main")).not.toContainText(NAME_A);
  await open(pageB, "/parceiro");
  await expect(pageB.getByTestId("pt-pedidos-conflito")).toContainText(/alfa/i);
  await expect(pageB.locator("main")).not.toContainText(NAME_A);
  await open(pageB, "/parceiro/carteira");
  await expect(pageB.locator("main")).not.toContainText(COMPANY);

  // Parceiro/parceiro: B não abre a oportunidade nem a proposta de A (interface e API).
  for (const path of [
    `/parceiro/oportunidades/${state.opportunity}`,
    `/parceiro/propostas/${state.proposal}`,
  ]) {
    await open(pageB, path);
    await expect(pageB.locator("main")).toContainText(NOT_FOUND);
    await expect(pageB.locator("main")).not.toContainText(TITLE);
  }
  const tokenB = await passwordToken(fx, partnerB.email, partnerB.password);
  const direct = await api(fx, "/rest/v1/rpc/pt_opportunity", {
    method: "POST",
    token: tokenB,
    body: { p_id: state.opportunity },
  });
  expect(direct.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(direct.body)).not.toContain(TITLE);

  // Parceiro/cliente: o cliente não abre a oportunidade; não chega à consola comercial.
  await open(pageClient, `/parceiro/oportunidades/${state.opportunity}`);
  await expect(pageClient.locator("main")).toContainText(NOT_FOUND);
  await expect(pageClient.locator("main")).not.toContainText(TITLE);
  await pageClient.goto("/interno/parceiros");
  await expect(pageClient.locator("body")).not.toContainText(NAME_A);
  const tokenClient = await passwordToken(fx, client.email, client.password);
  const fromClient = await api(fx, "/rest/v1/rpc/pt_admin_partner", {
    method: "POST",
    token: tokenClient,
    body: { p_id: state.partnerA },
  });
  expect(fromClient.status).toBeGreaterThanOrEqual(400);

  // Pessoal sem papel comercial (aal2): sem consola de parceiros.
  const op0 = await staffSignIn(browser, fx.op0);
  await open(op0, "/interno/parceiros");
  await expect(op0.locator("main")).toContainText(NOT_FOUND);
  await expect(op0.locator("main")).not.toContainText(NAME_A);
  const tokenOp0 = await aal2Token(fx, fx.op0);
  const fromOp0 = await api(fx, "/rest/v1/rpc/pt_admin_partner", {
    method: "POST",
    token: tokenOp0,
    body: { p_id: state.partnerA },
  });
  expect(fromOp0.status).toBeGreaterThanOrEqual(400);
});

test("G3-05 · decisões centrais: conflito mantido com o detentor e proposta aprovada", async () => {
  await open(com1, "/interno/parceiros/conflitos");
  const form = com1.locator('[data-testid^="pt-conflito-"]').first();
  const formId = (await form.getAttribute("data-testid")) ?? "";
  await com1.locator(`#${formId}-decision`).selectOption("mantido");
  await com1.locator(`#${formId}-reason`).fill("Registado primeiro pela parceira A");
  await submitOk(com1, formId);
  expect(
    db(
      `select p.partner_id::text from private.pt_prospects p where p.company_key = (select company_key from private.pt_prospects where partner_id = '${state.partnerA}' limit 1) and p.status = 'activo';`,
    ),
  ).toBe(state.partnerA);

  await open(com1, `/interno/parceiros/propostas/${state.proposal}`);
  await com1.locator("#pt-decidir-proposta-decision").selectOption("aprovar");
  await com1.locator("#pt-decidir-proposta-reason").fill("Conforme preçário oficial");
  await submitOk(com1, "pt-decidir-proposta");

  await open(pageA, `/parceiro/propostas/${state.proposal}`);
  await expect(pageA.getByTestId("estado-proposta")).toContainText(/aprovada/i);
  await open(pageB, "/parceiro");
  await expect(pageB.getByTestId("pt-pedidos-conflito")).toContainText(/mantid|decidid|recusad/i);
});

test("G3-06 · PP08: cessação revoga o acesso de imediato e preserva o histórico", async () => {
  await open(com1, `/interno/parceiros/${state.partnerA}`);
  await com1.locator("#pt-estado-parceiro-to").selectOption("cessado");
  await com1.locator("#pt-estado-parceiro-reason").fill("Fim da parceria (E2E)");
  await submitOk(com1, "pt-estado-parceiro");
  await com1.reload();
  await expect(com1.getByTestId("estado-parceiro").first()).toContainText(/cessad/i);
  await expect(com1.getByTestId("historico").first()).toBeVisible();

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText(/cessad/i);
  await open(pageA, "/parceiro/carteira");
  await expect(pageA.getByTestId("pt-sem-acesso")).toBeVisible();
  await open(pageA, `/parceiro/oportunidades/${state.opportunity}`);
  await expect(pageA.locator("main")).not.toContainText(TITLE);
  const tokenA = await passwordToken(fx, partnerA.email, partnerA.password);
  const after = await api(fx, "/rest/v1/rpc/pt_register_prospect", {
    method: "POST",
    token: tokenA,
    body: { p_company_name: `Após cessação ${run.runId}`, p_country: "AO", p_tax_id: null },
  });
  expect(after.status).toBeGreaterThanOrEqual(400);

  expect(
    db(
      `select (select count(*) from private.pt_opportunities where id = '${state.opportunity}') || '|' ||
              (select count(*) from private.pt_proposals where id = '${state.proposal}') || '|' ||
              (select count(*) > 0 from private.pt_events where partner_id = '${state.partnerA}')::text || '|' ||
              (select count(*) from private.role_assignments a join auth.users u on u.id = a.user_id
                 where u.email = '${partnerA.email}' and a.role_code = 'partner' and a.revoked_at is null);`,
    ),
  ).toBe("1|1|true|0");
});

test("G3-07 · R-G3-01: só o admin (aal2) desactiva/reactiva equipas, com motivo e histórico", async ({
  browser,
}) => {
  await open(com1, "/interno/admin/equipas");
  await expect(com1.getByTestId(`equipa-activa-${fx.teamId}`)).toHaveCount(0);

  const admin = await staffSignIn(browser, fx.admin);
  const formId = `equipa-activa-${fx.teamId}`;
  await open(admin, "/interno/admin/equipas");
  await submitRefused(admin, formId);
  await admin.locator(`#${formId}-reason`).fill("Equipa sintética extinta (E2E)");
  await submitOk(admin, formId);
  await admin.reload();
  await admin.locator(`#${formId}-reason`).fill("Reabertura controlada (E2E)");
  await submitOk(admin, formId);
  expect(
    db(
      `select string_agg(active::text, ',' order by changed_at) from private.team_status_changes where team_id = '${fx.teamId}';`,
    ),
  ).toBe("false,true");
});
