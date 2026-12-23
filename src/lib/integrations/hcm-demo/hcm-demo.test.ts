import { describe, expect, it } from "vitest";

import { createHcmDemoClient } from "./client";
import { CONTRACT_VERSION, type DemoEnvironmentRequest, HEADERS } from "./contract";
import { HCM_DEMO_BASE_URL, hcmDemoIntegrationStatus, isHcmDemoIntegrationEnabled } from "./config";
import { memoryNonceStore, sign, verifyRequest } from "./signing";
import { createSimulatedHcmDemoServer } from "./simulated-server";

const SECRET = "s".repeat(48); // sintético, só para testes
const NOW = Date.UTC(2026, 11, 22, 10, 0, 0);
const BASE = "https://hcm-demo.example.test/app";

const request: DemoEnvironmentRequest = {
  contract: CONTRACT_VERSION,
  reference: "KG-2026-000123",
  product: "hcm",
  country: "AO",
  employees: 85,
  scheduledAt: "2027-01-10T09:00:00.000Z",
  environment: "sintetico",
};

let counter = 0;
const nonce = () => `nonce_${String(++counter).padStart(20, "0")}`;

function setup(now = () => NOW) {
  const server = createSimulatedHcmDemoServer({ secret: SECRET, now });
  const client = createHcmDemoClient({
    enabled: true,
    baseUrl: BASE,
    secret: SECRET,
    fetch: server.fetch,
    now: () => NOW,
    nonce,
    timeoutMs: 50,
  });
  return { server, client };
}

describe("integracao-demo-1 — configuração", () => {
  it("está preparada para o ambiente DEMO mas bloqueada (O-6, RS-2, RI-8), sem acesso autónomo", () => {
    const status = hcmDemoIntegrationStatus();
    expect(status.baseUrl).toBe("https://kilvora-hcm-demo.onrender.com/app");
    expect(HCM_DEMO_BASE_URL).toBe(status.baseUrl);
    expect(status.enabled).toBe(false);
    expect(status.autonomousAccess).toBe(false);
    expect(status.blockers).toEqual(["O-6", "RS-2", "RI-8"]);
    expect(isHcmDemoIntegrationEnabled()).toBe(false);
  });

  it("desligado: nenhuma chamada de rede", async () => {
    let calls = 0;
    const client = createHcmDemoClient({
      enabled: false,
      baseUrl: BASE,
      secret: SECRET,
      fetch: (async () => {
        calls += 1;
        return new Response("{}");
      }) as typeof fetch,
    });
    const result = await client.requestEnvironment(request, 1);
    expect(result).toEqual({ ok: false, error: "disabled", retryable: false });
    expect(calls).toBe(0);
  });

  it("recusa segredo curto e URL sem https", async () => {
    const short = createHcmDemoClient({ enabled: true, baseUrl: BASE, secret: "curto" });
    expect((await short.requestEnvironment(request, 1)).ok).toBe(false);
    const http = createHcmDemoClient({
      enabled: true,
      baseUrl: "http://hcm-demo.example.test/app",
      secret: SECRET,
    });
    expect(await http.requestEnvironment(request, 1)).toMatchObject({ error: "disabled" });
  });
});

