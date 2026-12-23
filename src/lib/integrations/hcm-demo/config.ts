import { CONTRACT_VERSION } from "./contract";

/**
 * Configuração da ligação ao ambiente DEMO do Kilvora HCM — PREPARADA, NÃO ACTIVADA.
 *
 * A integração remota e qualquer acesso autónomo ficam bloqueados enquanto constarem os
 * bloqueios O-6, RS-2 e RI-8 (textos das decisões por fornecer; não são inventados aqui).
 * Desbloquear exige alteração de código revista, decisão do proprietário e segredo partilhado
 * só no servidor — uma variável de ambiente, por si só, NUNCA activa a integração.
 */

/** Ambiente DEMO indicado pelo proprietário (só referência; nenhum pedido é feito). */
export const HCM_DEMO_BASE_URL = "https://kilvora-hcm-demo.onrender.com/app";

export const HCM_DEMO_BLOCKERS = ["O-6", "RS-2", "RI-8"] as const;

/** Nome da variável do segredo HMAC (só servidor; vazia até ao desbloqueio). */
export const HCM_DEMO_SECRET_ENV = "HCM_DEMO_HMAC_SECRET";

export type HcmDemoIntegrationStatus = {
  readonly contract: typeof CONTRACT_VERSION;
  readonly baseUrl: string;
  readonly enabled: false;
  readonly autonomousAccess: false;
  readonly blockers: readonly string[];
};

export function hcmDemoIntegrationStatus(): HcmDemoIntegrationStatus {
  return {
    contract: CONTRACT_VERSION,
    baseUrl: HCM_DEMO_BASE_URL,
    enabled: false,
    autonomousAccess: false,
    blockers: HCM_DEMO_BLOCKERS,
  };
}

/** Sempre `false` enquanto houver bloqueios (independentemente do ambiente). */
export function isHcmDemoIntegrationEnabled(): boolean {
  const blockers: readonly string[] = HCM_DEMO_BLOCKERS;
  return hcmDemoIntegrationStatus().enabled && blockers.length === 0;
}
