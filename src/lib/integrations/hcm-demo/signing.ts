import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import {
  CONTRACT_VERSION,
  HEADERS,
  MAX_CLOCK_SKEW_SECONDS,
  idempotencyKeySchema,
  nonceSchema,
} from "./contract";

/**
 * Assinatura HMAC-SHA256 do contrato `integracao-demo-1` (lado emissor e lado receptor).
 * Só servidor: o segredo partilhado nunca chega ao navegador nem a variáveis `NEXT_PUBLIC_*`.
 */

export type SignedParts = {
  readonly method: string;
  readonly path: string;
  readonly timestamp: number;
  readonly nonce: string;
  readonly idempotencyKey: string;
  readonly body: string;
};

export const sha256Hex = (value: string) =>
  createHash("sha256").update(value, "utf8").digest("hex");

/** Forma canónica: uma linha por elemento, sem ambiguidade de separadores. */
export function canonicalString(parts: SignedParts): string {
  return [
    CONTRACT_VERSION,
    parts.method.toUpperCase(),
    parts.path,
    String(parts.timestamp),
    parts.nonce,
    parts.idempotencyKey,
    sha256Hex(parts.body),
  ].join("\n");
}

export function sign(secret: string, parts: SignedParts): string {
  return createHmac("sha256", secret).update(canonicalString(parts), "utf8").digest("hex");
}

export function newNonce(): string {
  return randomBytes(24).toString("base64url");
}

/** Comparação em tempo constante (assinaturas hexadecimais de 64 caracteres). */
export function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function signedHeaders(secret: string, parts: SignedParts): Record<string, string> {
  return {
    "content-type": "application/json",
    [HEADERS.version]: CONTRACT_VERSION,
    [HEADERS.timestamp]: String(parts.timestamp),
    [HEADERS.nonce]: parts.nonce,
    [HEADERS.idempotency]: parts.idempotencyKey,
    [HEADERS.signature]: sign(secret, parts),
  };
}

export type VerifyFailure =
  "contract" | "headers" | "expired" | "signature" | "replay" | "idempotency_conflict";

export type VerifyResult =
  | { readonly ok: true; readonly idempotencyKey: string; readonly bodyHash: string }
  | { readonly ok: false; readonly failure: VerifyFailure };

/** Registo de nonces já vistos (com expiração); a implementação real seria partilhada. */
export interface NonceStore {
  /** Devolve `false` se o nonce já tiver sido usado dentro da janela. */
  claim(nonce: string, nowSeconds: number): boolean;
}

export function memoryNonceStore(windowSeconds = MAX_CLOCK_SKEW_SECONDS * 2): NonceStore {
  const seen = new Map<string, number>();
  return {
    claim(nonce, nowSeconds) {
      for (const [key, at] of seen) if (nowSeconds - at > windowSeconds) seen.delete(key);
      if (seen.has(nonce)) return false;
      seen.set(nonce, nowSeconds);
      return true;
    },
  };
}

/**
 * Verificação do lado receptor (usada pelo servidor simulado e pelos testes). Ordem: versão →
 * cabeçalhos → janela temporal → assinatura (tempo constante) → nonce (só depois da assinatura,
 * para um terceiro não esgotar nonces legítimos).
 */
export function verifyRequest(input: {
  secret: string;
  method: string;
  path: string;
  headers: Headers;
  body: string;
  nowSeconds: number;
  nonces: NonceStore;
}): VerifyResult {
  const h = input.headers;
  if (h.get(HEADERS.version) !== CONTRACT_VERSION) return { ok: false, failure: "contract" };
  const timestampRaw = h.get(HEADERS.timestamp) ?? "";
  const nonce = h.get(HEADERS.nonce) ?? "";
  const idempotencyKey = h.get(HEADERS.idempotency) ?? "";
  const signature = h.get(HEADERS.signature) ?? "";
  if (
    !/^\d{9,11}$/.test(timestampRaw) ||
    !nonceSchema.safeParse(nonce).success ||
    !idempotencyKeySchema.safeParse(idempotencyKey).success
  ) {
    return { ok: false, failure: "headers" };
  }
  const timestamp = Number(timestampRaw);
  if (Math.abs(input.nowSeconds - timestamp) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, failure: "expired" };
  }
  const expected = sign(input.secret, {
    method: input.method,
    path: input.path,
    timestamp,
    nonce,
    idempotencyKey,
    body: input.body,
  });
  if (!safeEqualHex(signature, expected)) return { ok: false, failure: "signature" };
  if (!input.nonces.claim(nonce, input.nowSeconds)) return { ok: false, failure: "replay" };
  return { ok: true, idempotencyKey, bodyHash: sha256Hex(input.body) };
}
