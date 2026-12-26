import { mkdirSync } from "node:fs";
import { join } from "node:path";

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
 * E2E REAIS diferenciais WEB-PREMIUM-02 numa instância Supabase LOCAL ISOLADA com M1–M10. A
 * pgTAP (M10, 83 asserções) prova as regras na base e a Vitest o domínio; aqui prova-se a
 * INTERFACE: páginas públicas (FAQ, Academy, relacionamento, POS, galeria HCM) sem conteúdo
 * fictício, avaliação e registo de relacionamento no MY KILVORA, moderação e campanhas na consola
 * comercial, tratamento pelo suporte, segregação de papéis e capturas nos três dispositivos e
 * dois esquemas de cor. Dados exclusivamente sintéticos.
 */

test.describe.configure({ mode: "serial" });

type WpFixtures = A4Fixtures & {
  readonly com1: StaffFixture;
  readonly op0: StaffFixture;
};
const fx = loadFixtures() as WpFixtures;
const run = newRun();
const client = run.user("wpa");
const NOT_FOUND = "Página não encontrada";
const SHOTS = join(process.cwd(), "e2e-portal-results", "evidence-wp02");

const state = { protocol: "", feedbackId: "", reviewComment: "", campaignTitle: "", sdRef: "" };
const pages: { a?: Page; com?: Page; adm?: Page } = {};
const contexts: BrowserContext[] = [];

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));
test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

const db = (sql: string) => readOnly(A4_DB_CONTAINER, sql);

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

/** Submete e exige sucesso (sem `role=alert`). */
async function submitOk(page: Page, formId: string) {
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined,
  );
  await page.getByTestId(formId).getByRole("button").last().click();
  await response;
  const message = page.locator(`#${formId}-estado`);
  await expect
    .poll(
      async () =>
        (await message.count()) > 0 && (await message.getAttribute("role")) === "alert"
          ? `recusa: ${await message.innerText()}`
          : "ok",
      { timeout: 15_000 },
    )
    .toBe("ok");
}

test("WP-01 páginas públicas: FAQ paginada e pesquisável, Academy, relacionamento, POS e galeria HCM", async ({
  browser,
}) => {
  const anon = await newPage(browser);
  await open(anon, "/perguntas-frequentes");
  const count = anon.getByTestId("faq-count");
  const list = anon.getByTestId("faq-list");
  // DP-WEB-19: 12 por página; pesquisa e filtros sobre todo o catálogo.
  await expect(list.locator(":scope > li")).toHaveCount(12);
  await expect(anon.getByTestId("faq-pages")).toContainText("Página 1 de");
  await anon.getByTestId("faq-pages").getByRole("button", { name: "Ir para a página 2" }).click();
  await expect(anon.getByTestId("faq-pages")).toContainText("Página 2 de");
  await expect(list.locator(":scope > li")).toHaveCount(12);
  await anon.getByRole("searchbox").fill("MFA");
  await expect(count).toHaveText(/^[1-9]\d* perguntas?$/);
  await expect(anon.getByTestId("faq-pages")).toHaveCount(0);
  await expect(list).toContainText("dois passos");
  await anon.getByRole("searchbox").fill("TOTP");
  await expect(list.locator(":scope > li").first()).toBeVisible();
  // Filtro inicial ?area= (após a correcção do FaqCenter).
  await open(anon, "/perguntas-frequentes?area=seguranca");
  await expect(anon.locator("select").first()).toHaveValue("seguranca");
  const areaCount = Number((await count.innerText()).split(" ")[0]);
  expect(areaCount).toBeGreaterThan(0);
  expect(areaCount).toBeLessThan(20);

  await open(anon, "/academia");
  await expect(anon.locator("h1")).toBeVisible();
  await open(anon, "/relacionamento");
  await expect(anon.locator('a[href^="/cliente/relacionamento"]').first()).toBeVisible();

  await open(anon, "/produtos/kilvora-pos");
  await expect(anon.getByText("Em validação").first()).toBeVisible();

  await open(anon, "/produtos/kilvora-hcm");
  // WEB-PREMIUM-04: quatro vistas seleccionáveis; a vista activa amplia-se em <dialog>.
  const gallery = anon.getByTestId("gallery");
  await expect(gallery.getByRole("button")).toHaveCount(4);
  await gallery.getByRole("button").nth(1).click();
  await expect(gallery.getByRole("button").nth(1)).toHaveAttribute("aria-pressed", "true");
  await anon.getByRole("button", { name: "Ampliar: Gestão de colaboradores" }).click();
  await expect(anon.locator("dialog[open]")).toBeVisible();
  await anon.keyboard.press("Escape");
  await expect(anon.locator("dialog[open]")).toHaveCount(0);

  // Texto visível (o HTML contém `%25` = «%» codificado em ligações do simulador).
  expect(await anon.locator("body").innerText()).not.toMatch(/\b25\s?%/);

  // C9-R: a página inicial mostra avaliações publicadas e a campanha em exibição (dados
  // sintéticos de execuções anteriores na instância isolada); C9-W: impressão e clique contados.
  await open(anon, "/");
  await expect(anon.getByTestId("reviews-summary").first()).toBeVisible();
  const campaign = anon.getByTestId("campaign").first();
  await expect(campaign).toBeVisible();
  state.campaignTitle = (await campaign.locator("p").nth(1).innerText()).trim();
  await campaign.scrollIntoViewIfNeeded();
  await anon.waitForTimeout(1500);
  const cta = campaign.getByRole("link");
  if ((await cta.count()) > 0) await cta.first().click();
  await anon.waitForTimeout(1500);
});

