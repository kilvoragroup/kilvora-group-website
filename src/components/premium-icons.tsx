/**
 * Iconografia dourada da identidade Premium Transversal (WEB-PREMIUM-04), extraída da
 * referência visual aprovada. Desenhos de linha (stroke = currentColor) com um preenchimento
 * subtil (`.kg-lit`, globals.css). Marcação estática e confiável (constantes deste ficheiro).
 * Decorativos: aria-hidden.
 */
import type { SVGProps } from "react";

import { cx } from "@/lib/cx";

/** Ícones de ilustração (grelha 64×64). */
const ART = {
  chip: '<rect x="13" y="13" width="38" height="38" rx="8"/><rect class="kg-lit" x="22" y="22" width="20" height="20" rx="3"/><path d="M20 6v7m8-7v7m8-7v7m8-7v7M20 51v7m8-7v7m8-7v7m8-7v7M6 20h7m-7 8h7m-7 8h7m-7 8h7m38-24h7m-7 8h7m-7 8h7m-7 8h7M28 32h8m-4-4v8"/>',
  idea: '<path class="kg-lit" d="M25 44C25 36 15 35 15 23a17 17 0 0 1 34 0c0 12-10 13-10 21Z"/><path d="M25 49h14m-14 5h14m-11 5h8M32 43V32l-6-7m6 7 6-7M4 22h5m-2-13 5 4M7 36l5-4m43-10h5m-8-9 5-4m-5 23 5 4"/>',
  compass:
    '<circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="21" stroke-dasharray="1 4.5"/><path class="kg-lit" d="m46 18-8 20-20 8 8-20Z"/><path d="m26 26 12 12M32 6v7m0 38v7M6 32h7m38 0h7"/>',
  chart:
    '<path class="kg-lit" d="M9 51V38h9v13m7 0V29h9v22m7 0V20h9v31"/><path d="M5 55h54M7 29l15-14 11 4L52 5M40 5h12v11"/>',
  learn:
    '<path class="kg-lit" d="M3 22 32 8l29 14-29 14Z"/><path d="M14 28v15q18 14 36 0V28m-34 9q16 12 32 0M32 22l24 8v16m-3 8 3-9 3 9z"/>',
  store:
    '<path class="kg-lit" d="M5 25 12 9h40l7 16q0 12-13.5 6-7 5-13.5 0-7 5-13.5 0Q5 37 5 25Z"/><path d="m22 9-3.5 16m27 0L42 9M32 9v16M9 34v22h46V34M18 55V39h11v16m6-16h12v9H35Z"/>',
  web: '<rect x="5" y="9" width="54" height="44" rx="6"/><path d="M5 21h54M12 15h1m5 0h1m5 0h1"/><path class="kg-lit" d="M12 28h17v17H12z"/><path d="M36 30h15M36 37h15M36 44h8"/>',
  diamond:
    '<path class="kg-lit" d="m5 24 11-13h32l11 13-27 31Z"/><path d="M5 24h54M32 55 20 24l6-13m12 0 6 13-12 31"/>',
  people:
    '<circle cx="32" cy="19" r="10"/><path class="kg-lit" d="M15 55v-6a17 14 0 0 1 34 0v6z"/><path d="M45 13a8 8 0 1 1 1 13m-3 5q16 1 16 15v4h-6M19 13a8 8 0 1 0-1 13m3 5Q5 32 5 46v4h6"/>',
  layers:
    '<path class="kg-lit" d="M4 20 32 6l28 14-28 14z"/><path d="M5 31l27 14 27-14M5 42l27 14 27-14M32 12l13 7-13 7-13-7Z"/>',
  forum:
    '<path d="M9 8h34a5 5 0 0 1 5 5v21a5 5 0 0 1-5 5H23L12 49V39h-3a4 4 0 0 1-4-5V13a5 5 0 0 1 4-5Zm44 12q6 0 6 6v18q0 4-6 4h-2v10l-12-10H25q-4 0-4-4"/><path class="kg-lit" d="m27 13 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
  book: '<path d="M5 9q16-3 27 5 12-8 27-5v43q-15-4-27 4Q20 48 5 52ZM32 14v42M12 19l14 3M12 28l14 3M12 37l14 3M39 22l13-3m-13 12 13-3m-13 12 13-3"/>',
  play: '<rect x="4" y="9" width="56" height="40" rx="6"/><path d="M19 57h26m-19 0v-8m12 8v-8"/><path class="kg-lit" d="m26 18 17 11-17 11Z"/>',
  sales:
    '<path d="M16 7h32v23H16zM9 36h46l4 18H5ZM27 30v6m10 0v-6M13 43h16m-17 5h8m17-4h13m-13 4h13M23 21l7-6 6 5 6-7"/>',
  heart:
    '<path d="M32 55 9 32C-6 15 16-3 32 15 47-3 70 15 55 32Z"/><path d="m16 30 9 0 5-9 6 16 4-7h7"/>',
  ticket:
    '<rect x="11" y="10" width="42" height="48" rx="5"/><rect class="kg-lit" x="22" y="5" width="20" height="11" rx="3"/><path d="m18 29 3 3 6-7m-9 17 3 3 6-7m5-10h14m-14 13h14"/>',
  partner:
    '<circle cx="21" cy="24" r="15"/><circle cx="43" cy="24" r="15"/><path d="M21 45v11l11-6 11 6V45M32 14v20"/>',
  message:
    '<path class="kg-lit" d="M7 8h50v36H27L15 56V44H7Z"/><path d="M16 19h32M16 27h28M16 35h16"/>',
  invoice: '<path d="M12 5h28l13 13v40H12ZM40 5v14h13M20 28h24m-24 9h24m-24 9h14"/>',
  lock: '<rect class="kg-lit" x="10" y="24" width="44" height="32" rx="7"/><path d="M19 24v-8a13 13 0 0 1 26 0v8"/><circle cx="32" cy="37" r="4"/><path d="M32 41v7"/>',
} as const;

