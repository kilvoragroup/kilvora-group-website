/**
 * WEB-PREMIUM-04.R1 — KILVORA Media & Academy: herói, biblioteca «Apresentações e formação» e
 * gestão de vídeos pela consola.
 *
 * Os seis cartões são apresentações de imagens próprias aprovadas (ilustrativas, dados
 * fictícios), sempre identificadas como tal. Não são vídeos, publicações nem métricas.
 *
 * Vínculo estável cartão ↔ vídeo: a chave da capa (`id`, chave do registo `media`, distinta em
 * cada cartão) é gravada em `web_media.thumbnail_key`. Um vídeo publicado com essa capa e o mesmo
 * produto substitui a apresentação no mesmo lugar, sem duplicar o cartão, mesmo que o título
 * mude. Não exige migração (a coluna e a validação já existem: M10 e `isMediaKey`).
 */
import type { MediaKey } from "@/config/media";

import { v, type ContentStatus, type Text } from "./types";

export type AcademySlot = {
  /** Chave da capa = identificador estável do cartão. */
  readonly id: MediaKey;
  readonly product: "hcm" | "pos";
  readonly category: "comercial" | "formacao";
  readonly title: Text;
  readonly description: Text;
  /** Vistas da apresentação (a primeira é a capa). */
  readonly views: readonly MediaKey[];
  /** Ordem na biblioteca (também usada como `sort` do vídeo associado). */
  readonly sort: number;
};

export const academySlots: readonly AcademySlot[] = [
  {
    id: "hcmDashboard",
    product: "hcm",
    category: "comercial",
    title: "Gestão de pessoas no HCM",
    description: "Explore os principais indicadores e o percurso do colaborador.",
    views: ["hcmDashboard", "hcmColaboradores", "hcmRecrutamento", "hcmPortalColaborador"],
    sort: 11,
  },
  {
    id: "posVisaoGeral",
    product: "pos",
    category: "comercial",
    title: "Conheça o Kilvora POS",
    description: "Veja as propostas para o balcão de vendas e o painel de gestão.",
    views: ["posVisaoGeral", "posPontoDeVenda", "posDashboard", "posSectores"],
    sort: 12,
  },
  {
    id: "hcmPortalColaborador",
    product: "hcm",
    category: "formacao",
    title: "O portal do colaborador",
    description: v(
      "Explore a organização de documentos, férias e pedidos no portal.",
      "Explore a organização de documentos, férias e solicitações no portal.",
    ),
    views: ["hcmPortalColaborador", "hcmColaboradores"],
    sort: 13,
  },
  {
    id: "posPontoDeVenda",
    product: "pos",
    category: "formacao",
    title: "Uma venda ao balcão",
    description: v(
      "Da selecção dos produtos à leitura dos indicadores de venda.",
      "Da seleção dos produtos à leitura dos indicadores de venda.",
    ),
    views: ["posPontoDeVenda", "posVisaoGeral"],
    sort: 14,
  },
  {
    id: "hcmRecrutamento",
    product: "hcm",
    category: "formacao",
    title: "Recrutamento e simulação",
    description: "Consulte candidaturas e compare cenários de planeamento.",
    views: ["hcmRecrutamento", "hcmDashboard"],
    sort: 15,
  },
  {
    id: "posDashboard",
    product: "pos",
    category: "formacao",
    title: "Módulos e sectores",
    description: v(
      "Identifique as áreas de gestão no projecto do Kilvora POS.",
      "Identifique as áreas de gestão no projeto do Kilvora POS.",
    ),
    views: ["posDashboard", "posSectores"],
    sort: 16,
  },
];