test("WP-01B confidencialidade: HTML, JavaScript e API anónima sem dados reservados", async ({
  browser,
  request,
}) => {
  const anon = await newPage(browser);
  const reserved = /comiss[\s\S]{0,120}?\b25\s?%|\b25\s?%[\s\S]{0,120}?comiss/i;
  const scripts = new Set<string>();
  for (const path of [
    "/",
    "/produtos/kilvora-hcm",
    "/parceiros",
    "/perguntas-frequentes",
    "/academia",
  ]) {
    await open(anon, path);
    expect(await anon.locator("body").innerText(), path).not.toMatch(/\b25\s?%/);
    expect(await anon.content(), path).not.toMatch(reserved);
    for (const src of await anon
      .locator("script[src]")
      .evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).src)))
      scripts.add(src);
  }
  expect(scripts.size).toBeGreaterThan(0);
  for (const src of scripts) {
    const body = await (await request.get(src)).text();
    expect(body, src).not.toMatch(reserved);
  }

  const rpc = (fn: string, args: object) =>
    request.post(`${fx.apiUrl}/rest/v1/rpc/${fn}`, {
      headers: { apikey: fx.publishableKey, "content-type": "application/json" },
      data: args,
    });
  const reviews = await rpc("web_public_reviews", { p_product: "todos" });
  expect(reviews.status()).toBe(200);
  const reviewsText = await reviews.text();
  expect(reviewsText).not.toMatch(/@|author|email|contact|consent|moderat|profile/i);
  const faq = await rpc("web_public_faq", {});
  expect(faq.status()).toBe(200);
  expect(await faq.text()).not.toMatch(/rascunho/);
  for (const [fn, args] of [
    ["web_admin_reviews", { p_status: null }],
    ["web_my_feedback", {}],
    ["web_admin_metrics", {}],
    ["web_admin_campaign_stats", { p_days: 30 }],
  ] as const) {
    const denied = await rpc(fn, args);
    expect(denied.status(), fn).toBeGreaterThanOrEqual(400);
    expect(await denied.text(), fn).toContain("42501");
  }
  const table = await request.get(`${fx.apiUrl}/rest/v1/web_feedback?select=*`, {
    headers: { apikey: fx.publishableKey },
  });
  expect(table.status()).toBeGreaterThanOrEqual(400);
});

test("WP-02 MY KILVORA: avaliação com autorização fica pendente de moderação", async ({
  browser,
}) => {
  const a = await signUp(browser, client);
  pages.a = a;
  state.reviewComment = `Avaliação sintética ${run.runId} — percurso E2E sem dados reais.`;
  await open(a, "/cliente/avaliacoes");
  await a.locator("#web-review-product").selectOption("hcm");
  await a.locator("#web-review-rating").selectOption("5");
  await a.locator("#web-review-comment").fill(state.reviewComment);
  await a.locator("#web-review-displayName").fill("Pessoa Sintética");
  await a.locator("#web-review-consent").check();
  await submitOk(a, "web-review");
  await expect(a.getByTestId("my-reviews")).toContainText("Pendente");
  await a.screenshot({ path: join(SHOTS, "cliente-avaliacoes.png"), fullPage: true });
});

