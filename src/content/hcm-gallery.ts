/**
 * Galeria de capturas reais do Kilvora HCM.
 *
 * Só capturas reais do ambiente homologado com dados fictícios, revistas manualmente:
 * nenhuma captura vazia, em carregamento ou com erro (`state` tem de ser `ok`). Os ficheiros
 * vivem em `public/produtos/kilvora-hcm/` (WebP optimizado, com dimensões declaradas).
 * Lista vazia enquanto não houver capturas aprovadas: a página mostra o aviso da galeria.
 */
import type { Text } from "./types";

export type CaptureState = "ok" | "empty" | "loading" | "error";

export type HcmCapture = {
  id: string;
  src: string;
  alt: Text;
  caption: Text;
  device: "desktop" | "mobile";
  width: number;
  height: number;
  state: CaptureState;
  /** Dados apresentados são fictícios (obrigatório). */
  syntheticData: true;
};

export const hcmCaptures: HcmCapture[] = [];

/** Só capturas válidas: estado `ok`, caminho em `public/produtos/kilvora-hcm/`, dimensões e texto alternativo. */
export function validCaptures(captures: HcmCapture[] = hcmCaptures): HcmCapture[] {
  return captures.filter(
    (capture) =>
      capture.state === "ok" &&
      capture.syntheticData === true &&
      /^\/produtos\/kilvora-hcm\/[a-z0-9-]+\.webp$/.test(capture.src) &&
      capture.width > 0 &&
      capture.height > 0 &&
      (typeof capture.alt === "string" ? capture.alt : capture.alt["pt-AO"]).trim().length > 0,
  );
}
