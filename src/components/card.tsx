import Link from "next/link";
import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

import { Ornament, UiIcon } from "./premium-icons";

type CardProps = {
  title: string;
  description?: string;
  /** Torna o cartão inteiro clicável (ligação no título). */
  href?: string;
  eyebrow?: string;
  headingLevel?: "h2" | "h3";
  children?: ReactNode;
  className?: string;
  /** Ícone decorativo (substitui o filete de marca). */
  icon?: ReactNode;
};

export function Card({
  title,
  description,
  href,
  eyebrow,
  headingLevel: Heading = "h3",
  children,
  className,
  icon,
}: CardProps) {
  return (
    <article
      className={cx(
        "group kg-card flex flex-col p-6 sm:p-8",
        href &&
          "kg-card-hover has-[a:focus-visible]:outline-ring has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2",
        className,
      )}
    >
      <Ornament />
      {icon ? (
        <span aria-hidden="true" className="text-gold mb-6 inline-flex text-5xl">
          {icon}
        </span>
      ) : (
        <span aria-hidden="true" className="bg-gold mb-6 block h-0.5 w-8" />
      )}
      {href && <UiIcon name="ne" className="kg-arrow absolute top-7 right-6" />}
      {eyebrow && <p className="kg-tag mb-3">{eyebrow}</p>}
      <Heading className="text-card font-bold">
        {href ? (
          <Link
            href={href}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>
      {description && (
        <p className="text-muted-foreground mt-3 text-sm text-pretty sm:text-base">{description}</p>
      )}
      {children && <div className="mt-4">{children}</div>}
    </article>
  );
}