test("WP-03 MY KILVORA: reclamação com protocolo RL e histórico", async () => {
  const a = pages.a as Page;
  await open(a, "/cliente/relacionamento");
  await a.locator("#web-feedback-kind").selectOption("reclamacao");
  await a.locator("#web-feedback-product").selectOption("hcm");
  await a.locator("#web-feedback-subject").fill("Assunto sintético E2E");
  await a
    .locator("#web-feedback-description")
    .fill("Descrição sintética do percurso E2E, sem dados reais nem sensíveis.");
  await a.locator("#web-feedback-contactName").fill("Pessoa Sintética");
  await a.locator("#web-feedback-consentPrivacy").check();
  await a.getByTestId("web-feedback").getByRole("button").last().click();
  await expect(a).toHaveURL(/\/cliente\/relacionamento\/[0-9a-f-]{36}\?protocolo=RL-\d{4}-\d{6}$/);
  state.feedbackId = /relacionamento\/([0-9a-f-]{36})/.exec(a.url())?.[1] ?? "";
  state.protocol = /protocolo=(RL-\d{4}-\d{6})/.exec(a.url())?.[1] ?? "";
  await expect(a.getByTestId("feedback-status")).toHaveText("Recebido");
  await a.screenshot({ path: join(SHOTS, "cliente-relacionamento-detalhe.png"), fullPage: true });
});

test("WP-04 segregação: pessoal sem papel não vê conteúdos nem relacionamento", async ({
  browser,
}) => {
  const op0 = await staffSignIn(browser, fx.op0);
  for (const path of [
    "/interno/conteudos",
    "/interno/conteudos/campanhas",
    "/interno/relacionamento",
  ]) {
    await open(op0, path);
    await expect(op0.getByText(NOT_FOUND)).toBeVisible();
  }
  const com = await staffSignIn(browser, fx.com1);
  pages.com = com;
  await open(com, "/interno/relacionamento");
  await expect(com.getByText(NOT_FOUND)).toBeVisible();
  await open(com, `/interno/relacionamento/${state.feedbackId}`);
  await expect(com.getByText(NOT_FOUND)).toBeVisible();
});

test("WP-05 consola comercial: indicadores, moderação e campanha com pré-visualização", async () => {
  const com = pages.com as Page;
  await open(com, "/interno/conteudos");
  await expect(com.getByTestId("web-metrics")).toContainText("Avaliações pendentes");
  await com.screenshot({ path: join(SHOTS, "consola-conteudos.png"), fullPage: true });

  await open(com, "/interno/conteudos/avaliacoes");
  const item = com.getByTestId("admin-reviews").locator("li", { hasText: state.reviewComment });
  await expect(item).toBeVisible();
  const formId = await item.locator("form").getAttribute("data-testid");
  await item.locator("select").selectOption("publicar");
  await submitOk(com, formId ?? "");
  expect(
    db(
      `select status from private.web_reviews where comment = '${state.reviewComment.replace(/'/g, "''")}'`,
    ).trim(),
  ).toBe("publicada");

  await open(com, "/interno/conteudos/campanhas");
  await com.locator("details", { hasText: "Novo" }).first().locator("summary").click();
  const start = new Date(Date.now() + 3_600_000 - 3_600_000 * 2).toISOString().slice(0, 16);
  const end = new Date(Date.now() + 3_600_000 + 86_400_000 * 7).toISOString().slice(0, 16);
  await com.locator("#campanha-nova-title").fill(`Campanha sintética ${run.runId}`);
  await com.locator("#campanha-nova-cta_label").fill("Saber mais");
  await com.locator("#campanha-nova-link_url").fill("/produtos/kilvora-hcm");
  await com.locator("#campanha-nova-position").selectOption("home-faixa");
  await com.locator("#campanha-nova-starts_at").fill(start);
  await com.locator("#campanha-nova-ends_at").fill(end);
  await com.locator("#campanha-nova-active").check();
  await submitOk(com, "campanha-nova");
  await open(com, "/interno/conteudos/campanhas");
  const card = com.getByTestId("admin-campaigns").locator("li", {
    hasText: `Campanha sintética ${run.runId}`,
  });
  await expect(card).toContainText("Em exibição");
  await expect(card.getByTestId("campaign")).toBeVisible();
  // C9-W: a impressão e o clique registados no WP-01 aparecem nos indicadores.
  expect(
    Number(
      db(
        `select coalesce(sum(s.impressions), 0) from private.web_campaign_stats s join private.web_campaigns c on c.id = s.campaign_id where c.title = '${state.campaignTitle.replace(/'/g, "''")}'`,
      ).trim(),
    ),
  ).toBeGreaterThan(0);
  await com.screenshot({ path: join(SHOTS, "consola-campanhas.png"), fullPage: true });

  // Ligação insegura recusada no servidor.
  await com.locator("details", { hasText: "Novo" }).first().locator("summary").click();
  await com.locator("#campanha-nova-title").fill("Campanha insegura");
  await com.locator("#campanha-nova-cta_label").fill("Abrir");
  await com.locator("#campanha-nova-link_url").fill("javascript:alert(1)");
  await com.locator("#campanha-nova-starts_at").fill(start);
  await com.locator("#campanha-nova-ends_at").fill(end);
  await com.getByTestId("campanha-nova").getByRole("button").last().click();
  await expect(com.locator("#campanha-nova-estado")).toHaveAttribute("role", "alert");
});