export const academy = {
  status: "aprovado" as ContentStatus,
  source: "Proposta visual WEB-PREMIUM-04 aprovada (R1)",
  hero: {
    title: "Conheça os produtos",
    accent: v("em acção.", "em ação."),
    intro: v(
      "Explore apresentações comerciais e percursos de formação para a sua equipa.",
      "Explore apresentações comerciais e trilhas de treinamento para sua equipe.",
    ),
    explore: v("Explorar conteúdos", "Explorar conteúdo"),
    faq: "Perguntas frequentes",
  },
  library: {
    eyebrow: "Biblioteca",
    title: v("Apresentações e formação", "Apresentações e treinamento"),
    filterGroup: "Filtrar biblioteca",
    tabs: { todos: "Todos", comercial: "Comercial", formacao: v("Formação", "Treinamento") },
    more: v("Pesquisar e filtrar", "Pesquisar e filtrar"),
    openPresentation: "Ver apresentação",
    playVideo: v("Reproduzir vídeo", "Reproduzir vídeo"),
    youtube: "Ver no YouTube",
    newTab: v("abre num novo separador", "abre em uma nova aba"),
    note: v(
      "Os cartões sem vídeo abrem apresentações de imagens ilustrativas, com dados fictícios. Os vídeos do YouTube abrem no YouTube, num novo separador.",
      "Os cartões sem vídeo abrem apresentações de imagens ilustrativas, com dados fictícios. Os vídeos do YouTube abrem no YouTube, em uma nova aba.",
    ),
    illustrative: "Imagem ilustrativa · Dados fictícios",
    previous: "Vista anterior",
    next: "Vista seguinte",
    close: "Fechar",
    noResults: v(
      "Nenhum conteúdo corresponde à pesquisa. Limpe os filtros para ver toda a biblioteca.",
      "Nenhum conteúdo corresponde à pesquisa. Limpe os filtros para ver toda a biblioteca.",
    ),
    clear: "Limpar filtros",
  },
  manager: {
    title: v("Vídeos da biblioteca pública", "Vídeos da biblioteca pública"),
    intro: v(
      "Seleccione um cartão para inserir, substituir ou retirar o vídeo. A apresentação de imagens volta a estar disponível quando o vídeo é retirado.",
      "Selecione um cartão para inserir, substituir ou retirar o vídeo. A apresentação de imagens volta a ficar disponível quando o vídeo é retirado.",
    ),
    insert: v("Inserir vídeo", "Inserir vídeo"),
    manage: v("Gerir vídeo", "Gerenciar vídeo"),
    source: v("Origem do vídeo", "Origem do vídeo"),
    file: v("Ficheiro de vídeo", "Arquivo de vídeo"),
    youtube: "YouTube",
    choose: v("Escolher vídeo do computador", "Escolher vídeo do computador"),
    fileHelp: v(
      "MP4 ou WebM, até 200 MB. O ficheiro é verificado e guardado pelo servidor; o caminho é atribuído automaticamente.",
      "MP4 ou WebM, até 200 MB. O arquivo é verificado e salvo pelo servidor; o caminho é atribuído automaticamente.",
    ),
    importing: v("A importar…", "Importando…"),
    imported: v(
      "Vídeo importado. Confira a pré-visualização.",
      "Vídeo importado. Confira a pré-visualização.",
    ),
    uploadBlocked: v(
      "A importação de ficheiros não está disponível neste ambiente: falta armazenamento seguro aprovado. Utilize uma ligação do YouTube ou um vídeo já alojado.",
      "A importação de arquivos não está disponível neste ambiente: falta armazenamento seguro aprovado. Use um link do YouTube ou um vídeo já hospedado.",
    ),
    youtubeLabel: v("Ligação do YouTube", "Link do YouTube"),
    youtubeHelp: v(
      "Cole a ligação de um vídeo (não de um canal nem de uma lista). Abre no YouTube, num novo separador.",
      "Cole o link de um vídeo (não de um canal nem de uma playlist). Abre no YouTube, em uma nova aba.",
    ),
    youtubeCheck: v("Conferir no YouTube", "Conferir no YouTube"),
    youtubeInvalid: v(
      "Indique uma ligação HTTPS de um vídeo do YouTube, não um canal nem uma lista.",
      "Informe um link HTTPS de um vídeo do YouTube, não um canal nem uma playlist.",
    ),
    current: v("Vídeo actual", "Vídeo atual"),
    cover: v(
      "A capa identifica este cartão na biblioteca e não muda com o título.",
      "A capa identifica este cartão na biblioteca e não muda com o título.",
    ),
    visibility: "Visibilidade",
    authorise: v(
      "Confirmo que este vídeo está autorizado para publicação.",
      "Confirmo que este vídeo está autorizado para publicação.",
    ),
    draft: v("Guardar rascunho", "Salvar rascunho"),
    publish: "Publicar",
    withdraw: v("Retirar vídeo", "Retirar vídeo"),
    confirmWithdraw: v("Confirmar retirada", "Confirmar retirada"),
    cancel: "Cancelar",
    close: "Fechar",
    needSource: v(
      "Importe um vídeo ou indique uma ligação válida do YouTube.",
      "Importe um vídeo ou informe um link válido do YouTube.",
    ),
    needAuthorisation: v(
      "Confirme a autorização antes de publicar.",
      "Confirme a autorização antes de publicar.",
    ),
    status: {
      rascunho: "Rascunho",
      publicado: "Publicado",
      arquivado: "Retirado",
    },
    invalidFile: v(
      "Escolha um vídeo MP4 ou WebM válido, até 200 MB.",
      "Escolha um vídeo MP4 ou WebM válido, até 200 MB.",
    ),
    importFailed: v(
      "Não foi possível importar o vídeo. Verifique o ficheiro e tente novamente.",
      "Não foi possível importar o vídeo. Verifique o arquivo e tente novamente.",
    ),
  },
} as const;
