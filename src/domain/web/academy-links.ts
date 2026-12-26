/**
 * WEB-PREMIUM-04.R1 — Ligações de vídeo do YouTube para a KILVORA Media & Academy.
 *
 * Aceita só um vídeo concreto (watch, youtu.be, shorts, embed, live) por HTTPS e devolve a forma
 * canónica `https://www.youtube.com/watch?v=<id>`; recusa canais, listas, credenciais, portas,
 * anfitriões enganadores e identificadores ambíguos. A mesma função valida no navegador e no
 * servidor (`parseMedia`). O vídeo abre sempre no YouTube, por clique, num novo separador isolado.
 */

const YOUTUBE_HOSTS = ["www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com"];

export function youtubeLink(input: string): string | null {
  const raw = input.trim();
  if (!/^https:\/\//i.test(raw) || /[\s\\<>"]/.test(raw) || raw.length > 500) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port || raw.slice(8).split("/")[0]!.includes("@"))
    return null;
  let id = "";
  if (url.hostname === "youtu.be") id = /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] ?? "";
  else if (YOUTUBE_HOSTS.includes(url.hostname)) {
    if (url.pathname === "/watch") {
      const values = url.searchParams.getAll("v");
      if (values.length !== 1) return null;
      id = values[0]!;
    } else id = /^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] ?? "";
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** O anfitrião pertence ao YouTube (incluindo subdomínios), mesmo que a ligação seja inválida. */
export function isYoutubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host.endsWith(".youtu.be") ||
    host.endsWith(".youtube.com")
  );
}
