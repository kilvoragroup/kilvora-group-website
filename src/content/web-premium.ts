/**
 * Textos WEB-PREMIUM-02: avaliações, relacionamento, campanhas, Media & Academy, FAQ e
 * administração central. Sem testemunhos, classificações, vídeos ou campanhas fictícios: os
 * componentes só mostram o que foi efectivamente publicado.
 */
import type {
  CampaignMarket,
  CampaignPosition,
  FeedbackKind,
  FeedbackPriority,
  FeedbackProduct,
  FeedbackStatus,
  MediaCategory,
  ReviewStatus,
  WebIssue,
  WebProduct,
} from "@/domain/web/premium";

import type { FaqArea, FaqAvailability, FaqCategory } from "./faq/types";
import { type Text, v } from "./types";

export const productLabels: Readonly<Record<WebProduct, string>> = {
  grupo: "KILVORA GROUP",
  hcm: "Kilvora HCM",
  core: "Kilvora Core",
  pos: "Kilvora POS",
  websites: "Websites",
};

export const productPages: Readonly<Record<WebProduct, string>> = {
  grupo: "/sobre",
  hcm: "/produtos/kilvora-hcm",
  core: "/produtos/kilvora-core",
  pos: "/produtos/kilvora-pos",
  websites: "/websites",
};

export const feedbackProductLabels: Readonly<Record<FeedbackProduct, string>> = {
  ...productLabels,
  "my-kilvora": "MY KILVORA",
  "service-desk": "KILVORA SERVICE DESK",
  parceiros: "Programa de parceiros",
  outro: "Outro",
};

export const feedbackKindLabels: Readonly<Record<FeedbackKind, Text>> = {
  reclamacao: v("Reclamação", "Reclamação"),
  sugestao: v("Sugestão", "Sugestão"),
  elogio: v("Elogio", "Elogio"),
  informacao: v("Pedido de informação", "Pedido de informação"),
};

export const feedbackStatusLabels: Readonly<Record<FeedbackStatus, Text>> = {
  recebido: "Recebido",
  em_analise: v("Em análise", "Em análise"),
  encaminhado: "Encaminhado",
  resolvido: "Resolvido",
  encerrado: "Encerrado",
};

export const priorityLabels: Readonly<Record<FeedbackPriority, Text>> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  critica: v("Crítica", "Crítica"),
};

export const reviewStatusLabels: Readonly<Record<ReviewStatus, Text>> = {
  pendente: v("Pendente de moderação", "Pendente de moderação"),
  publicada: "Publicada",
  rejeitada: "Rejeitada",
  arquivada: "Arquivada",
};

export const mediaCategoryLabels: Readonly<Record<MediaCategory, Text>> = {
  institucional: "Institucional",
  comercial: "Comercial",
  produto: v("Apresentação de produto", "Apresentação de produto"),
  demonstracao: v("Demonstração", "Demonstração"),
  formacao: v("Formação", "Treinamento"),
  tutorial: "Tutorial",
  webinar: "Webinar",
  novidade: "Novidades",
};

export const campaignPositionLabels: Readonly<Record<CampaignPosition, Text>> = {
  "home-destaque": v("Página inicial — destaque", "Página inicial — destaque"),
  "home-faixa": v("Página inicial — faixa", "Página inicial — faixa"),
  "produto-faixa": v("Página de produto — faixa", "Página de produto — faixa"),
  "academia-faixa": "Media & Academy — faixa",
};

export const campaignMarketLabels: Readonly<Record<CampaignMarket, Text>> = {
  todos: "Todos os mercados",
  ao: "Angola",
  br: "Brasil",
};

export const faqAreaLabels: Readonly<Record<FaqArea, string>> = {
  grupo: "KILVORA GROUP",
  hcm: "Kilvora HCM",
  core: "Kilvora Core",
  pos: "Kilvora POS",
  "my-kilvora": "MY KILVORA",
  "service-desk": "KILVORA SERVICE DESK",
  parceiros: "Parceiros e revendedores",
  subscricoes: "Subscrições, contratação e pagamentos",
  seguranca: "Segurança, privacidade e protecção de dados",
  formacao: "Formação, implementação e migração",
};

