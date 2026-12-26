import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { academyVideoExists, ImportError, importAcademyVideo, localAcademyStore } =
  await import("./academy-local");

const env = (over: Record<string, string | undefined>) =>
  ({ NODE_ENV: "development", KILVORA_LOCAL_MEDIA_UPLOAD: "true", ...over }) as NodeJS.ProcessEnv;

function box(type: string, payload = 0): Uint8Array {
  const out = new Uint8Array(8 + payload);
  new DataView(out.buffer).setUint32(0, 8 + payload);
  out.set(
    [...type].map((c) => c.charCodeAt(0)),
    4,
  );
  return out;
}
const stream = (...parts: Uint8Array[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(p);
      controller.close();
    },
  });

describe("adaptador local da Academia", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "kg-academia-"));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("fica desactivado por omissão, fora de desenvolvimento, na Vercel e dentro do repositório", () => {
    expect(localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: dir }))).toEqual({ dir });
    expect(
      localAcademyStore(
        env({ KILVORA_LOCAL_MEDIA_DIR: dir, KILVORA_LOCAL_MEDIA_UPLOAD: undefined }),
      ),
    ).toBeNull();
    expect(
      localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: dir, NODE_ENV: "production" })),
    ).toBeNull();
    expect(localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: dir, VERCEL: "1" }))).toBeNull();
    expect(localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: "relativo/media" }))).toBeNull();
    expect(
      localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: join(process.cwd(), "public", "media") })),
    ).toBeNull();
    expect(localAcademyStore(env({ KILVORA_LOCAL_MEDIA_DIR: process.cwd() }))).toBeNull();
  });

  it("importa um MP4 válido com caminho atribuído pelo servidor e recusa conteúdo falso", async () => {
    const store = { dir };
    const url = await importAcademyVideo(
      store,
      stream(box("ftyp", 16), box("moov", 8), box("mdat", 64)),
      "mp4",
    );
    expect(url).toMatch(/^\/media\/academia\/[a-f0-9]{32}\.mp4$/);
    expect(await academyVideoExists(store, url)).toBe(true);
    await expect(
      importAcademyVideo(
        store,
        stream(new TextEncoder().encode("<html>não é vídeo</html>")),
        "mp4",
      ),
    ).rejects.toBeInstanceOf(ImportError);
    // MP4 declarado como WebM: recusado.
    await expect(
      importAcademyVideo(store, stream(box("ftyp", 16), box("moov", 8), box("mdat", 8)), "webm"),
    ).rejects.toMatchObject({ reason: "invalid_container" });
    // Sem temporários deixados para trás.
    expect((await readdir(dir)).filter((f) => f.startsWith("."))).toEqual([]);
    expect(await academyVideoExists(store, "/media/academia/../../segredo.mp4")).toBe(false);
  });
});
