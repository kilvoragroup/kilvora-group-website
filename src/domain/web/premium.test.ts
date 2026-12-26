import { describe, expect, it } from "vitest";

import {
  averageRating,
  formatDuration,
  isCampaignLive,
  isSafeLink,
  isSafeMediaUrl,
  luandaLocalToUtc,
  parseCampaign,
  parseFaq,
  parseFeedback,
  parseFeedbackUpdate,
  parseMedia,
  parseModeration,
  parseReview,
} from "./premium";

const ID = "11111111-2222-4333-8444-555555555555";

describe("WEB-PREMIUM-02 — avaliações", () => {
  const base = {
    product: "hcm",
    rating: "5",
    comment: "Comentário sintético suficientemente longo.",
    displayName: "Pessoa Sintética",
    consent: "on",
  };

  it("aceita uma avaliação válida com autorização de publicação", () => {
    const r = parseReview(base);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.consent).toBe(true);
  });

  it("rejeita classificação fora de 1–5, produto desconhecido e comentário curto", () => {
    const r = parseReview({ ...base, rating: "6", product: "xyz", comment: "curto" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.issues).sort()).toEqual(["comment", "product", "rating"]);
  });

  it("moderação: rejeitar e responder exigem texto; versão e id obrigatórios", () => {
    expect(parseModeration({ id: ID, action: "publicar", version: "1" }).ok).toBe(true);
    expect(parseModeration({ id: ID, action: "rejeitar", version: "1" }).ok).toBe(false);
    expect(parseModeration({ id: ID, action: "responder", version: "1" }).ok).toBe(false);
    expect(parseModeration({ id: "x", action: "publicar", version: "1" }).ok).toBe(false);
    expect(parseModeration({ id: ID, action: "apagar", version: "1" }).ok).toBe(false);
  });

  it("média calculada só sobre as classificações recebidas (publicadas), sem inventar", () => {
    expect(averageRating([])).toBeNull();
    expect(averageRating([5, 4])).toBe(4.5);
  });
});

