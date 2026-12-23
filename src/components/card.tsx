import Link from "next/link";
import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

import { ArrowRightIcon } from "./icons";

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
        "group border-border bg-elevated shadow-card relative flex flex-col rounded-xl border p-6",
        href &&
          "hover:border-primary/30 hover:shadow-raised has-[a:focus-visible]:outline-ring transition-[box-shadow,border-color,translate] hover:-translate-y-0.5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="bg-secondary text-primary mb-5 inline-flex size-11 items-center justify-center rounded-lg text-xl"
        >
          {icon}
        </span>
      ) : (
        <span aria-hidden="true" className="bg-highlight mb-5 block h-0.5 w-8" />
      )}
      {eyebrow && <p className="text-muted-foreground mb-2 text-sm font-medium">{eyebrow}</p>}
      <Heading className="text-title font-semibold">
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
      {description && <p className="text-muted-foreground mt-2 text-pretty">{description}</p>}
      {children && <div className="mt-4">{children}</div>}
      {href && (
        <ArrowRightIcon className="text-muted-foreground group-hover:text-foreground mt-auto size-5 self-end pt-4" />
      )}
    </article>
  );
}
