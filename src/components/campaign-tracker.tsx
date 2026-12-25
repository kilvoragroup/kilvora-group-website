"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * Contagem anónima de uma campanha (C9-W): uma impressão quando metade do cartão fica visível e
 * um clique na ligação, no máximo uma vez por sessão do separador (`sessionStorage`, sem
 * cookies). Envio por `sendBeacon` para a própria origem; falhas são ignoradas.
 */
const ENDPOINT = "/campanhas/registo";

function send(id: string, kind: "impressao" | "clique") {
  try {
    const key = `kg-campanha-${kind}-${id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    navigator.sendBeacon?.(ENDPOINT, JSON.stringify({ id, kind }));
  } catch {
    // Contagem é opcional: nunca interfere com a navegação.
  }
}

export function CampaignTracker({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          send(id, "impressao");
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [id]);
  return (
    <div
      ref={ref}
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("a")) send(id, "clique");
      }}
    >
      {children}
    </div>
  );
}
