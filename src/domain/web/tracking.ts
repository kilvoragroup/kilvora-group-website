/**
 * Contagem anónima de campanhas (C9-W, DP-WEB-18) — regras puras, testáveis.
 * Sem cookies, IP guardado ou identificadores: o limitador usa uma chave derivada (hash) só em
 * memória do processo e a base aplica limites próprios por minuto e por dia.
 */

export const TRACK_KINDS = ["impressao", "clique"] as const;
export type TrackKind = (typeof TRACK_KINDS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Corpo do registo: JSON `{ id, kind }` com no máximo 200 caracteres. */
export function parseTracking(body: string): { id: string; kind: TrackKind } | null {
  if (!body || body.length > 200) return null;
  try {
    const value = JSON.parse(body) as unknown;
    if (!value || typeof value !== "object") return null;
    const { id, kind } = value as Record<string, unknown>;
    if (typeof id !== "string" || !UUID.test(id)) return null;
    if (typeof kind !== "string" || !(TRACK_KINDS as readonly string[]).includes(kind)) return null;
    return { id: id.toLowerCase(), kind: kind as TrackKind };
  } catch {
    return null;
  }
}

/** Só pedidos do próprio site (o navegador envia `Origin` nos `sendBeacon`/`fetch`). */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Limitador de janela fixa por chave, com memória limitada (sem persistência). */
export class WindowLimiter {
  private readonly hits = new Map<string, { window: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const window = Math.floor(now / this.windowMs);
    const entry = this.hits.get(key);
    if (!entry || entry.window !== window) {
      if (this.hits.size >= this.maxKeys) this.hits.clear();
      this.hits.set(key, { window, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }
}
