import { isPortalEnabled } from "./portal";

/**
 * Conteúdo dinâmico do website público (WEB-PREMIUM-02 / R1).
 *
 * Avaliações publicadas, campanhas activas, biblioteca pública e camada administrável da FAQ
 * vivem na base (M10). A leitura anónima foi aprovada (C9-R, DP-WEB-17) e concedida na M11 só às
 * 4 leituras `web_public_*`; a contagem de campanhas (C9-W, DP-WEB-18) usa `web_track_campaign`.
 *
 * - Ligado por omissão com o portal activo; `KILVORA_WEB_DYNAMIC_CONTENT=false` (só servidor)
 *   desliga-o (ex.: ambiente alojado ainda sem a M11).
 * - Qualquer recusa ou erro da base resulta em conteúdo vazio, nunca em erro visível: as secções
 *   sem conteúdo publicado ficam ocultas.
 */
export function isWebDynamicContentEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.KILVORA_WEB_DYNAMIC_CONTENT !== "false" && isPortalEnabled();
}
