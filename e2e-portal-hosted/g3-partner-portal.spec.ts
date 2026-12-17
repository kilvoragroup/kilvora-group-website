import { readFileSync } from "node:fs";

import { type Browser, type BrowserContext, type Page, expect, test } from "@playwright/test";

import { freshTotp } from "../e2e-portal-a4/support";

import { type HostedFixtures, api, previewContext } from "./support";

/**
 * E2E ALOJADO do Partner Portal (G3.H; KG-B05.H com a M8) — Preview `homologacao` + Supabase de
 * homologação. Reutiliza as evidências locais (pgTAP 880, E2E 11/11, GraphQL M8 22/22): aqui só se
 * prova que o ambiente alojado se comporta igual, com dados sintéticos mínimos, mais regressão
 * dirigida G1/G2. Com a M8: MFA obrigatório dos parceiros (R-G3-05), comissões demonstrativas,
 * confidencialidade comercial das condições e reposição de MFA decidida só pelo admin.
 * Prefixo dos actores: `E2E_HOSTED_PREFIX` (por omissão `g3h`; KG-B05.H usa `b5h`).
 * Actores (fixtures fora do repositório, `e2e-<prefixo>-*@e2e.example.test`): ta (admin de teste),
 * com (commercial_admin), pa e pb (candidatos a parceiro) e cl (cliente). Preparação:
 * `prepare-staff.ts` e `g3-admin.ts setup`. Executar só este ficheiro:
 *   npx playwright test -c playwright.portal-hosted.config.ts e2e-portal-hosted/g3-partner-portal.spec.ts
 */

test.describe.configure({ mode: "serial" });

type Actor = { email: string; password: string; userId: string; totpSecret?: string };

