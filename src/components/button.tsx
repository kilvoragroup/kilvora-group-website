import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "@/lib/cx";

type Variant = "primary" | "accent" | "secondary" | "outline" | "inverse" | "ghost" | "ink";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2.5 rounded-btn font-bold whitespace-nowrap transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground shadow-card hover:bg-primary/90 kg-lift",
  // Dourado da identidade Premium Transversal (gradiente em premium.css).
  accent: "bg-accent text-accent-foreground kg-gold kg-lift",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
  outline: "border border-input bg-elevated text-foreground hover:bg-muted",
  inverse:
    "border border-inverse-foreground/50 bg-inverse-foreground/5 text-inverse-foreground hover:bg-inverse-foreground/10 [&_svg]:text-gold",
  ghost: "text-foreground hover:bg-muted",
  // Azul-noite em ambos os temas (botões secundários dos cartões de planos).
  ink: "bg-inverse text-inverse-foreground border border-foreground/20 kg-lift [&_svg]:text-gold",
};

const sizes: Record<Size, string> = {
  sm: "min-h-10 px-4 text-sm",
  md: "min-h-12 px-5.5 text-sm",
  lg: "min-h-12 px-5.5 text-sm",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cx(base, variants[variant], sizes[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

type LinkButtonProps = {
  href: string;
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
};

/** Ligação com aspecto de botão. Rotas internas usam `next/link`; mailto e externas usam `<a>`. */
export function LinkButton({ href, children, variant, size, className }: LinkButtonProps) {
  const classes = buttonClasses(variant, size, className);
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      className={classes}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