describe("integracao-demo-1 — adaptador e servidor simulado", () => {
  it("pedido válido é aceite com identificador opaco (sem credenciais)", async () => {
    const { client, server } = setup();
    const result = await client.requestEnvironment(request, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.status).toBe("aceite");
    expect(result.value.externalId).toMatch(/^sim_[0-9a-f]{16}$/);
    expect(JSON.stringify(result.value)).not.toMatch(/password|token|senha|https?:/i);
    expect(server.created).toBe(1);
  });

  it("valida o pedido antes de assinar (dados pessoais ou campos extra são recusados)", async () => {
    const { client, server } = setup();
    const withEmail = { ...request, email: "x@example.test" } as unknown as DemoEnvironmentRequest;
    expect(await client.requestEnvironment(withEmail, 1)).toMatchObject({
      error: "invalid_request",
    });
    expect(await client.requestEnvironment({ ...request, reference: "ABC" }, 1)).toMatchObject({
      error: "invalid_request",
    });
    expect(await client.requestEnvironment(request, 0)).toMatchObject({
      error: "invalid_request",
    });
    expect(server.created).toBe(0);
  });

  it("idempotência: reenvio com a mesma chave devolve a mesma resposta sem duplicar", async () => {
    const { client, server } = setup();
    const first = await client.requestEnvironment(request, 1);
    const second = await client.requestEnvironment(request, 1);
    expect(second).toEqual(first);
    expect(server.created).toBe(1);
  });

  it("idempotência: mesma chave com outro corpo → conflito", async () => {
    const { client } = setup();
    await client.requestEnvironment(request, 1);
    const changed = await client.requestEnvironment({ ...request, employees: 90 }, 1);
    expect(changed).toEqual({ ok: false, error: "idempotency_conflict", retryable: false });
  });

  it("segredo errado → rejeição de autenticação, sem reenvio", async () => {
    const { server } = setup();
    const wrong = createHcmDemoClient({
      enabled: true,
      baseUrl: BASE,
      secret: "x".repeat(48),
      fetch: server.fetch,
      now: () => NOW,
      nonce,
    });
    expect(await wrong.requestEnvironment(request, 1)).toEqual({
      ok: false,
      error: "rejected_auth",
      retryable: false,
    });
  });

  it("instante fora da janela (expiração) é recusado", async () => {
    const { client } = setup(() => NOW + 10 * 60 * 1000);
    expect(await client.requestEnvironment(request, 1)).toMatchObject({ error: "rejected_auth" });
  });

  it("indisponibilidade: 503, 429 e tempo limite são reenviáveis", async () => {
    const { client, server } = setup();
    server.setMode("down");
    expect(await client.requestEnvironment(request, 1)).toEqual({
      ok: false,
      error: "unavailable",
      retryable: true,
    });
    server.setMode("rate_limited");
    expect((await client.requestEnvironment(request, 1)).ok).toBe(false);
    server.setMode("hang");
    expect(await client.requestEnvironment(request, 1)).toMatchObject({
      error: "unavailable",
      retryable: true,
    });
    server.setMode("ok");
    expect((await client.requestEnvironment(request, 1)).ok).toBe(true);
  });

  it("erro de rede → indisponível; resposta malformada → recusada", async () => {
    const offline = createHcmDemoClient({
      enabled: true,
      baseUrl: BASE,
      secret: SECRET,
      fetch: (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch,
    });
    expect(await offline.requestEnvironment(request, 1)).toMatchObject({ error: "unavailable" });
    const bogus = createHcmDemoClient({
      enabled: true,
      baseUrl: BASE,
      secret: SECRET,
      fetch: (async () =>
        new Response(JSON.stringify({ contract: CONTRACT_VERSION, reference: "KG-2026-999999" }), {
          status: 200,
        })) as typeof fetch,
    });
    expect(await bogus.requestEnvironment(request, 1)).toMatchObject({
      error: "invalid_response",
    });
  });
});

describe("integracao-demo-1 — verificação do receptor", () => {
  const body = JSON.stringify(request);
  const parts = {
    method: "POST",
    path: "/app/integracao-demo-1/pedidos",
    timestamp: Math.floor(NOW / 1000),
    nonce: "n".repeat(32),
    idempotencyKey: "KG-2026-000123:v1",
    body,
  };
  const headersFor = (signature: string) =>
    new Headers({
      [HEADERS.version]: CONTRACT_VERSION,
      [HEADERS.timestamp]: String(parts.timestamp),
      [HEADERS.nonce]: parts.nonce,
      [HEADERS.idempotency]: parts.idempotencyKey,
      [HEADERS.signature]: signature,
    });
  const verify = (headers: Headers, nonces = memoryNonceStore(), changedBody = body) =>
    verifyRequest({
      secret: SECRET,
      method: "POST",
      path: parts.path,
      headers,
      body: changedBody,
      nowSeconds: parts.timestamp,
      nonces,
    });

  it("aceita uma vez; o mesmo nonce é recusado (replay)", () => {
    const nonces = memoryNonceStore();
    const headers = headersFor(sign(SECRET, parts));
    expect(verify(headers, nonces).ok).toBe(true);
    expect(verify(headers, nonces)).toEqual({ ok: false, failure: "replay" });
  });

  it("corpo adulterado invalida a assinatura", () => {
    const headers = headersFor(sign(SECRET, parts));
    expect(verify(headers, memoryNonceStore(), body.replace("85", "86"))).toEqual({
      ok: false,
      failure: "signature",
    });
  });

  it("versão do contrato e cabeçalhos em falta são recusados", () => {
    const headers = headersFor(sign(SECRET, parts));
    headers.set(HEADERS.version, "integracao-demo-0");
    expect(verify(headers)).toEqual({ ok: false, failure: "contract" });
    const missing = headersFor(sign(SECRET, parts));
    missing.delete(HEADERS.nonce);
    expect(verify(missing)).toEqual({ ok: false, failure: "headers" });
  });
});
