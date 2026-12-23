import {
  DEMO_REQUESTS_PATH,
  type DemoEnvironmentRequest,
  type DemoEnvironmentResponse,
  demoEnvironmentRequestSchema,
  demoEnvironmentResponseSchema,
  idempotencyKeyFor,
} from "./contract";
import { newNonce, signedHeaders } from "./signing";

/**
 * Adaptador servidor-a-servidor do contrato `integracao-demo-1`.
 *
 * - Valida o pedido antes de assinar e a resposta antes de a aceitar (nada de confiar no remoto).
 * - Indisponibilidade tratada: tempo limite (AbortController), erro de rede, 5xx e 429 →
 *   `unavailable` com `retryable: true`; o chamador decide reenviar com a MESMA chave de
 *   idempotência (o receptor devolve a resposta original, sem duplicar o ambiente).
 * - 401/403 → `rejected_auth` (nunca reenviar); 409 → `idempotency_conflict`; 4xx → `invalid`.
 * - Desligado por omissão: sem `enabled: true` não há qualquer chamada de rede.
 */

export type HcmDemoClientOptions = {
  readonly enabled: boolean;
  readonly baseUrl: string;
  readonly secret: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  readonly now?: () => number;
  readonly nonce?: () => string;
};

export type HcmDemoError =
  | "disabled"
  | "invalid_request"
  | "unavailable"
  | "rejected_auth"
  | "idempotency_conflict"
  | "invalid"
  | "invalid_response";

export type HcmDemoResult =
  | { readonly ok: true; readonly value: DemoEnvironmentResponse }
  | { readonly ok: false; readonly error: HcmDemoError; readonly retryable: boolean };

const failure = (error: HcmDemoError, retryable = false): HcmDemoResult => ({
  ok: false,
  error,
  retryable,
});

export function createHcmDemoClient(options: HcmDemoClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  const now = options.now ?? (() => Date.now());
  const nonce = options.nonce ?? newNonce;

  return {
    async requestEnvironment(
      request: DemoEnvironmentRequest,
      demoVersion: number,
    ): Promise<HcmDemoResult> {
      if (!options.enabled) return failure("disabled");
      const parsed = demoEnvironmentRequestSchema.safeParse(request);
      if (!parsed.success || !Number.isInteger(demoVersion) || demoVersion < 1) {
        return failure("invalid_request");
      }
      if (!options.secret || options.secret.length < 32) return failure("disabled");
      let url: URL;
      try {
        url = new URL(options.baseUrl.replace(/\/+$/u, "") + DEMO_REQUESTS_PATH);
      } catch {
        return failure("disabled");
      }
      if (url.protocol !== "https:" && url.hostname !== "localhost") return failure("disabled");

      const body = JSON.stringify(parsed.data);
      const headers = signedHeaders(options.secret, {
        method: "POST",
        path: url.pathname,
        timestamp: Math.floor(now() / 1000),
        nonce: nonce(),
        idempotencyKey: idempotencyKeyFor(parsed.data.reference, demoVersion),
        body,
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await doFetch(url, {
          method: "POST",
          headers,
          body,
          signal: controller.signal,
          redirect: "error",
          cache: "no-store",
        });
      } catch {
        return failure("unavailable", true);
      } finally {
        clearTimeout(timer);
      }

      if (response.status === 429 || response.status >= 500) return failure("unavailable", true);
      if (response.status === 401 || response.status === 403) return failure("rejected_auth");
      if (response.status === 409) return failure("idempotency_conflict");
      if (response.status < 200 || response.status >= 300) return failure("invalid");

      let json: unknown;
      try {
        json = await response.json();
      } catch {
        return failure("invalid_response");
      }
      const checked = demoEnvironmentResponseSchema.safeParse(json);
      if (!checked.success || checked.data.reference !== parsed.data.reference) {
        return failure("invalid_response");
      }
      return { ok: true, value: checked.data };
    },
  };
}
