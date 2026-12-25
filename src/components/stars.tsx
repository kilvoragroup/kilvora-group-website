import { cx } from "@/lib/cx";

import { StarIcon } from "./icons";

/** Classificação 1–5 (só leitura), com texto acessível equivalente. */
export function Stars({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const rounded = Math.round(value);
  return (
    <span role="img" aria-label={label} className={cx("text-gold inline-flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} className={n <= rounded ? "fill-current" : "opacity-35"} />
      ))}
    </span>
  );
}
