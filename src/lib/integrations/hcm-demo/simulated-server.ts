import {
  DEMO_REQUESTS_PATH,
  type DemoEnvironmentResponse,
  demoEnvironmentRequestSchema,
} from "./contract";
import { type NonceStore, memoryNonceStore, sha256Hex, verifyRequest } from "./signing";

/**
 * Implementação SIMULADA do receptor `integracao-demo-1` (só local e testes; em memória).
 * Reproduz o comportamento exigido ao ambiente DEMO do HCM sem lhe tocar: verificação HMAC,
 * janela temporal, nonce, idempotência (mesma chave + mesmo corpo → mesma resposta; outro corpo
 * → 409), validação estrita do pedido e modos de indisponibilidade. Nunca cria contas nem
 * devolve credenciais.
 */

export type SimulatedMode = "ok" | "down" | "rate_limited" | "hang" | "reject";

export function createSimulatedHcmDemoServer(options: {
  secret: string;
  basePath?: string;
  now?: () => number;
  nonces?: NonceStore;
}) {
  const now = options.now ?? (() => Date.now());
  const nonces = options.nonces ?? memoryNonceStore();
  const expectedPath = (options.basePath ?? "/app").replace(/\/+$/u, "") + DEMO_REQUESTS_PATH;
  const idempotent = new Map<string, { bodyHash: string; response: DemoEnvironmentResponse }>();
  let mode: SimulatedMode = "ok";
  let created = 0;

  const json = (status: number, payload: unknown) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { "content-type": "application/json" },
    });

  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (mode === "down") return json(503, { error: "unavailable" });
    if (mode === "rate_limited") return json(429, { error: "rate_limited" });
    if (mode === "hang") {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    }
    if ((init?.method ?? "GET") !== "POST" || url.pathname !== expectedPath) {
      return json(404, { error: "not_found" });
    }
    const body = typeof init?.body === "string" ? init.body : "";
    const verified = verifyRequest({
      secret: options.secret,
      method: "POST",
      path: url.pathname,
      headers: new Headers(init?.headers),
      body,
      nowSeconds: Math.floor(now() / 1000),
      nonces,
    });
    if (!verified.ok) return json(401, { error: verified.failure });

    const previous = idempotent.get(verified.idempotencyKey);
    if (previous) {
      return previous.bodyHash === sha256Hex(body)
        ? json(200, previous.response)
        : json(409, { error: "idempotency_conflict" });
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body);
    } catch {
      return json(422, { error: "invalid_request" });
    }
    const request = demoEnvironmentRequestSchema.safeParse(parsedBody);
    if (!request.success) return json(422, { error: "invalid_request" });

    const accepted = mode !== "reject";
    if (accepted) created += 1;
    const response: DemoEnvironmentResponse = {
      contract: request.data.contract,
      reference: request.data.reference,
      status: accepted ? "aceite" : "recusado",
      externalId: accepted ? `sim_${sha256Hex(verified.idempotencyKey).slice(0, 16)}` : null,
      reason: accepted ? null : "capacidade",
    };
    idempotent.set(verified.idempotencyKey, { bodyHash: sha256Hex(body), response });
    return json(201, response);
  };

  return {
    fetch: fetchImpl as typeof fetch,
    setMode(next: SimulatedMode) {
      mode = next;
    },
    /** Ambientes «criados» (para provar que reenvios idempotentes não duplicam). */
    get created() {
      return created;
    },
  };
}