test("WP-06 suporte: assumir, nota pública e estado; o cliente vê a resposta", async ({
  browser,
}) => {
  const adm = await staffSignIn(browser, fx.admin);
  pages.adm = adm;
  await open(adm, "/interno/relacionamento");
  await expect(adm.getByTestId("admin-feedback")).toContainText(state.protocol);
  await open(adm, `/interno/relacionamento/${state.feedbackId}`);
  await adm.locator("#web-feedback-update-status").selectOption("em_analise");
  await adm.locator("#web-feedback-update-assignSelf").check();
  await adm.locator("#web-feedback-update-note").fill("Resposta sintética da equipa de suporte.");
  await adm.locator("#web-feedback-update-notePublic").check();
  await submitOk(adm, "web-feedback-update");
  await open(adm, `/interno/relacionamento/${state.feedbackId}`);
  await expect(adm.getByTestId("admin-feedback-status")).toHaveText("Em análise");
  await adm.screenshot({ path: join(SHOTS, "consola-relacionamento.png"), fullPage: true });

  // Resolver sem resolução é recusado antes da base.
  await adm.locator("#web-feedback-update-status").selectOption("resolvido");
  await adm.getByTestId("web-feedback-update").getByRole("button").last().click();
  await expect(adm.locator("#web-feedback-update-estado")).toHaveAttribute("role", "alert");

  const a = pages.a as Page;
  await open(a, `/cliente/relacionamento/${state.feedbackId}`);
  await expect(a.getByTestId("feedback-status")).toHaveText("Em análise");
  await expect(a.getByTestId("feedback-detail").locator("..")).toContainText(
    "Resposta sintética da equipa de suporte.",
  );

  // DP-WEB-21: o cliente abre o pedido no Service Desk (o SD só aceita o próprio requerente); o
  // suporte associa a referência e o estado do pedido SD passa a ser apresentado (leitura).
  await open(a, "/cliente/suporte");
  await a.getByTestId("sd-novo").click();
  await a.locator("#sd-novo-pedido-serviceCode").selectOption("hcm_suporte");
  await a.locator("#sd-novo-pedido-kind").selectOption("incidente");
  await a.locator("#sd-novo-pedido-subject").fill("Pedido SD sintético do registo RL");
  await a
    .locator("#sd-novo-pedido-description")
    .fill("Descrição sintética do pedido no Service Desk.");
  await a.locator("#sd-novo-pedido-impact").selectOption("medio");
  await a.locator("#sd-novo-pedido-urgency").selectOption("media");
  await a.getByRole("button", { name: "Abrir pedido" }).click();
  await expect(a.getByTestId("sd-referencia")).toHaveText(/^SD-\d{4}-\d{6}$/);
  state.sdRef = (await a.getByTestId("sd-referencia").innerText()).trim();

  await open(adm, `/interno/relacionamento/${state.feedbackId}`);
  await adm.locator("#web-feedback-update-status").selectOption("encaminhado");
  await adm.locator("#web-feedback-update-sdReference").fill(state.sdRef);
  await submitOk(adm, "web-feedback-update");
  await open(adm, `/interno/relacionamento/${state.feedbackId}`);
  await expect(adm.getByTestId("admin-feedback-sd")).toContainText(state.sdRef);
  await expect(adm.getByTestId("admin-feedback-sd")).toContainText(/Aberto|Em triagem|Atribuído/);
  await open(a, `/cliente/relacionamento/${state.feedbackId}`);
  await expect(a.getByTestId("feedback-sd")).toContainText(state.sdRef);
});

test("WP-07 capturas: páginas públicas em desktop, tablet e mobile, claro e escuro", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const viewports = {
    desktop: { width: 1440, height: 900 },
    tablet: { width: 820, height: 1180 },
    mobile: { width: 390, height: 844 },
  } as const;
  const paths = {
    inicio: "/",
    hcm: "/produtos/kilvora-hcm",
    pos: "/produtos/kilvora-pos",
    faq: "/perguntas-frequentes",
    academia: "/academia",
    relacionamento: "/relacionamento",
  } as const;
  for (const scheme of ["light", "dark"] as const) {
    for (const [device, viewport] of Object.entries(viewports)) {
      const context = await browser.newContext({ viewport, colorScheme: scheme });
      contexts.push(context);
      const page = await context.newPage();
      for (const [name, path] of Object.entries(paths)) {
        await open(page, path);
        await page.screenshot({
          path: join(SHOTS, `${name}-${device}-${scheme}.png`),
          fullPage: name !== "inicio" && name !== "hcm",
        });
      }
    }
  }
});