/** Ícones de interface (grelha 24×24). */
const UI = {
  ne: '<path d="M6 18 18 6M6 6h12v12"/>',
  next: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0Z"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  loupe: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  star: '<path d="m12 2 3 6.2 7 1-5 4.8 1.2 7-6.2-3.3L5.8 21 7 14 2 9.2l7-1z"/>',
  watch: '<path d="M8 5l11 7-11 7Z" fill="currentColor"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
} as const;

export type ArtIconName = keyof typeof ART;
export type UiIconName = keyof typeof UI;

type Props = Omit<SVGProps<SVGSVGElement>, "children" | "dangerouslySetInnerHTML">;

export function ArtIcon({ name, className, ...props }: Props & { name: ArtIconName }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cx("kg-art", className)}
      dangerouslySetInnerHTML={{ __html: ART[name] }}
      {...props}
    />
  );
}

export function UiIcon({ name, className, ...props }: Props & { name: UiIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cx("kg-ui", className)}
      dangerouslySetInnerHTML={{ __html: UI[name] }}
      {...props}
    />
  );
}

/** Linhas ornamentais douradas dos cartões. */
export function Ornament({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 190 140"
      aria-hidden="true"
      focusable="false"
      className={cx("kg-orn", className)}
      dangerouslySetInnerHTML={{ __html: ORN }}
    />
  );
}

const ORN =
  '<path d="M 2 -10 Q 105 26 190 34"/><path d="M 11 -10 Q 108 32 190 43"/><path d="M 20 -10 Q 111 38 190 52"/><path d="M 29 -10 Q 114 44 190 61"/><path d="M 38 -10 Q 117 50 190 70"/><path d="M 47 -10 Q 120 56 190 79"/><path d="M 56 -10 Q 123 62 190 88"/><path d="M 65 -10 Q 126 68 190 97"/><path d="M 74 -10 Q 129 74 190 106"/><path d="M 83 -10 Q 132 80 190 115"/><path d="M 92 -10 Q 135 86 190 124"/><path d="M 101 -10 Q 138 92 190 133"/><path d="M 110 -10 Q 141 98 190 142"/><path d="M 119 -10 Q 144 104 190 151"/>';

/** Monograma «K» da KILVORA GROUP. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
      <path
        fill="currentColor"
        d="M3 3h6v42H3zm10 0h4v17L37 3h8L23 23l22 22h-8L13 22zm0 26 4 4v12h-4z"
      />
    </svg>
  );
}
