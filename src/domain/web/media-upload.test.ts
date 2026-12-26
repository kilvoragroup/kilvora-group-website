import { describe, expect, it } from "vitest";

import {
  academyVideoUrl,
  ACADEMY_VIDEO_URL,
  containerFromMime,
  isValidMp4,
  isValidWebm,
  parseRange,
  sniffVideo,
} from "./media-upload";

function box(type: string, payload = 0): Uint8Array {
  const out = new Uint8Array(8 + payload);
  new DataView(out.buffer).setUint32(0, 8 + payload);
  out.set(
    [...type].map((c) => c.charCodeAt(0)),
    4,
  );
  return out;
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const reader = (bytes: Uint8Array) => (position: number, length: number) =>
  bytes.subarray(position, position + length);

const mp4 = concat(box("ftyp", 16), box("moov", 8), box("mdat", 32));
const webm = Uint8Array.from([
  0x1a,
  0x45,
  0xdf,
  0xa3,
  0x87,
  0x42,
  0x82,
  0x84,
  ...[..."webm"].map((c) => c.charCodeAt(0)),
  0x18,
  0x53,
  0x80,
  0x67,
  0x01,
  0xff,
  0xff,
  0xff,
  0xff,
  0xff,
  0xff,
  0xff,
]);

describe("validação de vídeos importados", () => {
  it("identifica MP4 e WebM pelos bytes, não pelo nome", () => {
    expect(sniffVideo(mp4)).toBe("mp4");
    expect(sniffVideo(webm)).toBe("webm");
    expect(sniffVideo(new TextEncoder().encode("<html>video.mp4</html>"))).toBeNull();
  });

  it("aceita um MP4 com caixas encadeadas até ao fim e recusa estruturas falsas", () => {
    expect(isValidMp4(reader(mp4), mp4.length)).toBe(true);
    // Sem moov.
    const noMoov = concat(box("ftyp", 16), box("mdat", 32));
    expect(isValidMp4(reader(noMoov), noMoov.length)).toBe(false);
    // Ficheiro truncado: a última caixa ultrapassa o fim.
    expect(isValidMp4(reader(mp4), mp4.length - 4)).toBe(false);
    // Lixo depois das caixas.
    const trailing = concat(mp4, new Uint8Array(5));
    expect(isValidMp4(reader(trailing), trailing.length)).toBe(false);
    // ftyp tem de ser a primeira caixa.
    const order = concat(box("moov", 8), box("ftyp", 16), box("mdat", 8));
    expect(isValidMp4(reader(order), order.length)).toBe(false);
  });

  it("aceita WebM com DocType webm e segmento; recusa Matroska genérico ou truncado", () => {
    expect(isValidWebm(webm)).toBe(true);
    const mkv = webm.slice();
    mkv.set(
      [..."mkv\0"].map((c) => c.charCodeAt(0)),
      8,
    );
    expect(isValidWebm(mkv)).toBe(false);
    expect(isValidWebm(webm.subarray(0, 14))).toBe(false);
  });

  it("aceita só os tipos declarados de vídeo admitidos", () => {
    expect(containerFromMime("video/mp4")).toBe("mp4");
    expect(containerFromMime("video/webm; codecs=vp9")).toBe("webm");
    expect(containerFromMime("application/octet-stream")).toBeNull();
    expect(containerFromMime(null)).toBeNull();
  });

  it("o servidor atribui um caminho compatível com a restrição da base", () => {
    const url = academyVideoUrl("0123456789abcdef0123456789abcdef", "webm");
    expect(url).toMatch(ACADEMY_VIDEO_URL);
    expect(url).toMatch(/^\/media\/[a-z0-9/_.-]+\.(mp4|webm|pdf)$/);
    expect(() => academyVideoUrl("../../etc/passwd", "mp4")).toThrow();
  });

  it("interpreta intervalos de bytes (Range) com segurança", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
    for (const bad of [
      "bytes=100-",
      "bytes=5-1",
      "bytes=-0",
      "bytes=0-1,4-5",
      "items=0-1",
      "bytes=-",
    ])
      expect(parseRange(bad, 100)).toBe("unsatisfiable");
  });
});
