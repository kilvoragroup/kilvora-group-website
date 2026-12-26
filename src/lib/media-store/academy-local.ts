import "server-only";

import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";

import {
  ACADEMY_VIDEO_FILE,
  ACADEMY_VIDEO_URL,
  academyVideoUrl,
  isValidMp4,
  isValidWebm,
  MAX_ACADEMY_VIDEO_BYTES,
  sniffVideo,
  type ByteRange,
  type VideoContainer,
} from "@/domain/web/media-upload";

/**
 * WEB-PREMIUM-04.R1 — Adaptador LOCAL de vídeos próprios da Academia (opt-in, só desenvolvimento).
 *
 * O projecto não tem armazenamento de ficheiros aprovado (sem Storage, sem antimalware; anexos
 * bloqueados). Este adaptador conclui o fluxo em ambiente sintético local e fica DESACTIVADO por
 * omissão e em qualquer outro ambiente:
 * - exige `NODE_ENV=development`, ausência de `VERCEL`, `KILVORA_LOCAL_MEDIA_UPLOAD=true` e
 *   `KILVORA_LOCAL_MEDIA_DIR` absoluto, FORA do repositório (logo fora de `public/`);
 * - o servidor atribui identificador e caminho (`/media/academia/<32 hex>.<mp4|webm>`), valida o
 *   recipiente real e o tamanho, e grava de forma atómica (temporário → nome final);
 * - a leitura passa por `/media/academia/[file]`, que autoriza pelo estado do registo.
 * Nenhum binário vai para a base. Na versão alojada a importação fica bloqueada (503) até existir
 * armazenamento seguro aprovado.
 */

export type LocalAcademyStore = { readonly dir: string };

export function localAcademyStore(env: NodeJS.ProcessEnv = process.env): LocalAcademyStore | null {
  if (env.NODE_ENV !== "development" || env.VERCEL) return null;
  if (env.KILVORA_LOCAL_MEDIA_UPLOAD !== "true") return null;
  const configured = env.KILVORA_LOCAL_MEDIA_DIR;
  if (!configured || !isAbsolute(configured)) return null;
  const dir = resolve(configured);
  const fromRepo = relative(process.cwd(), dir);
  // Recusa a própria pasta do projecto e qualquer subpasta (incluindo public/).
  if (fromRepo === "" || (!fromRepo.startsWith("..") && !isAbsolute(fromRepo))) return null;
  return { dir };
}

export type ImportFailure = "too_large" | "invalid_container" | "type_mismatch" | "empty";

export class ImportError extends Error {
  constructor(readonly reason: ImportFailure) {
    super(reason);
  }
}

function pathFor(store: LocalAcademyStore, file: string): string {
  if (!ACADEMY_VIDEO_FILE.test(file)) throw new TypeError("invalid_file");
  const full = join(store.dir, file);
  if (!full.startsWith(store.dir + sep)) throw new TypeError("invalid_file");
  return full;
}

async function validate(path: string, size: number, expected: VideoContainer): Promise<boolean> {
  const handle = await open(path, "r");
  try {
    const head = Buffer.alloc(Math.min(size, 4096));
    await handle.read(head, 0, head.length, 0);
    if (sniffVideo(head) !== expected) return false;
    if (expected === "webm") return isValidWebm(head);
    // Leitura síncrona das caixas de topo (cabeçalhos de 16 bytes; o conteúdo não é lido).
    const headers = new Map<number, Uint8Array>();
    const positions: number[] = [];
    let position = 0;
    while (position < size && positions.length < 10_000) {
      const chunk = Buffer.alloc(16);
      const { bytesRead } = await handle.read(chunk, 0, 16, position);
      headers.set(position, chunk.subarray(0, bytesRead));
      positions.push(position);
      const view = new DataView(chunk.buffer, chunk.byteOffset, bytesRead);
      if (bytesRead < 8) break;
      let length = view.getUint32(0);
      if (length === 1 && bytesRead >= 16) length = Number(view.getBigUint64(8));
      else if (length === 0) length = size - position;
      if (length < 8) break;
      position += length;
    }
    return isValidMp4((at) => headers.get(at) ?? new Uint8Array(), size);
  } finally {
    await handle.close();
  }
}

/** Importa o corpo do pedido; devolve o caminho lógico atribuído pelo servidor. */
export async function importAcademyVideo(
  store: LocalAcademyStore,
  body: ReadableStream<Uint8Array>,
  declared: VideoContainer,
): Promise<string> {
  await mkdir(store.dir, { recursive: true });
  const id = randomBytes(16).toString("hex");
  const final = pathFor(store, `${id}.${declared}`);
  const temp = join(store.dir, `.${id}.part`);
  const handle = await open(temp, "wx");
  let size = 0;
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ACADEMY_VIDEO_BYTES) {
        await reader.cancel();
        throw new ImportError("too_large");
      }
      await handle.write(value);
    }
    await handle.close();
    if (size === 0) throw new ImportError("empty");
    if (!(await validate(temp, size, declared))) throw new ImportError("invalid_container");
    await rename(temp, final);
    return academyVideoUrl(id, declared);
  } catch (error) {
    await handle.close().catch(() => undefined);
    await rm(temp, { force: true });
    throw error;
  }
}

export async function academyVideoExists(store: LocalAcademyStore, url: string): Promise<boolean> {
  const match = ACADEMY_VIDEO_URL.exec(url);
  if (!match) return false;
  try {
    return (await stat(pathFor(store, `${match[1]}.${match[2]}`))).isFile();
  } catch {
    return false;
  }
}

export async function academyVideoSize(
  store: LocalAcademyStore,
  file: string,
): Promise<number | null> {
  try {
    const info = await stat(pathFor(store, file));
    return info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}

export function readAcademyVideo(
  store: LocalAcademyStore,
  file: string,
  range: ByteRange,
): ReadableStream<Uint8Array> {
  const stream = createReadStream(pathFor(store, file), { start: range.start, end: range.end });
  return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
}
