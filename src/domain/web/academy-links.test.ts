import { describe, expect, it } from "vitest";

import { isYoutubeHost, youtubeLink } from "./academy-links";

describe("Ligações da Academia (YouTube)", () => {
  const id = "Abc123Az_12";
  const canonical = `https://www.youtube.com/watch?v=${id}`;

  it("aceita uma única ligação HTTPS de vídeo e normaliza-a", () => {
    for (const url of [
      canonical,
      `https://youtu.be/${id}?si=exemplo`,
      `https://youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://m.youtube.com/watch?v=${id}&t=27`,
      `  ${canonical}  `,
    ])
      expect(youtubeLink(url)).toBe(canonical);
  });

  it("recusa formatos inválidos, anfitriões enganadores, credenciais, canais e listas", () => {
    for (const url of [
      "",
      `http://youtu.be/${id}`,
      `https://youtu.be.evil.test/${id}`,
      `https://youtube.com@evil.test/watch?v=${id}`,
      `https://user@youtu.be/${id}`,
      `https://youtu.be:4200/${id}`,
      "https://www.youtube.com/@canal",
      "https://www.youtube.com/channel/UC1234567890",
      "https://youtube.com/watch?v=x",
      `${canonical}&v=${id}`,
      "javascript:void(0)",
      `https://youtu.be/${id}/outro`,
      `https://youtube.com/playlist?list=${id}`,
      `https://evil.test/watch?v=${id}`,
    ])
      expect(youtubeLink(url)).toBeNull();
  });

  it("identifica anfitriões do YouTube para validação estrita", () => {
    expect(isYoutubeHost("www.youtube.com")).toBe(true);
    expect(isYoutubeHost("youtu.be")).toBe(true);
    expect(isYoutubeHost("vimeo.com")).toBe(false);
    expect(isYoutubeHost("youtube.com.evil.test")).toBe(false);
  });
});
