"use client";

import Link from "next/link";
import { Suspense, use } from "react";

export type AccountTarget = { readonly href: string; readonly label: string };

type Props = {
  account: Promise<AccountTarget>;
  className: string;
  onNavigateAction?: () => void;
};

/** Espera neutra: não anunciar «Entrar» enquanto a sessão está a ser verificada. */
export function AccountLink(props: Props) {
  return (
    <Suspense fallback={<span aria-hidden="true" className={props.className} />}>
      <ResolvedAccountLink {...props} />
    </Suspense>
  );
}

function ResolvedAccountLink({ account, className, onNavigateAction }: Props) {
  const { href, label } = use(account);
  return (
    <Link href={href} prefetch={false} onNavigate={onNavigateAction} className={className}>
      {label}
    </Link>
  );
}