describe("WEB-PREMIUM-02 — reclamações e sugestões", () => {
  const base = {
    kind: "reclamacao",
    product: "hcm",
    subject: "Assunto sintético",
    description: "Descrição sintética com mais de vinte caracteres.",
    contactName: "Pessoa Sintética",
    consentPrivacy: "on",
  };

  it("exige consentimento de tratamento de dados", () => {
    expect(parseFeedback(base).ok).toBe(true);
    const r = parseFeedback({ ...base, consentPrivacy: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.consentPrivacy).toBe("consent");
  });

  it("encaminhar exige referência SD; resolver exige resolução", () => {
    const u = { id: ID, version: "1" };
    expect(parseFeedbackUpdate({ ...u, status: "encaminhado" }).ok).toBe(false);
    expect(
      parseFeedbackUpdate({ ...u, status: "encaminhado", sdReference: "sd-2026-000123" }).ok,
    ).toBe(true);
    expect(
      parseFeedbackUpdate({ ...u, status: "encaminhado", currentSd: "SD-2026-000123" }).ok,
    ).toBe(true);
    expect(parseFeedbackUpdate({ ...u, sdReference: "SD-26-1" }).ok).toBe(false);
    expect(parseFeedbackUpdate({ ...u, status: "resolvido" }).ok).toBe(false);
    expect(parseFeedbackUpdate({ ...u, status: "resolvido", resolution: "Resolvido." }).ok).toBe(
      true,
    );
  });
});

describe("WEB-PREMIUM-02 — campanhas", () => {
  const base = {
    title: "Campanha sintética",
    position: "home-faixa",
    starts_at: "2027-01-01T09:00",
    ends_at: "2027-01-31T18:00",
  };

  it("converte a hora de Luanda (UTC+1) para UTC e valida datas", () => {
    expect(luandaLocalToUtc("2027-01-01T09:00")).toBe("2027-01-01T08:00:00.000Z");
    expect(luandaLocalToUtc("2027-02-30T09:00")).toBeNull();
    const r = parseCampaign(base);
    expect(r.ok).toBe(true);
    expect(parseCampaign({ ...base, ends_at: "2026-12-01T09:00" }).ok).toBe(false);
    expect(parseCampaign({ ...base, ends_at: "2028-06-01T09:00" }).ok).toBe(false);
  });

  it("só aceita ligações internas ou https; botão e ligação andam juntos", () => {
    expect(isSafeLink("/produtos/kilvora-hcm")).toBe(true);
    expect(isSafeLink("https://exemplo.example")).toBe(true);
    expect(isSafeLink("javascript:alert(1)")).toBe(false);
    expect(isSafeLink("//evil.example")).toBe(false);
    expect(isSafeLink("http://exemplo.example")).toBe(false);
    expect(parseCampaign({ ...base, cta_label: "Saber mais" }).ok).toBe(false);
    expect(parseCampaign({ ...base, cta_label: "Saber mais", link_url: "/contactos" }).ok).toBe(
      true,
    );
  });

  it("campanha de parceiro exige identificação do parceiro autorizado", () => {
    expect(parseCampaign({ ...base, sponsor_kind: "parceiro" }).ok).toBe(false);
    expect(parseCampaign({ ...base, sponsor_kind: "parceiro", sponsor_label: "Parceiro" }).ok).toBe(
      true,
    );
  });

  it("em exibição só quando activa e dentro do período", () => {
    const c = { active: true, starts_at: "2027-01-01T00:00:00Z", ends_at: "2027-02-01T00:00:00Z" };
    expect(isCampaignLive(c, Date.parse("2027-01-15T00:00:00Z"))).toBe(true);
    expect(isCampaignLive(c, Date.parse("2027-02-01T00:00:00Z"))).toBe(false);
    expect(isCampaignLive({ ...c, active: false }, Date.parse("2027-01-15T00:00:00Z"))).toBe(false);
  });
});

describe("WEB-PREMIUM-02 — Media & Academy", () => {
  it("ficheiros próprios só em /media; ligações só https; legendas .vtt", () => {
    expect(isSafeMediaUrl("ficheiro", "/media/academia/intro.mp4")).toBe(true);
    expect(isSafeMediaUrl("ficheiro", "/../segredo.mp4")).toBe(false);
    expect(isSafeMediaUrl("ficheiro", "/media/../segredo.mp4")).toBe(false);
    expect(isSafeMediaUrl("ligacao", "https://www.youtube.com//x")).toBe(false);
    expect(isSafeMediaUrl("ligacao", "https://www.youtube.com/watch?v=abc")).toBe(true);
    expect(isSafeMediaUrl("ligacao", "https://vimeo.com/123")).toBe(true);
    // DP-WEB-22: fornecedor não admitido ou domínio enganador recusados.
    expect(isSafeMediaUrl("ligacao", "https://video.example/v/1")).toBe(false);
    expect(isSafeMediaUrl("ligacao", "https://youtube.com.evil.example/v")).toBe(false);
    expect(isSafeMediaUrl("ligacao", "https://notyoutube.com/v")).toBe(false);
    expect(isSafeMediaUrl("ligacao", "http://www.youtube.com/v/1")).toBe(false);
    const ok = parseMedia({
      title: "Vídeo sintético",
      category: "formacao",
      url: "/media/academia/intro.mp4",
      captions_url: "/media/academia/intro.pt.vtt",
    });
    expect(ok.ok).toBe(true);
    const bad = parseMedia({ title: "Vídeo", category: "x", url: "/media/a.exe" });
    expect(bad.ok).toBe(false);
  });

  it("WEB-PREMIUM-04.R1: YouTube normalizado no servidor; canais, listas e PDF como vídeo recusados", () => {
    const base = { title: "Vídeo sintético", category: "comercial", source_kind: "ligacao" };
    const yt = parseMedia({ ...base, url: "https://youtu.be/Abc123Az_12?si=x" });
    expect(yt.ok && yt.value.data.url).toBe("https://www.youtube.com/watch?v=Abc123Az_12");
    for (const url of [
      "https://www.youtube.com/@canal",
      "https://www.youtube.com/playlist?list=PL123",
      "https://www.youtube.com/watch?v=curto",
    ])
      expect(parseMedia({ ...base, url }).ok).toBe(false);
    expect(parseMedia({ ...base, url: "https://vimeo.com/123" }).ok).toBe(true);
    expect(
      parseMedia({ title: "Vídeo sintético", category: "comercial", url: "/media/academia/a.pdf" })
        .ok,
    ).toBe(false);
    expect(
      parseMedia({
        title: "Documento sintético",
        category: "comercial",
        kind: "documento",
        url: "/media/academia/a.pdf",
      }).ok,
    ).toBe(true);
  });

  it("formata a duração", () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
});

describe("WEB-PREMIUM-02 — FAQ administrável", () => {
  const lists = { areas: ["hcm"], categories: ["geral"] };
  const base = {
    key: "hcm-pergunta-sintetica",
    area: "hcm",
    category: "geral",
    question_ao: "Pergunta sintética de teste?",
    availability: "planeado",
    source: "Teste sintético",
    owner: "Comercial",
  };

  it("rascunho pode não ter resposta; publicada exige resposta", () => {
    expect(parseFaq(base, lists).ok).toBe(true);
    expect(parseFaq({ ...base, status: "publicada" }, lists).ok).toBe(false);
    expect(
      parseFaq({ ...base, status: "publicada", answer_ao: "Resposta sintética de teste." }, lists)
        .ok,
    ).toBe(true);
  });

  it("valida chave, área, categoria e disponibilidade", () => {
    const r = parseFaq(
      { ...base, key: "X", area: "outra", category: "outra", availability: "garantido" },
      lists,
    );
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.issues).sort()).toEqual(["area", "availability", "category", "key"]);
  });
});
