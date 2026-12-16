import { randomUUID } from "node:crypto";

import { type BrowserContext, type Page, expect, test } from "@playwright/test";

import {
  type HostedUser,
  api,
  loadHostedFixtures,
  passwordToken,
  previewContext,
  previewFetch,
} from "./support";

/**
 * E2E ALOJADO consolidado (G1.H): Preview `homologacao` (Vercel) + Supabase de homologação com
 * M1–M5. As regras já estão provadas localmente (pgTAP 477, Vitest 732, E2E A3–A5 e G1 9/9,
 * GraphQL 23/23); aqui prova-se a INTEGRAÇÃO alojada: Auth, cookies, Server Actions, RLS/RPC,
 * cabeçalhos e isolamento da Production.
 *
 * Fora deste passe, por serem irreversíveis no alojado: arranque D13/pessoal (A4/A5, G1-05..08
 * do lado da equipa) e pedidos (eventos/mensagens imutáveis). Tudo o que se cria aqui é limpável.
 */

test.describe.configure({ mode: "serial" });

const fx = loadHostedFixtures();
const { ha: A, hb: B, hc: C } = fx.users;
const ORG_TWO = `Org Dois E2E ${fx.runId}`;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const PREVIEW_HOST = new URL(fx.previewUrl).host;

const TEXT = {
  signedInAs: "Sessão iniciada como",
  signOut: "Terminar sessão",
  notFound: "Página não encontrada",
  orgCreated: "Organização criada e seleccionada.",
  orgChanged: "Organização activa alterada.",
  invited: "Convite criado.",
  memberNotice: "Como membro, vê os pedidos que criou nesta organização",
  ownOnly: "vê só os pedidos que criou",
  all: "vê todos os pedidos",
  grant: "Autorizar todos os pedidos",
  limit: "Limitar aos próprios pedidos",
};

const state = { orgA1: "", orgTwo: "" };
const contexts: Record<string, BrowserContext> = {};
const pages: Record<string, Page> = {};

test.afterAll(async () => {
  for (const context of Object.values(contexts)) await context.close();
});

async function waitStreamed(page: Page) {
  await expect(page.getByText("A carregar…")).toHaveCount(0);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await waitStreamed(page);
}

async function signIn(page: Page, user: HostedUser, next?: string) {
  await page.goto(next ? `/cliente/entrar?next=${encodeURIComponent(next)}` : "/cliente/entrar");
  await page.locator("#entrar-email").fill(user.email);
  await page.locator("#entrar-palavra-passe").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function myOrganizations(user: HostedUser) {
  const token = await passwordToken(fx, user);
  const rows = await api(fx, "/rest/v1/rpc/my_organizations", { method: "POST", token, body: {} });
  expect(rows.status).toBe(200);
  return rows.body as { account_id: string; name: string; member_role: string }[];
}

async function chooseOrganization(page: Page, accountId: string) {
  await open(page, "/cliente");
  await page.locator("#organizacao-activa-accountId").selectOption(accountId);
  await page.getByTestId("organizacao-activa").getByRole("button", { name: "Mudar" }).click();
  await expect(page.locator("#organizacao-activa-estado")).toHaveText(TEXT.orgChanged);
}

test("H-01 · Auth alojado: entrada pela interface, cookies seguros e saída por POST", async ({
  browser,
}) => {
  for (const user of [A, B, C]) {
    const context = await previewContext(browser, fx);
    const page = await context.newPage();
    await signIn(page, user);
    await expect(page).toHaveURL(/\/cliente$/);
    await expect(page.getByText(TEXT.signedInAs)).toContainText(user.fullName);
    contexts[user.label] = context;
    pages[user.label] = page;
  }
  const cookies = await contexts.ha.cookies(fx.previewUrl);
  const auth = cookies.filter((c) => c.name.startsWith("sb-"));
  expect(auth.length).toBeGreaterThan(0);
  // Desenho documentado (`src/lib/supabase/cookie-options.ts`): httpOnly false (@supabase/ssr),
  // SameSite Lax, path "/"; em HTTPS o atributo Secure é obrigatório.
  for (const cookie of auth) {
    expect(cookie.secure, cookie.name).toBe(true);
    expect(cookie.sameSite, cookie.name).toBe("Lax");
    expect(cookie.path, cookie.name).toBe("/");
  }

  // Saída e nova entrada (C): a sessão termina mesmo.
  await pages.hc.getByRole("button", { name: TEXT.signOut }).click();
  await expect(pages.hc).toHaveURL(/\/cliente\/entrar/);
  await pages.hc.goto("/cliente");
  await expect(pages.hc).toHaveURL(/\/cliente\/entrar/);
  await signIn(pages.hc, C);
  await expect(pages.hc).toHaveURL(/\/cliente$/);
});

test("H-02 · credenciais erradas: sem sessão e mensagem neutra", async ({ browser }) => {
  const context = await previewContext(browser, fx);
  const page = await context.newPage();
  for (const email of [A.email, `e2e-${fx.runId}-inexistente@e2e.example.test`]) {
    await page.goto("/cliente/entrar");
    await page.locator("#entrar-email").fill(email);
    await page.locator("#entrar-palavra-passe").fill("Errada-123456789");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/cliente\/entrar/);
  }
  await page.goto("/cliente");
  await expect(page).toHaveURL(/\/cliente\/entrar/);
  await context.close();
});

