/**
 * Página comercial do Kilvora HCM (WC-HCM).
 *
 * Fontes (Docs/, só leitura): Texto comercial Kilvora HCM (.docx), Apresentação comercial (PDF,
 * 5 pp.) e Proposta comercial v3.1 (.pptx). Só afirmações presentes nas fontes; disponibilidade
 * de cada capacidade sujeita a homologação (aviso obrigatório das fontes). Preços: só no
 * catálogo central `catalog/hcm.ts`.
 */
import { v, type ContentStatus, type Text } from "./types";

export type HcmCategory = "pessoas" | "talentos" | "experiencia" | "estrategia";

export type HcmFeature = {
  id: string;
  category: HcmCategory;
  title: Text;
  summary: Text;
  details: Text[];
  profiles: Text[];
};

const colaborador = "Colaborador";
const gestor = "Gestor";
const rh = "Recursos Humanos";
const direccao = v("Direcção", "Direção");

export const hcmPage = {
  status: "provisorio" as ContentStatus,
  source: "Texto comercial Kilvora HCM; Apresentação comercial (PDF); Proposta v3.1",
  eyebrow: "Kilvora HCM",
  title: "Gestão inteligente de pessoas. Decisões estratégicas.",
  intro: v(
    "Transforme a gestão dos Recursos Humanos com o Kilvora HCM, uma plataforma integrada de gestão do capital humano da KILVORA GROUP, com arquitectura multiempresa e orientação para os mercados de Angola e Brasil.",
    "Transforme a gestão dos Recursos Humanos com o Kilvora HCM, uma plataforma integrada de gestão do capital humano da KILVORA GROUP, com arquitetura multiempresa e orientação para os mercados de Angola e Brasil.",
  ),
  tagline: v(
    "Mais do que gerir colaboradores, prepare as suas pessoas para construir o futuro da sua organização.",
    "Mais do que gerir colaboradores, prepare suas pessoas para construir o futuro da sua organização.",
  ),
  availability: v(
    "Produto em preparação para disponibilização comercial. Funcionalidades e disponibilidade sujeitas à homologação aplicável e ao âmbito de implementação. As demonstrações utilizam dados fictícios.",
    "Produto em preparação para disponibilização comercial. Funcionalidades e disponibilidade sujeitas à homologação aplicável e ao escopo de implementação. As demonstrações utilizam dados fictícios.",
  ),
  cta: {
    demo: v("Solicitar demonstração", "Solicitar demonstração"),
    proposal: "Solicitar proposta comercial",
    portalProposal: v("Pedir proposta no MY KILVORA", "Solicitar proposta no MY KILVORA"),
    catalog: v("Descarregar catálogo (PDF)", "Baixar catálogo (PDF)"),
  },
  catalogPdf: {
    href: "/catalogos/kilvora-hcm-apresentacao-comercial.pdf",
    size: "≈ 0,4 MB",
  },
  benefitsTitle: v(
    "Transforme os desafios de RH em oportunidades",
    "Transforme os desafios de RH em oportunidades",
  ),
  benefits: [
    {
      title: v("Informação centralizada", "Informação centralizada"),
      text: v(
        "Organize dados pessoais, profissionais e contratuais, estruturas organizacionais e históricos de colaboradores.",
        "Organize dados pessoais, profissionais e contratuais, estruturas organizacionais e históricos de colaboradores.",
      ),
    },
    {
      title: v("Eficiência operacional", "Eficiência operacional"),
      text: "Reduza tarefas repetitivas com fluxos de trabalho, pedidos, aprovações e comunicações.",
    },
    {
      title: v("Autonomia das equipas", "Autonomia das equipes"),
      text: v(
        "Promova o autosserviço dos colaboradores e a participação dos gestores nos processos de RH.",
        "Promova o autoatendimento dos colaboradores e a participação dos gestores nos processos de RH.",
      ),
    },
    {
      title: v("Planeamento financeiro", "Planejamento financeiro"),
      text: v(
        "Analise custos com pessoal e simule cenários remuneratórios e organizacionais antes de decidir.",
        "Analise custos com pessoal e simule cenários remuneratórios e organizacionais antes de decidir.",
      ),
    },
    {
      title: "Desenvolvimento de pessoas",
      text: v(
        "Apoie o acompanhamento de competências, objectivos, desempenho e necessidades de formação.",
        "Apoie o acompanhamento de competências, objetivos, desempenho e necessidades de formação.",
      ),
    },
    {
      title: "Governação e controlo",
      text: v(
        "Arquitectura orientada para perfis de acesso, isolamento multiempresa, histórico e rastreabilidade.",
        "Arquitetura orientada para perfis de acesso, isolamento multiempresa, histórico e rastreabilidade.",
      ),
    },
  ],
  featuresTitle: "Uma plataforma, vários domínios",
  featuresIntro: v(
    "O mesmo catálogo standard em todos os escalões. Filtre por domínio e abra cada cartão para ver o detalhe.",
    "O mesmo catálogo standard em todos os escalões. Filtre por domínio e abra cada cartão para ver o detalhe.",
  ),
  categories: [
    { id: "todos", label: "Todos" },
    { id: "pessoas", label: "Pessoas" },
    { id: "talentos", label: "Talentos" },
    { id: "experiencia", label: v("Experiência", "Experiência") },
    { id: "estrategia", label: v("Estratégia", "Estratégia") },
  ] as { id: HcmCategory | "todos"; label: Text }[],
  featureLabels: {
    details: "Ver detalhes",
    hide: "Ocultar detalhes",
    profiles: "Perfis",
    showing: "cartões apresentados",
  },
  features: [
    {
      id: "core-hr",
      category: "pessoas",
      title: "Core HR",
      summary: v(
        "Ficha individual, dados pessoais e profissionais, dependentes, estrutura organizacional e histórico.",
        "Ficha individual, dados pessoais e profissionais, dependentes, estrutura organizacional e histórico.",
      ),
      details: [
        v("Cadastro e histórico profissional", "Cadastro e histórico profissional"),
        "Estrutura organizacional",
        v("Importação e exportação standard", "Importação e exportação standard"),
        "Perfis e permissões",
      ],
      profiles: [rh, direccao],
    },
    {
      id: "tempos",
      category: "pessoas",
      title: v("Tempos e ausências", "Tempos e ausências"),
      summary: v(
        "Férias, ausências, horários, calendários, assiduidade e fluxos de aprovação.",
        "Férias, ausências, horários, calendários, assiduidade e fluxos de aprovação.",
      ),
      details: [
        v("Férias e ausências", "Férias e ausências"),
        v("Fluxos de aprovação", "Fluxos de aprovação"),
        v(
          "Smart Attendance — equipamentos e integração biométrica real não incluídos; dependem de homologação",
          "Smart Attendance — equipamentos e integração biométrica real não incluídos; dependem de homologação",
        ),
      ],
      profiles: [colaborador, gestor, rh],
    },
    {
      id: "remuneracoes",
      category: "pessoas",
      title: v("Remunerações e benefícios", "Remunerações e benefícios"),
      summary: v(
        "Componentes salariais, simulação remuneratória, benefícios e dependentes.",
        "Componentes salariais, simulação remuneratória, benefícios e dependentes.",
      ),
      details: [
        v("Gestão de benefícios", "Gestão de benefícios"),
        v(
          "Fiscalidade e processamento salarial localizado sujeitos a validação e condições próprias",
          "Tributação e processamento salarial localizado sujeitos a validação e condições próprias",
        ),
      ],
      profiles: [rh, direccao],
    },
    {
      id: "documentos",
      category: "pessoas",
      title: v("Gestão documental", "Gestão documental"),
      summary: v(
        "Organização de documentos pessoais e profissionais, validade e consulta autorizada.",
        "Organização de documentos pessoais e profissionais, validade e consulta autorizada.",
      ),
      details: [
        v(
          "Armazenamento incluído por escalão (5 a 50 GB)",
          "Armazenamento incluído por escalão (5 a 50 GB)",
        ),
        v("Consulta conforme permissões", "Consulta conforme permissões"),
      ],
      profiles: [colaborador, rh],
    },
    {
      id: "recrutamento",
      category: "talentos",
      title: v("Recrutamento e selecção", "Recrutamento e seleção"),
      summary: v(
        "Vagas, candidaturas, candidatos e acompanhamento das etapas de selecção.",
        "Vagas, candidaturas, candidatos e acompanhamento das etapas de seleção.",
      ),
      details: ["Onboarding", v("Ciclo profissional", "Ciclo profissional")],
      profiles: [gestor, rh],
    },
    {
      id: "desempenho",
      category: "talentos",
      title: "Desempenho e talentos",
      summary: v(
        "Objectivos, competências, avaliações e apoio ao desenvolvimento profissional.",
        "Objetivos, competências, avaliações e apoio ao desenvolvimento profissional.",
      ),
      details: [
        v("Avaliação de desempenho", "Avaliação de desempenho"),
        v("Gestão de competências", "Gestão de competências"),
        "Metas e KPIs",
        v("Análise de gaps", "Análise de gaps"),
      ],
      profiles: [colaborador, gestor, rh],
    },
    {
      id: "formacao",
      category: "talentos",
      title: v("Formação e carreira", "Formação e carreira"),
      summary: v(
        "Histórico formativo, necessidades de formação e planos de desenvolvimento.",
        "Histórico formativo, necessidades de formação e planos de desenvolvimento.",
      ),
      details: [
        v("Formação e desenvolvimento", "Formação e desenvolvimento"),
        v("Carreiras e sucessão", "Carreiras e sucessão"),
      ],
      profiles: [colaborador, gestor, rh],
    },
    {
      id: "portal-colaborador",
      category: "experiencia",
      title: "Portal do colaborador",
      summary: v(
        "Consulta de informação pessoal e profissional, pedidos, documentos, benefícios e comunicados, conforme permissões.",
        "Consulta de informação pessoal e profissional, pedidos, documentos, benefícios e comunicados, conforme permissões.",
      ),
      details: [v("Autosserviço", "Autoatendimento"), "Pedidos e consultas"],
      profiles: [colaborador],
    },
    {
      id: "portal-gestor",
      category: "experiencia",
      title: "Portal do gestor",
      summary: v(
        "Acompanhamento das equipas, pedidos, aprovações, indicadores e objectivos.",
        "Acompanhamento das equipes, pedidos, aprovações, indicadores e objetivos.",
      ),
      details: ["Aprovações", v("Indicadores da equipa", "Indicadores da equipe")],
      profiles: [gestor],
    },
    {
      id: "comunicacao",
      category: "experiencia",
      title: v("Comunicação interna", "Comunicação interna"),
      summary: v(
        "Comunicados, notícias, informações institucionais e notificações.",
        "Comunicados, notícias, informações institucionais e notificações.",
      ),
      details: [
        v("Comunicados e notícias", "Comunicados e notícias"),
        v("Notificações", "Notificações"),
      ],
      profiles: [colaborador, gestor, rh],
    },
    {
      id: "people-analytics",
      category: "estrategia",
      title: "People Analytics",
      summary: v(
        "Indicadores de efectivos, distribuição organizacional, desempenho e custos com pessoal.",
        "Indicadores de efetivos, distribuição organizacional, desempenho e custos com pessoal.",
      ),
      details: [
        "Report Studio avançado",
        "Indicadores executivos",
        v("Planeamento de efectivos", "Planejamento de efetivos"),
      ],
      profiles: [rh, direccao],
    },
    {
      id: "simulation-studio",
      category: "estrategia",
      title: "Simulation Studio",
      summary: v(
        "Simulação de alterações remuneratórias e organizacionais, projecção de custos e comparação de cenários.",
        "Simulação de alterações remuneratórias e organizacionais, projeção de custos e comparação de cenários.",
      ),
      details: [
        v("Comparação de cenários", "Comparação de cenários"),
        v("Projecção de custos", "Projeção de custos"),
      ],
      profiles: [rh, direccao],
    },
  ] satisfies HcmFeature[],
  profilesTitle: "Informação certa para cada perfil",
  profiles: [
    {
      title: colaborador,
      text: v(
        "Consulta de dados, pedidos, documentos e comunicados em autosserviço.",
        "Consulta de dados, pedidos, documentos e comunicados em autoatendimento.",
      ),
    },
    {
      title: gestor,
      text: v(
        "Aprovações, acompanhamento da equipa, indicadores e objectivos.",
        "Aprovações, acompanhamento da equipe, indicadores e objetivos.",
      ),
    },
    {
      title: rh,
      text: v(
        "Cadastro, estrutura, tempos, remunerações, talentos e relatórios.",
        "Cadastro, estrutura, tempos, remunerações, talentos e relatórios.",
      ),
    },
    {
      title: direccao,
      text: v(
        "People Analytics, indicadores executivos e simulação de cenários.",
        "People Analytics, indicadores executivos e simulação de cenários.",
      ),
    },
  ],
  devices: v(
    "Aplicação web. A experiência em computador, tablet e telemóvel é confirmada na demonstração, conforme a implementação.",
    "Aplicação web. A experiência em computador, tablet e celular é confirmada na demonstração, conforme a implementação.",
  ),
  gallery: {
    title: "Capturas do produto",
    empty: v(
      "As capturas reais do Kilvora HCM serão publicadas depois de seleccionadas e validadas a partir do ambiente homologado com dados fictícios.",
      "As capturas reais do Kilvora HCM serão publicadas depois de selecionadas e validadas a partir do ambiente homologado com dados fictícios.",
    ),
  },
  pricing: {
    title: v("Preçário por capacidade de colaboradores", "Preços por capacidade de colaboradores"),
    intro: v(
      "Nove escalões fixos com todos os módulos standard homologados incluídos; a dimensão da empresa determina a capacidade contratada, não o acesso às funcionalidades.",
      "Nove escalões fixos com todos os módulos standard homologados incluídos; o porte da empresa determina a capacidade contratada, não o acesso às funcionalidades.",
    ),
    hidden: v(
      "O preçário do Kilvora HCM é apresentado na proposta comercial. Solicite uma proposta ajustada à sua organização.",
      "Os preços do Kilvora HCM são apresentados na proposta comercial. Solicite uma proposta ajustada à sua organização.",
    ),
    markets: { ao: "Angola · Kz", br: "Brasil · R$" },
    cycles: { monthly: "Mensal", annual: v("Anual (−10% na base)", "Anual (−10% na base)") },
  },
  simulator: {
    title: "Simulador comercial",
    intro: v(
      "Estime o investimento conforme a capacidade e os serviços. Resultado indicativo, sem impostos; não constitui proposta.",
      "Estime o investimento conforme a capacidade e os serviços. Resultado indicativo, sem impostos; não constitui proposta.",
    ),
  },
  servicesTitle: v("Serviços, formação e SLA", "Serviços, treinamento e SLA"),
  steps: [
    {
      title: v("Diagnóstico", "Diagnóstico"),
      text: v(
        "Demonstração controlada, levantamento de necessidades e escolha de capacidade e serviços.",
        "Demonstração controlada, levantamento de necessidades e escolha de capacidade e serviços.",
      ),
    },
    {
      title: "Proposta",
      text: v(
        "Preços finais, impostos, SLA, privacidade e âmbito; aprovação e planeamento.",
        "Preços finais, impostos, SLA, privacidade e escopo; aprovação e planejamento.",
      ),
    },
    {
      title: v("Entrada em serviço", "Entrada em serviço"),
      text: v(
        "Configuração, migração, formação e aceitação. Produção apenas após homologação e autorização.",
        "Configuração, migração, treinamento e aceitação. Produção apenas após homologação e autorização.",
      ),
    },
  ],
};