export const faqCategoryLabels: Readonly<Record<FaqCategory, Text>> = {
  geral: "Geral",
  funcionalidades: "Funcionalidades",
  beneficios: "Benefícios",
  utilizacao: v("Utilização", "Utilização"),
  requisitos: "Requisitos",
  mercados: "Mercados",
  licenciamento: "Licenciamento",
  precos: v("Preços e planos", "Preços e planos"),
  implementacao: v("Implementação", "Implementação"),
  migracao: v("Migração", "Migração"),
  integracoes: v("Integrações", "Integrações"),
  suporte: "Suporte",
  seguranca: v("Segurança", "Segurança"),
  limitacoes: v("Limitações", "Limitações"),
};

export const availabilityLabels: Readonly<Record<FaqAvailability, Text>> = {
  disponivel: v("Disponível", "Disponível"),
  homologacao: v("Em homologação", "Em homologação"),
  planeado: v("Planeado", "Planejado"),
  "nao-aplicavel": "",
};

export const webIssueMessages: Readonly<Record<WebIssue, Text>> = {
  required: "Preencha este campo.",
  product: "Escolha um produto ou serviço.",
  rating: v(
    "Escolha uma classificação de 1 a 5 estrelas.",
    "Escolha uma classificação de 1 a 5 estrelas.",
  ),
  comment: v(
    "O comentário deve ter entre 20 e 1500 caracteres.",
    "O comentário deve ter entre 20 e 1500 caracteres.",
  ),
  displayName: "O nome a apresentar deve ter entre 2 e 80 caracteres.",
  company: "O nome da empresa deve ter entre 2 e 160 caracteres.",
  kind: "Escolha o tipo de registo.",
  subject: "O assunto deve ter entre 5 e 150 caracteres.",
  description: v(
    "A descrição deve ter entre 20 e 4000 caracteres.",
    "A descrição deve ter entre 20 e 4000 caracteres.",
  ),
  contactName: "Indique o nome de contacto (2 a 120 caracteres).",
  phone: v(
    "Indique um telefone válido (só dígitos, espaços e +).",
    "Informe um telefone válido (só dígitos, espaços e +).",
  ),
  consent: v(
    "É necessário autorizar o tratamento dos dados para registar o pedido.",
    "É necessário autorizar o tratamento dos dados para registrar a solicitação.",
  ),
  message: "A mensagem deve ter entre 3 e 2000 caracteres.",
  status: v("Estado inválido.", "Status inválido."),
  priority: "Prioridade inválida.",
  sdReference: v(
    "Indique a referência do pedido no Service Desk (SD-AAAA-NNNNNN).",
    "Informe a referência do pedido no Service Desk (SD-AAAA-NNNNNN).",
  ),
  resolution: v(
    "Descreva a resolução (3 a 2000 caracteres).",
    "Descreva a resolução (3 a 2000 caracteres).",
  ),
  note: "A nota deve ter entre 3 e 2000 caracteres.",
  title: v(
    "O título deve ter entre 3 e 140 caracteres.",
    "O título deve ter entre 3 e 140 caracteres.",
  ),
  body: "O texto deve ter entre 3 e 300 caracteres.",
  cta: v(
    "Indique o texto do botão e a ligação em conjunto (2 a 40 caracteres).",
    "Informe o texto do botão e o link em conjunto (2 a 40 caracteres).",
  ),
  link: v(
    "Use um caminho interno (/…) ou um endereço https.",
    "Use um caminho interno (/…) ou um endereço https.",
  ),
  mediaKey: v("Escolha uma imagem do registo central.", "Escolha uma imagem do registro central."),
  coverTaken: v(
    "Esta capa já identifica outro vídeo activo da biblioteca. Retire esse vídeo ou escolha outra capa.",
    "Esta capa já identifica outro vídeo ativo da biblioteca. Retire esse vídeo ou escolha outra capa.",
  ),
  position: v("Escolha a posição.", "Escolha a posição."),
  market: "Escolha o mercado.",
  dates: v(
    "Indique o início e o fim (o fim depois do início; máximo de um ano).",
    "Informe o início e o fim (o fim depois do início; máximo de um ano).",
  ),
  priorityRange: "A prioridade deve estar entre 0 e 100.",
  sponsor: v(
    "Campanhas de parceiros exigem o nome do parceiro autorizado.",
    "Campanhas de parceiros exigem o nome do parceiro autorizado.",
  ),
  category: "Escolha a categoria.",
  url: v(
    "Use um ficheiro próprio em /media/ (mp4, webm ou pdf) ou uma ligação https de um fornecedor admitido (YouTube ou Vimeo).",
    "Use um arquivo próprio em /media/ (mp4, webm ou pdf) ou um link https de um fornecedor admitido (YouTube ou Vimeo).",
  ),
  duration: v("Duração em segundos (1 a 36000).", "Duração em segundos (1 a 36000)."),
  captions: v("Legendas: ficheiro .vtt em /media/.", "Legendas: arquivo .vtt em /media/."),
  visibility: "Escolha a visibilidade.",
  key: v(
    "Chave em minúsculas e hífenes (3 a 80 caracteres).",
    "Chave em minúsculas e hífens (3 a 80 caracteres).",
  ),
  area: v("Escolha a área.", "Escolha a área."),
  question: "A pergunta deve ter entre 8 e 200 caracteres.",
  answer: v(
    "A resposta deve ter entre 10 e 2000 caracteres (obrigatória para publicar).",
    "A resposta deve ter entre 10 e 2000 caracteres (obrigatória para publicar).",
  ),
  availability: "Escolha a disponibilidade.",
  source: v("Indique a fonte da resposta.", "Informe a fonte da resposta."),
  owner: v("Indique a função responsável.", "Informe a função responsável."),
  sort: "Ordem entre 0 e 1000.",
  action: v("Acção inválida.", "Ação inválida."),
  response: "O texto deve ter entre 3 e 1000 caracteres.",
};

