import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/**
 * WEB-PREMIUM-04.R1 — Rotas de importação e entrega de vídeos da Academia, com ficheiros reais
 * numa pasta temporária e a autorização (sessão/papel) simulada nos limites do módulo de acesso.
 */
const state = vi.hoisted(() => ({
  dir: null as string | null,
  manage: "allowed" as "allowed" | "unauthenticated" | "forbidden",
  read: "private" as "public" | "private" | false,
}));

vi.mock("@/lib/media-store/academy-access", () => ({
  academyManageDecision: async () => state.manage,
  canReadAcademyVideo: async () => state.read,
}));

vi.mock("@/lib/media-store/academy-local", async (original) => {
  const actual = await original<typeof import("@/lib/media-store/academy-local")>();
  return { ...actual, localAcademyStore: () => (state.dir ? { dir: state.dir } : null) };
});

function box(type: string, payload = 0): Uint8Array {
  const out = new Uint8Array(8 + payload);
  new DataView(out.buffer).setUint32(0, 8 + payload);
  out.set(
    [...type].map((c) => c.charCodeAt(0)),
    4,
  );
  return out;
}
const mp4 = Uint8Array.from([...box("ftyp", 16), ...box("moov", 8), ...box("mdat", 40)]);
const ORIGIN = "http://localhost:3300";

const upload = (body: Uint8Array, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/media/academia/importar`, {
    method: "POST",
    body: new Blob([new Uint8Array(body)]),
    headers: { origin: ORIGIN, "content-type": "video/mp4", ...headers },
  });

const get = async (file: string, range?: string) => {
  const { GET } = await import("./[file]/route");
  return GET(new Request(`${ORIGIN}/media/academia/${file}`, range ? { headers: { range } } : {}), {
    params: Promise.resolve({ file }),
  });
};

describe("rotas de vídeos da Academia", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "kg-academia-rotas-"));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  beforeEach(() => {
    state.dir = dir;
    state.manage = "allowed";
    state.read = "private";
  });

  it("sem armazenamento aprovado (alojado): 503 na importação e 404 na leitura, sem simular sucesso", async () => {
    state.dir = null;
    const { POST } = await import("./importar/route");
    expect((await POST(upload(mp4))).status).toBe(503);
    expect((await get("0123456789abcdef0123456789abcdef.mp4")).status).toBe(404);
  });

  it("recusa outra origem, visitante, cliente ou perfil sem papel comercial, e tipo não admitido", async () => {
    const { POST } = await import("./importar/route");
    expect((await POST(upload(mp4, { origin: "https://evil.test" }))).status).toBe(403);
    expect((await POST(upload(mp4, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    state.manage = "unauthenticated";
    expect((await POST(upload(mp4))).status).toBe(401);
    state.manage = "forbidden";
    expect((await POST(upload(mp4))).status).toBe(403);
    state.manage = "allowed";
    expect((await POST(upload(mp4, { "content-type": "text/html" }))).status).toBe(415);
    expect(await readdir(dir)).toEqual([]);
  });

  it("recusa conteúdo que não é vídeo, mesmo com tipo e nome de MP4", async () => {
    const { POST } = await import("./importar/route");
    const response = await POST(upload(new TextEncoder().encode("<script>x</script>")));
    expect(response.status).toBe(422);
    expect(await readdir(dir)).toEqual([]);
  });

  it("importa, persiste no disco e entrega com Range; após reiniciar continua disponível; sem autorização → 404", async () => {
    const { POST } = await import("./importar/route");
    const response = await POST(upload(mp4));
    expect(response.status).toBe(201);
    const { url } = (await response.json()) as { url: string };
    expect(url).toMatch(/^\/media\/academia\/[a-f0-9]{32}\.mp4$/);
    const file = url.split("/").pop()!;

    const full = await get(file);
    expect(full.status).toBe(200);
    expect(full.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(mp4);

    const part = await get(file, "bytes=4-11");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 4-11/${mp4.length}`);
    expect(new TextDecoder().decode(await part.arrayBuffer())).toContain("ftyp");
    expect((await get(file, "bytes=999-")).status).toBe(416);

    // «Reinício»: módulos recarregados, mesmo ficheiro servido a partir do disco.
    vi.resetModules();
    expect((await get(file)).status).toBe(200);

    // Rascunho/privado pedido por visitante ou por cliente sem acesso: 404 neutro.
    state.read = false;
    expect((await get(file)).status).toBe(404);
    state.read = "public";
    expect((await get(file)).headers.get("cache-control")).toContain("public");
  });
});
