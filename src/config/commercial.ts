/**
 * Publicação comercial (WC-HCM).
 *
 * O preçário e o simulador do Kilvora HCM ficam OCULTOS em Production até à autorização
 * comercial expressa (`KILVORA_HCM_PRICING_PUBLIC=true`, variável só de servidor). Fora de
 * Production (local, Preview de homologação) são apresentados com o aviso de oferta indicativa.
 *
 * Quando oculto, os valores não chegam ao HTML nem ao bundle do navegador: a página não passa o
 * catálogo ao simulador (componente de cliente).
 */
export function isHcmPricingPublic(env: Record<string, string | undefined> = process.env): boolean {
  if (env.KILVORA_HCM_PRICING_PUBLIC === "true") return true;
  return env.VERCEL_ENV !== "production";
}
