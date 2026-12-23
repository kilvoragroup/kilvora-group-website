"use client";

import { useEffect } from "react";

import Link from "next/link";

import { Container } from "@/components/container";

// Textos fixos: um limite de erro de cliente não pode depender do conteúdo do servidor.
const TEXT = {
  title: "Não foi possível apresentar esta página",
  text: "Ocorreu um erro inesperado. Tente novamente; se o problema persistir, contacte a KILVORA GROUP.",
  retry: "Tentar novamente",
  home: "Voltar ao início",
};

/** Estado de erro global (UX-PREMIUM): mensagem clara, nova tentativa e regresso ao início. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Só o identificador opaco; nunca dados do utilizador.
    if (error.digest) console.error(`Erro de interface (${error.digest})`);
  }, [error]);

  return (
    <section className="py-section" role="alert">
      <Container className="max-w-prose">
        <h1 className="text-heading font-semibold text-balance">{TEXT.title}</h1>
        <p className="text-muted-foreground mt-4 text-pretty">{TEXT.text}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="bg-primary text-primary-foreground shadow-card hover:bg-primary/90 inline-flex h-11 items-center rounded-md px-5 text-sm font-semibold"
          >
            {TEXT.retry}
          </button>
          <Link
            href="/"
            className="border-input bg-elevated hover:bg-muted inline-flex h-11 items-center rounded-md border px-5 text-sm font-semibold"
          >
            {TEXT.home}
          </Link>
        </div>
      </Container>
    </section>
  );
}
