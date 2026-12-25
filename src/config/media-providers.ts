/**
 * Fornecedores de vídeo/documentos admitidos em ligações externas da KILVORA Media & Academy
 * (DP-WEB-22). Só HTTPS, abertas em novo separador (sem incorporação nem scripts de terceiros no
 * website). Sem contratação nem custos: plataformas de publicação gratuita.
 *
 * Estado: lista inicial técnica — a confirmação editorial dos canais oficiais KILVORA em cada
 * plataforma é do proprietário (ver documentacao/engenharia/web-premium-02.md). Ficheiros
 * próprios continuam em `/media/` (sem fornecedor).
 */
export const authorisedMediaHosts = ["youtube.com", "youtu.be", "vimeo.com"] as const;

/** Domínio exacto ou subdomínio de um fornecedor admitido (ex.: www.youtube.com). */
export function isAuthorisedMediaHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return authorisedMediaHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}
