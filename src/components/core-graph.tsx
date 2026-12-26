import { cx } from "@/lib/cx";

import { ArtIcon, type ArtIconName } from "./premium-icons";

const satellites: readonly [number, number, ArtIconName][] = [
  [-178, -73, "store"],
  [178, -73, "chart"],
  [-178, 73, "layers"],
  [178, 73, "people"],
];

/**
 * Representação CONCEPTUAL do Kilvora Core (referência Premium Transversal). Não é uma captura
 * do produto; o texto alternativo e a legenda identificam-na como conceptual.
 */
export function CoreGraph({ className, label }: { className?: string; label: string }) {
  return (
    <div role="img" aria-label={label} className={cx("kg-coregraph", className)}>
      <svg
        viewBox="0 0 580 330"
        aria-hidden="true"
        focusable="false"
        className="block h-auto w-full"
      >
        <defs>
          <pattern id="kg-matrix" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r=".8" fill="#b7cae0" opacity=".42" />
          </pattern>
          <linearGradient id="kg-core-lig" x1="0" y1="0" x2=".7" y2="1">
            <stop stopColor="#ffe6a2" />
            <stop offset=".95" stopColor="#b8822a" />
          </linearGradient>
        </defs>
        <rect width="580" height="330" fill="url(#kg-matrix)" />
        <g transform="translate(290 162)" fill="none">
          <g stroke="#a7bbda" opacity=".5" strokeWidth=".8">
            <ellipse rx="243" ry="102" transform="rotate(18)" />
            <ellipse rx="243" ry="102" transform="rotate(-18)" />
            <ellipse rx="220" ry="112" strokeDasharray="2 7" />
            <path d="M-175-80 175 80M175-80-175 80" />
          </g>
          <g stroke="#ecc677" fill="#0b233f" strokeWidth="1.4">
            <circle r="90" />
            <circle r="95" strokeOpacity=".4" />
            <path d="M-56-22 0-50 56-22 0 6Z" fill="url(#kg-core-lig)" stroke="none" />
            <path d="M-56-7 0 21 56-7M-56 9 0 37 56 9" strokeWidth="5" fill="none" />
            <path d="M-56 25 0 53 56 25" strokeWidth="3" fill="none" />
          </g>
          {satellites.map(([x, y, icon]) => (
            <g key={icon} transform={`translate(${x} ${y})`}>
              <circle r="33" stroke="#e4b961" strokeWidth="1" fill="#0b2542" />
              <ArtIcon
                name={icon}
                x={-19}
                y={-19}
                width={38}
                height={38}
                className="kg-core-icon"
              />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
