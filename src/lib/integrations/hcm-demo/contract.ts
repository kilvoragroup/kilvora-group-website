import { z } from "@/lib/zod";

/**
 * Contrato `integracao-demo-1` — Website KILVORA GROUP → ambiente DEMO do Kilvora HCM.
 *
 * Servidor-a-servidor (nunca no navegador). Cada pedido é assinado com HMAC-SHA256 sobre uma
 * forma canónica que inclui versão, instante, nonce, chave de idempotência, método, caminho e o
 * resumo SHA-256 do corpo. O receptor recusa assinaturas inválidas, instantes fora da janela,
 * nonces repetidos e reutilização da chave de idempotência com outro corpo.
 *
 * O contrato só transporta dados SINTÉTICOS/operacionais da demonstração: referência do pedido
 * comercial, país, número de colaboradores e data agendada. Nunca nome, e-mail, telefone,
 * organização nem credenciais; nunca cria acessos autónomos no HCM (o ambiente devolve apenas
 * um identificador opaco do pedido de ambiente).
 */

export const CONTRACT_VERSION = "integracao-demo-1";

/** Caminho relativo à base configurada (p. ex. `…/app`). */
export const DEMO_REQUESTS_PATH = "/integracao-demo-1/pedidos";

export const HEADERS = {
  version: "x-kilvora-contract",
  timestamp: "x-kilvora-timestamp",
  nonce: "x-kilvora-nonce",
  idempotency: "idempotency-key",
  signature: "x-kilvora-signature",
} as const;

/** Janela de validade do instante assinado (segundos, para os dois lados). */
export const MAX_CLOCK_SKEW_SECONDS = 300;

const reference = z.string().regex(/^KG-\d{4}-\d{6}$/u);

export const demoEnvironmentRequestSchema = z
  .object({
    contract: z.literal(CONTRACT_VERSION),
    reference,
    product: z.literal("hcm"),
    country: z.enum(["AO", "BR"]),
    employees: z.number().int().min(1).max(100_000),
    scheduledAt: z.iso.datetime({ offset: true }),
    environment: z.literal("sintetico"),
  })
  .strict();
export type DemoEnvironmentRequest = z.infer<typeof demoEnvironmentRequestSchema>;

export const demoEnvironmentResponseSchema = z
  .object({
    contract: z.literal(CONTRACT_VERSION),
    reference,
    status: z.enum(["aceite", "recusado"]),
    /** Identificador opaco do pedido de ambiente no HCM (nunca uma credencial ou URL de acesso). */
    externalId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{8,64}$/u)
      .nullable(),
    reason: z.enum(["capacidade", "dados_invalidos", "fora_de_horario", "outro"]).nullable(),
  })
  .strict();
export type DemoEnvironmentResponse = z.infer<typeof demoEnvironmentResponseSchema>;

/** Idempotência: uma chave por pedido comercial e versão da DEMO (reenvios devolvem o mesmo). */
export function idempotencyKeyFor(reference: string, demoVersion: number): string {
  return `${reference}:v${demoVersion}`;
}

export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9:_-]{8,80}$/u);
export const nonceSchema = z.string().regex(/^[A-Za-z0-9_-]{22,64}$/u);