function load() {
  if (process.env.E2E_PORTAL_RUN !== "1") throw new Error("E2E alojado: exige E2E_PORTAL_RUN=1.");
  const staff = JSON.parse(readFileSync(process.env.E2E_HOSTED_STAFF ?? "", "utf8")) as Record<
    "ta" | "com" | "pa" | "pb" | "cl",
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

const { fx, ta, com, pa, pb, cl } = load();
const TAG = (process.env.E2E_HOSTED_PREFIX ?? "g3h").toUpperCase();
const RUN = Date.now().toString(36);
const NAME_A = `Parceira A ${TAG} ${RUN}`;
const NAME_B = `Parceiro B ${TAG} ${RUN}`;
const COMPANY = `Empresa Alfa ${TAG} ${RUN}, Lda.`;
const COMPANY_VARIANT = `EMPRESA  ALFA ${TAG} ${RUN.toUpperCase()} LDA`;
const TITLE = `Implementação HCM ${TAG} ${RUN}`;
const PRICE = 1000 + (Date.now() % 900);
const NOT_FOUND = "Página não encontrada";
const PRODUCTION = "https://kilvora-group-website.vercel.app";

const state = { partnerA: "", partnerB: "", opportunity: "", proposal: "" };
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

async function clientSignIn(browser: Browser, actor: Actor): Promise<Page> {
  const page = await newPage(browser);
  await signIn(page, actor, "/cliente");
  await expect(page).toHaveURL(/\/cliente$/);
  return page;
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

/** Sessão aal2 pela API (TOTP), para as verificações directas de RPC. */
async function aal2(actor: Actor): Promise<string> {
  const aal1 = await token(actor);
  const user = await api(fx, "/auth/v1/user", { token: aal1 });
  const factor = (user.body as { factors?: { id: string; status: string }[] }).factors?.find(
    (f) => f.status === "verified",
  );
  const challenge = await api(fx, `/auth/v1/factors/${factor?.id}/challenge`, {
    method: "POST",
    token: aal1,
    body: {},
  });
  const verified = await api(fx, `/auth/v1/factors/${factor?.id}/verify`, {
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

/** Clica em submeter e espera pela resposta da acção de servidor (nunca lê o estado anterior). */
async function send(page: Page, formId: string) {
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined,
  );
  await page.getByTestId(formId).getByRole("button").click();
  await response;
}

/** Exige SUCESSO devolvido pela base (`role=status` ou formulário substituído pela revalidação). */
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
      { timeout: 20_000 },
    )
    .toBe("ok");
}

/** Exige uma RECUSA (role=alert), sem efeito. */
async function submitRefused(page: Page, formId: string) {
  await send(page, formId);
  await expect(page.locator(`#${formId}-estado`)).toHaveAttribute("role", "alert");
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
  await page.locator("#pt-candidatura-presentation").fill("Revenda sintética (G3.H).");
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

/** Aprovação central com segregação: `com` regista, `ta` (admin) confirma a assinatura e aprova. */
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
  await registerAgreement(register, "nda", `NDA-${TAG}-${RUN}-${id.slice(0, 4)}`);
  if (withContract)
    await registerAgreement(register, "contrato", `CT-${TAG}-${RUN}-${id.slice(0, 4)}`);

  // Quem registou não aprova: sem formulário na interface e recusa na API.
  await expect(register.locator('[data-testid^="pt-decidir-documento-"]')).toHaveCount(0);
  const comToken = await aal2(com);
  const detail = await rpc(comToken, "pt_admin_partner", { p_id: id });
  const agreement = (
    detail.body as { agreements: { id: string; status: string }[] }
  ).agreements.find((a) => a.status === "registado");
  const self = await rpc(comToken, "pt_admin_decide_agreement", {
    p_id: agreement?.id,
    p_approve: true,
    p_signature_confirmed: true,
    p_reason: null,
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
      // A reposição assíncrona do formulário podia apagar as escolhas seguintes: recarregar.
      await decide.reload();
      await decide.locator(`#${formId}-decision`).selectOption("aprovar");
    }
    await decide.locator(`#${formId}-signatureConfirmed`).selectOption("sim");
    await expect(decide.locator(`#${formId}-decision`)).toHaveValue("aprovar");
    await expect(decide.locator(`#${formId}-signatureConfirmed`)).toHaveValue("sim");
    await submitOk(decide, formId);
    await decide.reload();
  }
  await decide.locator("#pt-decidir-parceiro-decision").selectOption("aprovar");
  await submitOk(decide, "pt-decidir-parceiro");
  await decide.reload();
  await expect(decide.getByTestId("estado-parceiro").first()).toContainText(/activ/i);
  return id;
}

/** R-G3-05: o parceiro aprovado é levado à inscrição TOTP; devolve o segredo sintético. */
async function enrolPartnerMfa(page: Page): Promise<string> {
  await page.goto("/parceiro");
  await expect(page).toHaveURL(/\/parceiro\/mfa$/);
  await page.getByRole("button", { name: "Gerar código QR" }).click();
  const secret = (await page.locator("#mfa-segredo").innerText()).replace(/\s+/g, "");
  await page.locator("#mfa-codigo").fill(await freshTotp(secret));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/parceiro$/);
  return secret;
}

let pageA: Page;
let pageB: Page;
let pageClient: Page;
let comPage: Page;
let taPage: Page;

test("H3-01 · PP01: candidaturas pendentes sem acesso comercial; anexos bloqueados", async ({
  browser,
}) => {
  pageA = await clientSignIn(browser, pa);
  pageB = await clientSignIn(browser, pb);
  pageClient = await clientSignIn(browser, cl);
  await apply(pageA, NAME_A);
  await apply(pageB, NAME_B);

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText("Candidatura em análise");
  await open(pageA, "/parceiro/carteira");
  await expect(pageA.getByTestId("pt-sem-acesso")).toBeVisible();
  await open(pageA, "/parceiro/documentos");
  await expect(pageA.getByTestId("anexos-bloqueados")).toBeVisible();
  await expect(pageA.locator('input[type="file"]')).toHaveCount(0);

  await open(pageClient, "/parceiro");
  await expect(pageClient.getByTestId("pt-candidatura")).toBeVisible();
  await open(pageClient, "/parceiro/carteira");
  await expect(pageClient.getByTestId("pt-sem-acesso")).toBeVisible();
});

test("H3-02 · PP01/PP02: NDA e contrato como metadados, segregação e aprovação central", async ({
  browser,
}) => {
  comPage = await staffSignIn(browser, com);
  taPage = await staffSignIn(browser, ta);
  state.partnerA = await approvePartner(comPage, taPage, NAME_A, true);
  state.partnerB = await approvePartner(comPage, taPage, NAME_B, false);

  // R-G3-05: aprovado mas sem aal2 → sem acesso comercial (API) e só o estado do MFA.
  const paAal1 = await token(pa);
  expect((await rpc(paAal1, "pt_my_prospects", {})).status).toBeGreaterThanOrEqual(400);
  expect((await rpc(paAal1, "pb_mfa_status", {})).body).toMatchObject({
    entitled: true,
    aal2: false,
  });
  pa.totpSecret = await enrolPartnerMfa(pageA);
  pb.totpSecret = await enrolPartnerMfa(pageB);
  expect((await rpc(await aal2(pa), "pt_my_prospects", {})).status).toBe(200);

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText(/activ/i);
  await open(pageA, "/parceiro/documentos");
  await expect(pageA.getByTestId("pt-documentos-lista")).toContainText(`NDA-${TAG}-${RUN}`);
});

test("H3-03 · PP03/PP04: carteira, oportunidade e proposta ao preço oficial (só leitura)", async () => {
  await open(comPage, "/interno/parceiros/precos");
  await comPage.locator("#pt-publicar-serviceCode").selectOption("hcm_starter");
  await comPage.locator("#pt-publicar-currency").selectOption("AOA");
  await comPage.locator("#pt-publicar-unitPrice").fill(String(PRICE));
  await submitOk(comPage, "pt-publicar");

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

  // O parceiro nunca indica preços: só serviço e quantidade; a linha fica ao preço oficial.
  await expect(pageA.getByTestId("pt-linha").locator('[name*="price" i]')).toHaveCount(0);
  await pageA.locator("#pt-linha-serviceCode").selectOption("hcm_starter");
  await pageA.locator("#pt-linha-quantity").fill("2");
  await submitOk(pageA, "pt-linha");
  await pageA.reload();
  const proposal = await rpc(await aal2(pa), "pt_proposal", { p_id: state.proposal });
  const lines = (proposal.body as { lines: { unit_price: number }[] }).lines;
  expect(Number(lines[0]?.unit_price)).toBe(PRICE);
  await submitOk(pageA, "pt-submeter");
  await pageA.reload();
  await expect(pageA.getByTestId("estado-proposta")).toContainText(/submetida/i);
});

test("H3-04 · PP03 + isolamento: conflito sem revelar o detentor; parceiro/parceiro e parceiro/cliente", async () => {
  await open(pageB, "/parceiro/carteira");
  await pageB.locator("#pt-prospecto-companyName").fill(COMPANY_VARIANT);
  await pageB.locator("#pt-prospecto-country").selectOption("AO");
  await pageB.getByTestId("pt-prospecto").getByRole("button").click();
  await expect(pageB.locator("#pt-prospecto-estado")).toBeVisible();
  await expect(pageB.locator("main")).not.toContainText(NAME_A);
  await open(pageB, "/parceiro");
  await expect(pageB.getByTestId("pt-pedidos-conflito")).toContainText(/alfa/i);
  await expect(pageB.locator("main")).not.toContainText(NAME_A);

  for (const path of [
    `/parceiro/oportunidades/${state.opportunity}`,
    `/parceiro/propostas/${state.proposal}`,
  ]) {
    await open(pageB, path);
    await expect(pageB.locator("main")).toContainText(NOT_FOUND);
    await expect(pageB.locator("main")).not.toContainText(TITLE);
  }
  const direct = await rpc(await aal2(pb), "pt_opportunity", { p_id: state.opportunity });
  expect(direct.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(direct.body)).not.toContain(TITLE);

  await open(pageClient, `/parceiro/oportunidades/${state.opportunity}`);
  await expect(pageClient.locator("main")).toContainText(NOT_FOUND);
  await pageClient.goto("/interno/parceiros");
  await expect(pageClient.locator("body")).not.toContainText(NAME_A);
  const fromClient = await rpc(await token(cl), "pt_admin_partner", { p_id: state.partnerA });
  expect(fromClient.status).toBeGreaterThanOrEqual(400);

  // Comercial sem MFA (aal1): recusado mesmo com papel.
  const comAal1 = await rpc(await token(com), "pt_admin_partner", { p_id: state.partnerA });
  expect(comAal1.status).toBeGreaterThanOrEqual(400);
});

test("H3-05 · decisões centrais: conflito mantido com o detentor e proposta aprovada", async () => {
  await open(comPage, "/interno/parceiros/conflitos");
  const form = comPage.locator('[data-testid^="pt-conflito-"]').first();
  const formId = (await form.getAttribute("data-testid")) ?? "";
  await comPage.locator(`#${formId}-decision`).selectOption("mantido");
  await comPage.locator(`#${formId}-reason`).fill("Registado primeiro pela parceira A");
  await submitOk(comPage, formId);

  await open(comPage, `/interno/parceiros/propostas/${state.proposal}`);
  await comPage.locator("#pt-decidir-proposta-decision").selectOption("aprovar");
  await comPage.locator("#pt-decidir-proposta-reason").fill("Conforme preçário oficial");
  await submitOk(comPage, "pt-decidir-proposta");

  await open(pageA, `/parceiro/propostas/${state.proposal}`);
  await expect(pageA.getByTestId("estado-proposta")).toContainText(/aprovada/i);
  await open(pageB, "/parceiro");
  await expect(pageB.getByTestId("pt-pedidos-conflito")).toContainText(/mantid|decidid|recusad/i);
});

test("HB5-01 · PP05: comissão demonstrativa, segregação e confidencialidade das condições", async () => {
  await open(pageA, "/parceiro/comissoes");
  await expect(pageA.getByTestId("pb-comissoes-aviso")).toContainText(
    "não constituem dívida reconhecida",
  );
  await expect(pageA.getByTestId("pb-comissao-estado").first()).toContainText(
    "Por apurar — não constitui dívida reconhecida",
  );

  // Regras (valores FICTÍCIOS de teste): com prepara, com não aprova, o admin aprova.
  const comToken = await aal2(com);
  const set = (
    await rpc(comToken, "pb_admin_rule_set_create", {
      p_currency: "AOA",
      p_notes: `Regras fictícias ${TAG} ${RUN}`,
    })
  ).body as { id: string };
  expect(
    (
      await rpc(comToken, "pb_admin_rule_line_add", {
        p_rule_set_id: set.id,
        p_product: null,
        p_service_code: null,
        p_tier_min: 0,
        p_rate_pct: 10,
      })
    ).status,
  ).toBe(200);
  const self = await rpc(comToken, "pb_admin_rule_set_approve", {
    p_rule_set_id: set.id,
    p_reason: "Auto-aprovação",
  });
  expect(JSON.stringify(self.body)).toContain("segregation_required");
  const taToken = await aal2(ta);
  expect(
    (
      await rpc(taToken, "pb_admin_rule_set_approve", {
        p_rule_set_id: set.id,
        p_reason: "Regras fictícias conferidas (E2E)",
      })
    ).status,
  ).toBe(200);

  // Apuramento demonstrativo (com) e aprovação por outra pessoa (admin).
  const list = (await rpc(comToken, "pb_admin_commissions", { p_status: "por_apurar" })).body as {
    id: string;
    partner_id: string;
    version: number;
  }[];
  const commission = list.find((c) => c.partner_id === state.partnerA);
  expect(commission).toBeTruthy();
  expect(
    (
      await rpc(comToken, "pb_admin_commission_calculate", {
        p_id: commission?.id,
        p_expected_version: commission?.version,
      })
    ).status,
  ).toBe(200);
  const selfApprove = await rpc(comToken, "pb_admin_commission_approve", {
    p_id: commission?.id,
    p_reason: "Auto",
    p_expected_version: (commission?.version ?? 0) + 1,
  });
  expect(JSON.stringify(selfApprove.body)).toContain("segregation_required");
  expect(
    (
      await rpc(taToken, "pb_admin_commission_approve", {
        p_id: commission?.id,
        p_reason: "Apuramento conferido (E2E)",
        p_expected_version: (commission?.version ?? 0) + 1,
      })
    ).status,
  ).toBe(200);
  await open(pageA, "/parceiro/comissoes");
  await expect(pageA.getByTestId("pb-comissao-estado").first()).toContainText(
    "Aprovada (demonstrativa)",
  );

  // Confidencialidade comercial: só o parceiro com contrato válido e aal2 vê as condições.
  await expect(pageA.getByTestId("pb-condicoes")).toContainText("Informação comercial reservada");
  await expect(pageA.getByTestId("pb-condicoes")).toContainText("10 %");
  await open(pageB, "/parceiro/comissoes");
  await expect(pageB.getByTestId("pb-condicoes-bloqueadas")).toBeVisible();
  await expect(pageB.locator("main")).not.toContainText("10 %");
  expect((await rpc(await aal2(pb), "pb_my_commission_terms", {})).status).toBeGreaterThanOrEqual(
    400,
  );
  expect((await rpc(await token(pa), "pb_my_commission_terms", {})).status).toBeGreaterThanOrEqual(
    400,
  );
  expect((await rpc(await token(cl), "pb_my_commission_terms", {})).status).toBeGreaterThanOrEqual(
    400,
  );
  const anon = await api(fx, "/rest/v1/rpc/pb_my_commission_terms", { method: "POST", body: {} });
  expect(anon.status).toBeGreaterThanOrEqual(400);
  const home = await pageClient.request.get("/");
  expect(await home.text()).not.toMatch(/comiss|pb_rule|rate_pct/i);
});

test("HB5-02 · R-G3-05: reposição do MFA pedida com aal1 e decidida só pelo admin", async () => {
  const lost = await token(pb);
  expect((await rpc(lost, "pt_my_prospects", {})).status).toBeGreaterThanOrEqual(400);
  expect(
    (
      await rpc(lost, "pb_request_mfa_recovery", {
        p_reason: "Telemóvel perdido (E2E)",
      })
    ).status,
  ).toBe(200);
  const comToken = await aal2(com);
  expect(
    (await rpc(comToken, "pb_admin_mfa_recoveries", { p_only_open: true })).status,
  ).toBeGreaterThanOrEqual(400);
  const taToken = await aal2(ta);
  const pending = (await rpc(taToken, "pb_admin_mfa_recoveries", { p_only_open: true })).body as {
    id: string;
    partner_id: string;
  }[];
  const recovery = pending.find((r) => r.partner_id === state.partnerB);
  expect(recovery).toBeTruthy();
  const fromCom = await rpc(comToken, "pb_admin_decide_mfa_recovery", {
    p_id: recovery?.id,
    p_approve: true,
    p_reason: "Sem papel admin",
  });
  expect(fromCom.status).toBeGreaterThanOrEqual(400);
  // Recusa pelo admin: o factor mantém-se (a execução da reposição está validada localmente).
  expect(
    (
      await rpc(taToken, "pb_admin_decide_mfa_recovery", {
        p_id: recovery?.id,
        p_approve: false,
        p_reason: "Pedido sintético recusado (E2E)",
      })
    ).status,
  ).toBe(200);
  expect((await rpc(await aal2(pb), "pt_my_prospects", {})).status).toBe(200);
});

test("H3-06 · PP08: cessação revoga o acesso de imediato e preserva o histórico", async () => {
  await open(comPage, `/interno/parceiros/${state.partnerA}`);
  await comPage.locator("#pt-estado-parceiro-to").selectOption("cessado");
  await comPage.locator("#pt-estado-parceiro-reason").fill("Fim da parceria (E2E G3.H)");
  await submitOk(comPage, "pt-estado-parceiro");
  await comPage.reload();
  await expect(comPage.getByTestId("estado-parceiro").first()).toContainText(/cessad/i);
  await expect(comPage.getByTestId("historico").first()).toBeVisible();

  await open(pageA, "/parceiro");
  await expect(pageA.getByTestId("estado-parceiro")).toContainText(/cessad/i);
  await open(pageA, "/parceiro/carteira");
  await expect(pageA.getByTestId("pt-sem-acesso")).toBeVisible();
  const after = await rpc(await token(pa), "pt_register_prospect", {
    p_company_name: `Após cessação ${TAG} ${RUN}`,
    p_country: "AO",
    p_tax_id: null,
  });
  expect(after.status).toBeGreaterThanOrEqual(400);

  const comToken = await aal2(com);
  const detail = (await rpc(comToken, "pt_admin_partner", { p_id: state.partnerA })).body as {
    status: string;
    partner_role_active: boolean;
  };
  expect(detail.status).toBe("cessado");
  expect(detail.partner_role_active).toBe(false);
  const kept = await rpc(comToken, "pt_proposal", { p_id: state.proposal });
  expect(kept.status).toBe(200);
  const history = (await rpc(comToken, "pb_admin_commissions", { p_status: null })).body as {
    partner_id: string;
  }[];
  expect(history.some((c) => c.partner_id === state.partnerA)).toBe(true);
});

test("H3-07 · R-G3-01 e regressão G1/G2: equipas só pelo admin; portal e suporte; Production isolada", async () => {
  // Comercial sem papel admin: sem controlos de equipas e recusa na RPC.
  await open(comPage, "/interno/admin/equipas");
  await expect(comPage.locator('[data-testid^="equipa-activa-"]')).toHaveCount(0);
  const refused = await rpc(await aal2(com), "admin_set_team_active", {
    p_team_id: "00000000-0000-0000-0000-000000000000",
    p_active: false,
    p_reason: "Tentativa sem papel admin (E2E G3.H)",
  });
  expect(refused.status).toBeGreaterThanOrEqual(400);
  // Admin (aal2): a página de equipas mostra os controlos de activação.
  await open(taPage, "/interno/admin/equipas");
  await expect(taPage.locator('[data-testid^="equipa-activa-"]').first()).toBeVisible();

  // Regressão G1/G2 dirigida: o cliente continua com portal, organização e Service Desk.
  await open(pageClient, "/cliente");
  await expect(pageClient.locator("main")).toBeVisible();
  await open(pageClient, "/cliente/organizacao");
  await expect(pageClient.locator("main")).toContainText("titular");
  await open(pageClient, "/cliente/suporte");
  await expect(pageClient.locator("main")).not.toContainText(NOT_FOUND);

  // Production: portal, suporte e Partner Portal continuam desligados.
  for (const path of [
    "/cliente",
    "/cliente/suporte",
    "/interno",
    "/parceiro",
    "/parceiro/comissoes",
    "/interno/parceiros",
  ]) {
    const prod = await fetch(`${PRODUCTION}${path}`, { redirect: "manual" });
    expect(prod.status).toBe(404);
  }
});
