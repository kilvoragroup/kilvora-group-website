import { cx } from "@/lib/cx";

import { LogoMark } from "./premium-icons";

/**
 * Logótipo KILVORA GROUP da identidade Premium Transversal (WEB-PREMIUM-04): monograma «K»
 * dourado, «KILVORA» espaçado e «GROUP» entre filetes dourados, conforme a referência visual
 * aprovada. Usa-se sobre superfícies azul-noite (cabeçalho e rodapé).
 */
export function BrandWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex w-max items-center gap-2 font-bold sm:gap-3" data-brand="premium">
      <LogoMark
        className={cx("text-gold shrink-0", compact ? "h-8 w-7" : "h-9 w-8 lg:h-11 lg:w-10")}
      />
      <span
        className={cx(
          "tracking-brand leading-tight whitespace-nowrap",
          compact ? "text-base" : "text-base lg:text-xl",
        )}
      >
        KILVORA
        <span
          aria-hidden="true"
          className="text-micro tracking-brand-wide mt-1 flex items-center justify-between gap-1 font-bold"
        >
          <span className="bg-gold h-px w-1/5" />
          GROUP
          <span className="bg-gold h-px w-1/5" />
        </span>
        <span className="sr-only"> GROUP</span>
      </span>
    </span>
  );
}