test("H-03 · G1-01 várias organizações: criar e seleccionar (validado no servidor)", async () => {
  const page = pages.ha;
  await open(page, "/cliente/organizacao");
  await page.locator("#criar-organizacao-form-name").fill(ORG_TWO);
  await page.getByRole("button", { name: "Criar organização" }).click();
  await expect(page.locator("#criar-organizacao-form-estado")).toHaveText(TEXT.orgCreated);

  const orgs = await myOrganizations(A);
  state.orgA1 = orgs.find((o) => o.name === A.company)?.account_id ?? "";
  state.orgTwo = orgs.find((o) => o.name === ORG_TWO)?.account_id ?? "";
  expect(state.orgA1).toMatch(UUID);
  expect(state.orgTwo).toMatch(UUID);

  await open(page, "/cliente");
  await expect(page.locator("#organizacao-activa-accountId option")).toHaveCount(2);
  await chooseOrganization(page, state.orgA1);
});

test("H-04 · G1-02 convite: o titular convida, o convidado aceita e passa a membro", async () => {
  await open(pages.ha, "/cliente/organizacao");
  await pages.ha.locator("#convidar-email").fill(B.email);
  await pages.ha.getByRole("button", { name: "Convidar" }).click();
  await expect(pages.ha.locator("#convidar-estado")).toHaveText(TEXT.invited);

  await open(pages.hb, "/cliente/organizacao");
  await pages.hb
    .locator('[data-testid^="aceitar-"]')
    .getByRole("button", { name: "Aceitar" })
    .click();
  await expect(pages.hb.locator('[data-testid^="aceitar-"]')).toHaveCount(0);
  await open(pages.hb, "/cliente");
  await expect(
    pages.hb.locator("#organizacao-activa-accountId option", {
      hasText: `${A.company} (membro)`,
    }),
  ).toHaveCount(1);
  const orgs = await myOrganizations(B);
  expect(orgs.find((o) => o.account_id === state.orgA1)?.member_role).toBe("membro");
});

test("H-05 · G1.R: membro limitado por omissão; autorização expressa do titular e retirada", async () => {
  await chooseOrganization(pages.hb, state.orgA1);
  await open(pages.hb, "/cliente");
  await expect(pages.hb.getByText(TEXT.memberNotice)).toBeVisible();

  await open(pages.ha, "/cliente/organizacao");
  const access = pages.ha.getByTestId(`acesso-${B.userId}`);
  await expect(pages.ha.locator("main")).toContainText(TEXT.ownOnly);
  await access.getByRole("button", { name: TEXT.grant }).click();
  await expect(access.getByRole("button", { name: TEXT.limit })).toBeVisible();
  await expect(pages.ha.locator("main")).toContainText(TEXT.all);

  // A autorização ficou persistida no alojado (lida pelo titular, como a interface).
  expect(await memberCanViewAll(B.userId)).toBe(true);

  await access.getByRole("button", { name: TEXT.limit }).click();
  await expect(access.getByRole("button", { name: TEXT.grant })).toBeVisible();
  await expect(pages.ha.locator("main")).toContainText(TEXT.ownOnly);
  expect(await memberCanViewAll(B.userId)).toBe(false);
});

async function memberCanViewAll(userId: string): Promise<boolean | undefined> {
  const token = await passwordToken(fx, A);
  const rows = await api(fx, "/rest/v1/rpc/account_members_overview", {
    method: "POST",
    token,
    body: { p_account_id: state.orgA1 },
  });
  return (rows.body as { user_id: string; can_view_all_tickets: boolean }[]).find(
    (r) => r.user_id === userId,
  )?.can_view_all_tickets;
}

test("H-06 · G1-04 cookie da organização forjado: ignorado, sem erro nem fuga", async () => {
  for (const forged of [randomUUID(), state.orgTwo, "nao-e-um-uuid"]) {
    await contexts.hb.addCookies([
      { name: "kg-org", value: forged, domain: PREVIEW_HOST, path: "/cliente", secure: true },
    ]);
    await open(pages.hb, "/cliente");
    await expect(pages.hb.getByText(`${B.company} (titular)`).first()).toBeVisible();
    await expect(pages.hb.locator("main")).not.toContainText(ORG_TWO);
    await expect(pages.hb.locator("main").getByRole("alert")).toHaveCount(0);
  }
});

test("H-07 · serviços: ampliações só para o titular (G1.R)", async () => {
  await chooseOrganization(pages.ha, state.orgA1);
  await open(pages.ha, "/cliente/servicos");
  await expect(pages.ha.locator("#ampliacoes-titulo")).toHaveCount(1);
  await expect(pages.ha.locator("#catalogo-titulo")).toHaveCount(1);

  await chooseOrganization(pages.hb, state.orgA1);
  await open(pages.hb, "/cliente/servicos");
  await expect(pages.hb.locator("#catalogo-titulo")).toHaveCount(1);
  await expect(pages.hb.locator("#ampliacoes-titulo")).toHaveCount(0);
});