export const webPremium = {
  reviews: {
    title: v("Avaliações de clientes", "Avaliações de clientes"),
    average: v("Classificação média", "Classificação média"),
    count: v("avaliações publicadas", "avaliações publicadas"),
    response: "Resposta da KILVORA GROUP",
    stars: (n: number) => `${n} de 5 estrelas`,
    note: v(
      "Só são apresentadas avaliações reais de clientes, publicadas com autorização expressa e após moderação. A média considera apenas as avaliações publicadas.",
      "Só são apresentadas avaliações reais de clientes, publicadas com autorização expressa e após moderação. A média considera apenas as avaliações publicadas.",
    ),
    cta: v("Avaliar no MY KILVORA", "Avaliar no MY KILVORA"),
  },
  faq: {
    eyebrow: "Centro de ajuda",
    title: "Perguntas frequentes",
    intro: v(
      "Respostas sobre a KILVORA GROUP, os produtos, o MY KILVORA, o suporte, os parceiros, a contratação e a protecção de dados. Cada resposta indica a fonte e a data de revisão.",
      "Respostas sobre a KILVORA GROUP, os produtos, o MY KILVORA, o suporte, os parceiros, a contratação e a proteção de dados. Cada resposta indica a fonte e a data de revisão.",
    ),
    search: "Pesquisar",
    searchPlaceholder: "Ex.: licença, migração, MFA…",
    area: v("Produto ou área", "Produto ou área"),
    category: "Categoria",
    all: "Todas",
    results: (n: number) => (n === 1 ? "1 pergunta" : `${n} perguntas`),
    pagination: v("Paginação das perguntas", "Paginação das perguntas"),
    previous: "Anterior",
    next: v("Seguinte", "Próxima"),
    pageOf: v("Página {page} de {total}", "Página {page} de {total}"),
    goToPage: v("Ir para a página {page}", "Ir para a página {page}"),
    empty: v(
      "Nenhuma pergunta corresponde à pesquisa. Experimente outras palavras ou contacte-nos.",
      "Nenhuma pergunta corresponde à pesquisa. Experimente outras palavras ou fale conosco.",
    ),
    related: "Perguntas relacionadas",
    source: "Fonte",
    owner: v("Responsável", "Responsável"),
    reviewed: v("Revista em", "Revisada em"),
    useful: v("Esta resposta foi útil?", "Esta resposta foi útil?"),
    yes: "Sim",
    no: v("Não", "Não"),
    thanks: "Obrigado pela avaliação.",
    voteSignIn: v(
      "Entre para avaliar a utilidade das respostas.",
      "Entre para avaliar a utilidade das respostas.",
    ),
    contactTitle: v("Não encontrou a resposta?", "Não encontrou a resposta?"),
    contactText: v(
      "Fale com a equipa comercial ou registe um pedido no canal de relacionamento.",
      "Fale com a equipe comercial ou registre uma solicitação no canal de relacionamento.",
    ),
    contactCta: "Contactos",
    relationshipCta: "Reclamações e sugestões",
    productTitle: (name: string) => `Perguntas frequentes — ${name}`,
    allFaq: v("Ver todas as perguntas frequentes", "Ver todas as perguntas frequentes"),
  },
  academy: {
    eyebrow: "KILVORA Media & Academy",
    title: v("Vídeos, demonstrações e formação", "Vídeos, demonstrações e treinamento"),
    intro: v(
      "Biblioteca de conteúdos institucionais, apresentações de produto, demonstrações, tutoriais e formação da KILVORA GROUP.",
      "Biblioteca de conteúdos institucionais, apresentações de produto, demonstrações, tutoriais e treinamento da KILVORA GROUP.",
    ),
    empty: v(
      "Ainda não há conteúdos publicados nesta biblioteca. Os vídeos, demonstrações e formações serão disponibilizados à medida que forem aprovados.",
      "Ainda não há conteúdos publicados nesta biblioteca. Os vídeos, demonstrações e treinamentos serão disponibilizados à medida que forem aprovados.",
    ),
    restricted: v(
      "Alguns conteúdos de formação são reservados a clientes e ficam disponíveis no MY KILVORA.",
      "Alguns conteúdos de treinamento são reservados a clientes e ficam disponíveis no MY KILVORA.",
    ),
    restrictedCta: v("Abrir a Academy no MY KILVORA", "Abrir a Academy no MY KILVORA"),
    search: "Pesquisar",
    category: "Categoria",
    product: "Produto",
    all: "Todos",
    duration: v("Duração", "Duração"),
    captions: v("Com legendas", "Com legendas"),
    external: v("Abre num novo separador", "Abre em uma nova aba"),
    document: "Documento",
    video: v("Vídeo", "Vídeo"),
    reserved: "Reservado a clientes",
    productTitle: v("Vídeos e formação", "Vídeos e treinamento"),
    clientTitle: "Academy",
    clientIntro: v(
      "Conteúdos públicos e reservados a clientes com organização activa.",
      "Conteúdos públicos e reservados a clientes com organização ativa.",
    ),
  },
  relationship: {
    eyebrow: "Relacionamento",
    title: v("Reclamações, sugestões e elogios", "Reclamações, sugestões e elogios"),
    intro: v(
      "A sua opinião ajuda-nos a melhorar. Registe uma reclamação, sugestão, elogio ou pedido de informação e acompanhe o tratamento com um protocolo único.",
      "Sua opinião nos ajuda a melhorar. Registre uma reclamação, sugestão, elogio ou pedido de informação e acompanhe o tratamento com um protocolo único.",
    ),
    steps: [
      {
        title: "Registo",
        text: v(
          "Preencha o formulário no MY KILVORA, com o produto e a descrição.",
          "Preencha o formulário no MY KILVORA, com o produto e a descrição.",
        ),
      },
      {
        title: "Protocolo",
        text: v(
          "Recebe de imediato um protocolo único (RL-AAAA-NNNNNN).",
          "Recebe imediatamente um protocolo único (RL-AAAA-NNNNNN).",
        ),
      },
      {
        title: v("Tratamento", "Tratamento"),
        text: v(
          "A equipa analisa, encaminha para o suporte quando necessário e responde.",
          "A equipe analisa, encaminha para o suporte quando necessário e responde.",
        ),
      },
      {
        title: v("Resolução", "Resolução"),
        text: v(
          "Acompanhe o estado e a resolução na sua área.",
          "Acompanhe o status e a resolução na sua área.",
        ),
      },
    ],
    privacy: v(
      "As reclamações são privadas: só o autor e a equipa de relacionamento autorizada as podem consultar. Os dados são usados apenas para tratar o pedido.",
      "As reclamações são privadas: só o autor e a equipe de relacionamento autorizada podem consultá-las. Os dados são usados apenas para tratar a solicitação.",
    ),
    attachments: v(
      "O envio de anexos ainda não está disponível. Descreva a situação com o máximo de detalhe, sem incluir dados sensíveis.",
      "O envio de anexos ainda não está disponível. Descreva a situação com o máximo de detalhe, sem incluir dados sensíveis.",
    ),
    cta: v("Registar no MY KILVORA", "Registrar no MY KILVORA"),
    noAccount: v(
      "Sem conta MY KILVORA? Contacte-nos pelos canais oficiais na página de contactos.",
      "Sem conta MY KILVORA? Fale conosco pelos canais oficiais na página de contatos.",
    ),
    contacts: "Contactos",
    portalOff: v(
      "O registo online estará disponível com a abertura do MY KILVORA. Até lá, utilize os canais oficiais na página de contactos.",
      "O registro online estará disponível com a abertura do MY KILVORA. Até lá, utilize os canais oficiais na página de contatos.",
    ),
    // MY KILVORA
    clientTitle: "Relacionamento",
    clientIntro: v(
      "Registe reclamações, sugestões, elogios e pedidos de informação e acompanhe a resposta.",
      "Registre reclamações, sugestões, elogios e pedidos de informação e acompanhe a resposta.",
    ),
    newTitle: "Novo registo",
    listTitle: "Os meus registos",
    empty: v("Ainda não registou nenhum pedido.", "Você ainda não registrou nenhuma solicitação."),
    kind: "Tipo",
    product: v("Produto ou serviço", "Produto ou serviço"),
    subject: "Assunto",
    description: v("Descrição", "Descrição"),
    descriptionHint: v(
      "Entre 20 e 4000 caracteres. Não inclua palavras-passe nem dados sensíveis.",
      "Entre 20 e 4000 caracteres. Não inclua senhas nem dados sensíveis.",
    ),
    contactName: "Nome de contacto",
    company: v("Empresa (opcional)", "Empresa (opcional)"),
    phone: "Telefone (opcional)",
    emailNote: v(
      "A resposta é enviada para o e-mail verificado da sua conta.",
      "A resposta é enviada para o e-mail verificado da sua conta.",
    ),
    consentPrivacy: v(
      "Autorizo o tratamento dos dados indicados para análise e resposta a este pedido.",
      "Autorizo o tratamento dos dados informados para análise e resposta a esta solicitação.",
    ),
    consentContact: v(
      "Aceito ser contactado por telefone sobre este pedido.",
      "Aceito ser contatado por telefone sobre esta solicitação.",
    ),
    submit: "Registar",
    created: (protocol: string) =>
      `Registo recebido com o protocolo ${protocol}. Pode acompanhar o tratamento nesta página.`,
    protocol: "Protocolo",
    status: "Estado",
    history: v("Histórico", "Histórico"),
    resolution: v("Resolução", "Resolução"),
    reply: v("Acrescentar informação", "Acrescentar informação"),
    replySubmit: "Enviar",
    replySent: "Mensagem enviada.",
    you: v("Você", "Você"),
    team: "Equipa KILVORA",
    eventLabels: {
      submitted: "Registo recebido",
      status_changed: v("Estado alterado", "Status alterado"),
      resolved: "Resolvido",
      note: "Resposta da equipa",
      message: "Mensagem",
    } as Record<string, Text>,
  },
  clientReviews: {
    title: v("Avaliações", "Avaliações"),
    intro: v(
      "Partilhe a sua experiência com os produtos e serviços da KILVORA GROUP. A publicação só acontece com a sua autorização e após moderação.",
      "Compartilhe sua experiência com os produtos e serviços da KILVORA GROUP. A publicação só acontece com sua autorização e após moderação.",
    ),
    newTitle: v("Nova avaliação", "Nova avaliação"),
    listTitle: v("As minhas avaliações", "Minhas avaliações"),
    empty: v("Ainda não avaliou nenhum produto.", "Você ainda não avaliou nenhum produto."),
    product: v("Produto ou serviço", "Produto ou serviço"),
    rating: v("Classificação", "Classificação"),
    comment: v("Comentário", "Comentário"),
    commentHint: "Entre 20 e 1500 caracteres.",
    displayName: "Nome a apresentar",
    displayNameHint: v("Por exemplo, o seu nome e função.", "Por exemplo, seu nome e cargo."),
    company: v("Empresa (opcional)", "Empresa (opcional)"),
    consent: v(
      "Autorizo a publicação desta avaliação no website, com o nome e a empresa indicados.",
      "Autorizo a publicação desta avaliação no website, com o nome e a empresa informados.",
    ),
    consentHint: v(
      "Sem esta autorização, a avaliação é usada apenas internamente para melhoria.",
      "Sem esta autorização, a avaliação é usada apenas internamente para melhoria.",
    ),
    submit: "Enviar avaliação",
    created: v(
      "Avaliação recebida. Ficará pendente de moderação antes de qualquer publicação.",
      "Avaliação recebida. Ficará pendente de moderação antes de qualquer publicação.",
    ),
    consentGiven: v("Publicação autorizada", "Publicação autorizada"),
    consentNotGiven: v("Uso interno", "Uso interno"),
  },
  campaign: {
    partner: (label: string) => `Parceiro autorizado: ${label}`,
    label: v("Campanha", "Campanha"),
  },
  admin: {
    hubTitle: v("Conteúdos e relacionamento", "Conteúdos e relacionamento"),
    hubIntro: v(
      "Gestão central de avaliações, campanhas, biblioteca audiovisual e FAQ, com indicadores agregados de utilização e satisfação.",
      "Gestão central de avaliações, campanhas, biblioteca audiovisual e FAQ, com indicadores agregados de uso e satisfação.",
    ),
    metrics: "Indicadores",
    sections: {
      reviews: v("Avaliações e testemunhos", "Avaliações e depoimentos"),
      campaigns: "Campanhas",
      media: "Media & Academy",
      faq: "FAQ",
      feedback: v("Reclamações e sugestões", "Reclamações e sugestões"),
      products: v("Produtos e galerias", "Produtos e galerias"),
    },
    productsNote: v(
      "Os textos comerciais, o catálogo de preços e as galerias de imagens são conteúdo versionado (revisto e aprovado por alteração controlada). As imagens ilustrativas estão identificadas e são substituídas no registo central de imagens.",
      "Os textos comerciais, o catálogo de preços e as galerias de imagens são conteúdo versionado (revisado e aprovado por alteração controlada). As imagens ilustrativas estão identificadas e são substituídas no registro central de imagens.",
    ),
    publicReadNote: v(
      "A apresentação no website público do conteúdo gerido aqui depende da decisão C9-R (leitura anónima de conteúdo publicado). Até lá, o website mostra apenas o conteúdo versionado e oculta as secções sem conteúdo.",
      "A apresentação no website público do conteúdo gerido aqui depende da decisão C9-R (leitura anônima de conteúdo publicado). Até lá, o website mostra apenas o conteúdo versionado e oculta as seções sem conteúdo.",
    ),
    segregation: v(
      "Conteúdos: administração comercial. Reclamações e sugestões: equipa de suporte. Ambas com MFA.",
      "Conteúdos: administração comercial. Reclamações e sugestões: equipe de suporte. Ambas com MFA.",
    ),
    empty: v("Sem registos.", "Sem registros."),
    save: "Guardar",
    create: "Criar",
    edit: "Editar",
    newItem: "Novo",
    preview: v("Pré-visualização", "Pré-visualização"),
    live: v("Em exibição", "Em exibição"),
    notLive: v("Fora de exibição", "Fora de exibição"),
    saved: v("Alterações guardadas.", "Alterações salvas."),
    filter: "Filtrar",
    all: "Todos",
    version: v("Versão", "Versão"),
    duplicates: (n: number) => `${n} avaliação(ões) com texto idêntico`,
    noConsent: v("Sem autorização de publicação", "Sem autorização de publicação"),
    moderate: v("Moderar", "Moderar"),
    actions: {
      publicar: "Publicar",
      rejeitar: "Rejeitar",
      arquivar: "Arquivar",
      responder: "Responder",
    } as Record<string, Text>,
    moderationText: v("Motivo ou resposta pública", "Motivo ou resposta pública"),
    moderationHint: v(
      "Obrigatório para rejeitar (motivo interno) e para responder (resposta publicada com a avaliação).",
      "Obrigatório para rejeitar (motivo interno) e para responder (resposta publicada com a avaliação).",
    ),
    feedbackUpdate: v("Tratamento", "Tratamento"),
    assignSelf: v(
      "Assumir a responsabilidade por este registo",
      "Assumir a responsabilidade por este registro",
    ),
    sdReference: v("Referência no Service Desk", "Referência no Service Desk"),
    sdStatus: v("Estado no Service Desk", "Status no Service Desk"),
    sdNotVisible: v(
      "Referência sem pedido visível no Service Desk (verifique a referência ou as permissões).",
      "Referência sem solicitação visível no Service Desk (verifique a referência ou as permissões).",
    ),
    sdHint: v(
      "Para encaminhar, indique a referência SD-AAAA-NNNNNN do pedido aberto pelo cliente no Service Desk (o Service Desk só aceita pedidos do próprio cliente). O estado desse pedido passa a ser apresentado aqui e ao cliente.",
      "Para encaminhar, informe a referência SD-AAAA-NNNNNN da solicitação aberta pelo cliente no Service Desk (o Service Desk só aceita solicitações do próprio cliente). O status dessa solicitação passa a ser exibido aqui e ao cliente.",
    ),
    note: "Nota",
    notePublic: v("Visível para o autor (resposta)", "Visível para o autor (resposta)"),
    resolution: v(
      "Resolução (obrigatória para resolver ou encerrar)",
      "Resolução (obrigatória para resolver ou encerrar)",
    ),
    keepStatus: v("Manter estado", "Manter status"),
    keepPriority: "Manter prioridade",
    assignedToMe: v("Atribuído a si", "Atribuído a você"),
    assigned: v("Atribuído", "Atribuído"),
    unassigned: v("Sem responsável", "Sem responsável"),
    contact: "Contacto",
    internal: "Interna",
    public: v("Pública", "Pública"),
    fields: {
      title: v("Título", "Título"),
      body: "Texto (opcional)",
      cta: v("Texto do botão (opcional)", "Texto do botão (opcional)"),
      link: v("Ligação (caminho interno ou https)", "Link (caminho interno ou https)"),
      mediaKey: "Imagem do registo central (opcional)",
      position: v("Posição", "Posição"),
      product: "Produto (opcional)",
      market: "Mercado",
      starts: v("Início (hora de Luanda)", "Início (hora de Luanda)"),
      ends: "Fim (hora de Luanda)",
      priority: "Prioridade (0–100)",
      active: v("Activa", "Ativa"),
      sponsorKind: v("Origem", "Origem"),
      sponsorLabel: v("Parceiro autorizado (se aplicável)", "Parceiro autorizado (se aplicável)"),
      description: v("Descrição (opcional)", "Descrição (opcional)"),
      category: "Categoria",
      kind: "Tipo",
      sourceKind: "Origem do ficheiro",
      url: v(
        "Ficheiro (/media/…) ou ligação https (YouTube ou Vimeo)",
        "Arquivo (/media/…) ou link https (YouTube ou Vimeo)",
      ),
      thumbnail: v(
        "Miniatura do registo central (opcional)",
        "Miniatura do registro central (opcional)",
      ),
      duration: v("Duração em segundos (opcional)", "Duração em segundos (opcional)"),
      captions: "Legendas .vtt (opcional)",
      visibility: "Visibilidade",
      status: v("Estado", "Status"),
      sort: "Ordem",
      key: v(
        "Chave (igual ao id do catálogo para o rever ou despublicar)",
        "Chave (igual ao id do catálogo para revisá-lo ou despublicá-lo)",
      ),
      area: v("Área", "Área"),
      faqCategory: "Categoria",
      questionAo: "Pergunta (pt-AO)",
      questionBr: "Pergunta (pt-BR, opcional)",
      answerAo: "Resposta (pt-AO)",
      answerBr: "Resposta (pt-BR, opcional)",
      availability: "Disponibilidade",
      source: "Fonte",
      owner: v("Função responsável", "Função responsável"),
    },
    options: {
      propria: v("Própria", "Própria"),
      parceiro: "Parceiro autorizado",
      ficheiro: v("Ficheiro próprio", "Arquivo próprio"),
      ligacao: v("Ligação externa", "Link externo"),
      video: v("Vídeo", "Vídeo"),
      documento: "Documento",
      publico: v("Público", "Público"),
      clientes: "Clientes com organização",
      rascunho: "Rascunho",
      publicado: "Publicado",
      publicada: "Publicada",
      arquivado: "Arquivado",
      arquivada: "Arquivada",
      none: "—",
    } as Record<string, Text>,
    faqCatalog: v("Catálogo versionado", "Catálogo versionado"),
    faqCatalogNote: (published: number, drafts: number) =>
      `${published} perguntas publicadas e ${drafts} rascunhos pendentes de validação no catálogo versionado. Use a mesma chave para rever ou despublicar (arquivar) uma pergunta do catálogo.`,
    votes: v("Utilidade (votos)", "Utilidade (votos)"),
    m: {
      reviewsPending: v("Avaliações pendentes", "Avaliações pendentes"),
      reviewsPublished: v("Avaliações publicadas", "Avaliações publicadas"),
      reviewsAverage: v("Média publicada", "Média publicada"),
      feedbackOpen: "Registos em aberto",
      feedbackResolved: "Registos resolvidos",
      complaints: v("Reclamações", "Reclamações"),
      campaignsLive: v("Campanhas em exibição", "Campanhas em exibição"),
      mediaPublished: v("Conteúdos publicados", "Conteúdos publicados"),
      faqUseful: v("Respostas úteis", "Respostas úteis"),
      faqNotUseful: v("Respostas não úteis", "Respostas não úteis"),
      impressions: v(
        "Impressões e cliques: contagem anónima agregada dos últimos 30 dias, sem cookies nem dados pessoais e com limites contra contagens artificiais. Valores indicativos.",
        "Impressões e cliques: contagem anônima agregada dos últimos 30 dias, sem cookies nem dados pessoais e com limites contra contagens artificiais. Valores indicativos.",
      ),
      campaignImpressions: v("Impressões (30 dias)", "Impressões (30 dias)"),
      campaignClicks: v("Cliques (30 dias)", "Cliques (30 dias)"),
      ctr: v("Taxa de clique", "Taxa de clique"),
    },
  },
} as const;
