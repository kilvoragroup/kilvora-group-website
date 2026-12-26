/**
 * WEB-PREMIUM-04.R1 — Validação de vídeos próprios importados para a Academia (sem I/O).
 *
 * O servidor nunca confia no nome nem no tipo declarado: verifica o recipiente real (MP4 por
 * caixas ISO-BMFF encadeadas até ao fim do ficheiro com `ftyp`, `moov` e `mdat`; WebM por
 * cabeçalho EBML com `DocType` «webm» seguido do segmento) e o limite de tamanho. O identificador
 * e o caminho são sempre atribuídos pelo servidor.
 */

export const MAX_ACADEMY_VIDEO_BYTES = 200 * 1024 * 1024;

export type VideoContainer = "mp4" | "webm";

export const VIDEO_MIME: Readonly<Record<VideoContainer, string>> = {
  mp4: "video/mp4",
  webm: "video/webm",
};

/** Caminho público lógico atribuído pelo servidor (compatível com `web_media_url_format`). */
export const ACADEMY_VIDEO_URL = /^\/media\/academia\/([a-f0-9]{32})\.(mp4|webm)$/;
export const ACADEMY_VIDEO_FILE = /^[a-f0-9]{32}\.(mp4|webm)$/;

export function academyVideoUrl(id: string, container: VideoContainer): string {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new TypeError("invalid_id");
  return `/media/academia/${id}.${container}`;
}

export function containerFromMime(mime: string | null): VideoContainer | null {
  const base = (mime ?? "").split(";")[0]!.trim().toLowerCase();
  if (base === VIDEO_MIME.mp4) return "mp4";
  if (base === VIDEO_MIME.webm) return "webm";
  return null;
}

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** Identificação rápida pelos primeiros bytes (navegador e servidor). */
export function sniffVideo(head: Uint8Array): VideoContainer | null {
  if (head.length >= 12 && ascii(head, 4, 4) === "ftyp") return "mp4";
  if (
    head.length >= 4 &&
    head[0] === 0x1a &&
    head[1] === 0x45 &&
    head[2] === 0xdf &&
    head[3] === 0xa3
  )
    return "webm";
  return null;
}

type Reader = (position: number, length: number) => Uint8Array;

/** Caixas de topo ISO-BMFF encadeadas exactamente até ao fim, com ftyp inicial, moov e mdat. */
export function isValidMp4(read: Reader, size: number): boolean {
  let position = 0;
  let boxes = 0;
  const seen = new Set<string>();
  while (position < size) {
    if (size - position < 8 || ++boxes > 10_000) return false;
    const header = read(position, 16);
    if (header.length < 8) return false;
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    let length = view.getUint32(0);
    const type = ascii(header, 4, 4);
    if (!/^[\x20-\x7e]{4}$/.test(type)) return false;
    if (boxes === 1 && type !== "ftyp") return false;
    if (length === 1) {
      if (header.length < 16) return false;
      const big = view.getBigUint64(8);
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) return false;
      length = Number(big);
      if (length < 16) return false;
    } else if (length === 0) length = size - position;
    else if (length < 8) return false;
    if (position + length > size) return false;
    seen.add(type);
    position += length;
  }
  return seen.has("ftyp") && seen.has("moov") && seen.has("mdat");
}

/** Inteiro de tamanho variável EBML; devolve o valor (sem marcador) e o comprimento. */
function vint(bytes: Uint8Array, at: number, keepMarker: boolean) {
  const first = bytes[at];
  if (first === undefined || first === 0) return null;
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++;
  if (length > 8 || at + length > bytes.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  for (let i = 1; i < length; i++) value = value * 256 + bytes[at + i]!;
  return { value, length };
}

/** Cabeçalho EBML com DocType «webm» seguido do elemento Segment. */
export function isValidWebm(head: Uint8Array): boolean {
  const id = vint(head, 0, true);
  if (!id || id.value !== 0x1a45dfa3) return false;
  const size = vint(head, id.length, false);
  if (!size) return false;
  const start = id.length + size.length;
  const end = start + size.value;
  if (end + 4 > head.length) return false;
  let at = start;
  let docType = "";
  while (at < end) {
    const elementId = vint(head, at, true);
    if (!elementId) return false;
    const elementSize = vint(head, at + elementId.length, false);
    if (!elementSize) return false;
    const dataStart = at + elementId.length + elementSize.length;
    if (dataStart + elementSize.value > end) return false;
    if (elementId.value === 0x4282) docType = ascii(head, dataStart, elementSize.value);
    at = dataStart + elementSize.value;
  }
  const segment = vint(head, end, true);
  return docType.replace(/\0+$/, "") === "webm" && segment?.value === 0x18538067;
}

export type ByteRange = { start: number; end: number };

/**
 * Cabeçalho `Range` (um único intervalo de bytes). `null` → ficheiro completo;
 * `"unsatisfiable"` → 416.
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | null | "unsatisfiable" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2]) || size === 0) return "unsatisfiable";
  let start: number;
  let end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (suffix === 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (!Number.isSafeInteger(start) || start >= size || end < start) return "unsatisfiable";
  return { start, end };
}
