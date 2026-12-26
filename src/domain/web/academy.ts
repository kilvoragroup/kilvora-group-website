/**
 * WEB-PREMIUM-04.R1 — Composição da biblioteca da Academia (sem I/O).
 *
 * Cada cartão de apresentação tem um identificador estável (a chave da capa). Um vídeo com a
 * mesma capa (`thumbnailKey`) e o mesmo produto ocupa o lugar do cartão; os restantes conteúdos
 * publicados aparecem a seguir, sem duplicar cartões.
 */

type SlotLike = { readonly id: string; readonly product: string };
type ItemLike = {
  readonly kind: string;
  readonly thumbnailKey: string | null;
  readonly product: string | null;
};

export type AcademyCard<S, M> = { readonly slot: S; readonly item: M | null };

export function linkAcademy<S extends SlotLike, M extends ItemLike>(
  slots: readonly S[],
  items: readonly M[],
): { cards: AcademyCard<S, M>[]; extras: M[] } {
  const used = new Set<M>();
  const cards = slots.map((slot) => {
    const item =
      items.find(
        (m) =>
          !used.has(m) &&
          m.kind === "video" &&
          m.thumbnailKey === slot.id &&
          m.product === slot.product,
      ) ?? null;
    if (item) used.add(item);
    return { slot, item };
  });
  return { cards, extras: items.filter((m) => !used.has(m)) };
}

type Candidate = {
  readonly id: string | null;
  readonly kind: string;
  readonly thumbnailKey: string | null;
  readonly product: string | null;
  readonly status: string;
};

/**
 * Capa de cartão já ocupada por OUTRO vídeo activo (rascunho ou publicado) do mesmo produto.
 * Impede a substituição silenciosa de um cartão e a duplicação do vínculo; vídeos retirados
 * (`arquivado`) não ocupam a capa.
 */
export function academyCoverConflict(
  candidate: Candidate,
  records: readonly (Candidate & { readonly id: string })[],
  slotIds: readonly string[],
): boolean {
  if (candidate.kind !== "video" || candidate.status === "arquivado") return false;
  if (!candidate.thumbnailKey || !slotIds.includes(candidate.thumbnailKey)) return false;
  return records.some(
    (r) =>
      r.id !== candidate.id &&
      r.kind === "video" &&
      r.status !== "arquivado" &&
      r.thumbnailKey === candidate.thumbnailKey &&
      r.product === candidate.product,
  );
}

/** Separador «Formação»: formação, tutoriais e webinars; «Comercial»: todo o resto. */
export function isTrainingCategory(category: string): boolean {
  return category === "formacao" || category === "tutorial" || category === "webinar";
}

export type AcademyTab = "todos" | "comercial" | "formacao";

export function inTab(tab: AcademyTab, category: string): boolean {
  return tab === "todos" || (tab === "formacao") === isTrainingCategory(category);
}

/** Pesquisa sem acentos nem maiúsculas. */
export function normaliseSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}
