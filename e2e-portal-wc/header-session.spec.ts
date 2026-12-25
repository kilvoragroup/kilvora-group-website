import { type Page, expect, test } from "@playwright/test";

import { newRun } from "../e2e-portal/support/data";
import { messageIds, waitForVerifyLink } from "../e2e-portal/support/mailpit";
import { loadFixtures } from "../e2e-portal-a4/support";

/**
 * UX-PREMIUM.R3 — Cabeçalho inteligente por sessão (instância Supabase LOCAL ISOLADA, cliente
 * SINTÉTICO criado pela interface). Prova que, depois de «Terminar sessão», o cabeçalho público e
 * a ligação «Entrar» ficam visíveis e clicáveis SEM recarregar a página — também depois de recuar
 * e avançar no histórico. Cobre a regressão em que a rota anterior, preservada oculta pelo Next 16
 * (Activity, `display: none`), mantinha `[data-workspace]` no DOM e escondia o cabeçalho público.
 */

test.describe.configure({ mode: "serial" });

const fx = loadFixtures();
const client = newRun().user("r3h");
const ACCOUNT = /^(Entrar|MY KILVORA|Consola interna)$/;

/** Ligação de conta visível no cabeçalho em desktop (o menu móvel tem a sua própria cópia). */
function accountLink(page: Page) {
  return page.locator("header a:visible").filter({ hasText: ACCOUNT });
}

test("R3: terminar sessão mostra «Entrar» visível e clicável, sem recarregar, com recuar/avançar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // Cliente sintético: registo + confirmação pelo correio local (Mailpit).
  const seen = await messageIds(fx.mailpitUrl, client.email);
  await page.goto("/cliente/criar-conta");
  await page.locator("#registo-nome").fill(client.fullName);
  await page.locator("#registo-empresa").fill(client.company);
  await page.locator("#registo-email").fill(client.email);
  await page.locator("#registo-palavra-passe").fill(client.password);
  await page.locator("#registo-confirmacao").fill(client.password);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.locator("#registo-mensagem")).toContainText("Pedido de registo recebido");
  const { link } = await waitForVerifyLink(fx.mailpitUrl, client.email, seen);
  await page.goto(link);
  await expect(page).toHaveURL(/\/cliente$/);

  // Com sessão: a página pública mostra «MY KILVORA».
  await page.goto("/");
  await expect(accountLink(page)).toHaveText("MY KILVORA");

  // Navegação suave até à área de trabalho: o cabeçalho público fica oculto.
  await page.evaluate(() => {
    (window as unknown as { __semRecarga?: boolean }).__semRecarga = true;
  });
  await accountLink(page).click();
  await expect(page).toHaveURL(/\/cliente$/);
  await expect(page.locator("[data-workspace]")).toBeVisible();
  await expect(accountLink(page)).toHaveCount(0);

  // Terminar sessão → entrada; cabeçalho público e «Entrar» visíveis.
  await page.getByRole("button", { name: "Terminar sessão" }).first().click();
  await expect(page).toHaveURL(/\/cliente\/entrar/);
  await expect(page.locator("header nav").first()).toBeVisible();
  await expect(accountLink(page)).toHaveText("Entrar");

  // Regresso suave à página inicial: «Entrar» continua visível.
  await page.locator('header a[href="/"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(accountLink(page)).toHaveText("Entrar");

  // Recuar e avançar: sem reaparecer «MY KILVORA» nem esconder o cabeçalho.
  await page.goBack();
  await expect(page).toHaveURL(/\/cliente\/entrar/);
  await expect(accountLink(page)).toHaveText("Entrar");
  await page.goForward();
  await expect(page).toHaveURL(/\/$/);
  await expect(accountLink(page)).toHaveText("Entrar");

  // Nenhum recarregamento ocorreu (a marca na janela sobreviveu a toda a navegação).
  expect(
    await page.evaluate(() => (window as unknown as { __semRecarga?: boolean }).__semRecarga),
  ).toBe(true);

  // «Entrar» é clicável e leva à entrada.
  await accountLink(page).click();
  await expect(page).toHaveURL(/\/cliente\/entrar$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar na KILVORA");
});