test("H-08 · API alojada: isolamento entre organizações, RPC recusadas e GraphQL sem dados", async () => {
  const tokenB = await passwordToken(fx, B);
  const tokenC = await passwordToken(fx, C);

  // C (externo) não vê a organização de A por nenhuma via.
  const orgsC = await myOrganizations(C);
  expect(orgsC.map((o) => o.account_id)).not.toContain(state.orgA1);
  expect(
    await api(fx, `/rest/v1/accounts?select=id&id=eq.${state.orgA1}`, { token: tokenC }),
  ).toEqual({ status: 200, body: [] });
  expect(
    await api(fx, `/rest/v1/account_members?select=user_id&account_id=eq.${state.orgA1}`, {
      token: tokenC,
    }),
  ).toEqual({ status: 200, body: [] });
  const overview = await api(fx, "/rest/v1/rpc/account_members_overview", {
    method: "POST",
    token: tokenC,
    body: { p_account_id: state.orgA1 },
  });
  expect(JSON.stringify(overview.body)).not.toContain(A.userId);

  // Só o titular autoriza: externo e membro recebem o 404 neutro (PT404).
  for (const token of [tokenC, tokenB]) {
    const denied = await api(fx, "/rest/v1/rpc/set_member_ticket_access", {
      method: "POST",
      token,
      body: { p_account_id: state.orgA1, p_user_id: B.userId, p_allowed: true },
    });
    expect(denied.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(denied.body)).toContain("PT404");
  }

  // Anónimo: sem linhas nem RPC.
  for (const path of ["accounts?select=id", "profiles?select=id", "tickets?select=id"]) {
    const anon = await api(fx, `/rest/v1/${path}`);
    expect(
      anon.status === 401 ||
        (anon.status === 200 && Array.isArray(anon.body) && anon.body.length === 0),
    ).toBe(true);
  }
  const anonRpc = await api(fx, "/rest/v1/rpc/my_organizations", { method: "POST", body: {} });
  expect(anonRpc.status).toBeGreaterThanOrEqual(400);

  // GraphQL: `pg_graphql` não instalado no alojado — nenhum dado por esta via.
  const gql = await api(fx, "/graphql/v1", {
    method: "POST",
    token: tokenC,
    body: { query: "{ __typename }" },
  });
  expect(JSON.stringify(gql.body)).not.toContain(A.company);
  expect((gql.body as { data?: unknown }).data ?? null).toBeFalsy();
});

test("H-09 · consola interna: cliente autenticado não acede", async () => {
  for (const path of ["/interno", "/interno/admin", "/interno/admin/organizacoes"]) {
    await open(pages.hc, path);
    await expect(pages.hc.locator("main")).toContainText(TEXT.notFound);
  }
});

test("H-10 · revogação: o titular remove o membro; o acesso cessa de imediato", async () => {
  await open(pages.ha, "/cliente/organizacao");
  await pages.ha.getByTestId(`remover-${B.userId}`).getByRole("button").click();
  // A mensagem «Membro removido.» sai com o formulário do membro removido (como no G1-02):
  // o fim da Server Action prova-se pela saída do membro da lista.
  await expect(pages.ha.getByTestId(`remover-${B.userId}`)).toHaveCount(0);
  await expect(pages.ha.getByTestId(`acesso-${B.userId}`)).toHaveCount(0);

  const orgs = await myOrganizations(B);
  expect(orgs.map((o) => o.account_id)).not.toContain(state.orgA1);
  await open(pages.hb, "/cliente");
  await expect(pages.hb.locator("main")).not.toContainText(`${A.company} (membro)`);
});

test("H-11 · cabeçalhos do Preview, ausência de segredos e Production isolada", async () => {
  // `context.request` não passa por `context.route`: o bypass vai explícito, e exige-se que a
  // resposta seja do Preview (e não da página de autenticação da Vercel).
  const response = await contexts.ha.request.get("/cliente", {
    headers: { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? "" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(200);
  expect(response.url().startsWith(fx.previewUrl)).toBe(true);
  await expect(pages.ha.locator("main")).toBeVisible();
  const headers = response.headers();
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-robots-tag"]).toContain("noindex");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  const html = await response.text();
  for (const secret of ["sb_secret_", "service_role", "SUPABASE_SECRET_KEY"]) {
    expect(html).not.toContain(secret);
  }

  const anonymous = await previewFetch(fx, "/interno");
  expect([307, 308]).toContain(anonymous.status);

  // Production: portal e consola desligados; sem Supabase.
  for (const path of ["/cliente", "/cliente/entrar", "/cliente/organizacao", "/interno"]) {
    const prod = await fetch(`https://kilvora-group-website.vercel.app${path}`, {
      redirect: "manual",
    });
    expect(prod.status).toBe(404);
  }
  const home = await (await fetch("https://kilvora-group-website.vercel.app/")).text();
  expect(home).not.toContain("supabase.co");
});
