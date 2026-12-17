import { type LocalizedText, v } from "./types";

/**
 * Textos do Partner Portal avançado (KG-B05: PP05–PP07) e do MFA obrigatório dos parceiros
 * (R-G3-05). pt-AO e pt-BR. Estado provisório (DP-G3-71…100 aprovadas; textos originais por
 * fornecer): as páginas mantêm o aviso «Em validação» do Partner Portal.
 * Comissões DEMONSTRATIVAS: nunca constituem dívida reconhecida nem dão lugar a pagamentos.
 */

type Labels = Readonly<Record<string, LocalizedText>>;

export const pbProductLabels = {
  hcm: v("Kilvora HCM", "Kilvora HCM"),
  core: v("Kilvora Core", "Kilvora Core"),
  pos: v("Kilvora POS", "Kilvora POS"),
  websites: v("Websites", "Sites"),
  servicos: v("Serviços", "Serviços"),
} satisfies Labels;

export const pbCommissionStatusLabels = {
  por_apurar: v(
    "Por apurar — não constitui dívida reconhecida",
    "A apurar — não constitui dívida reconhecida",
  ),
  apurada: v("Apurada (demonstrativa)", "Apurada (demonstrativa)"),
  aprovada: v("Aprovada (demonstrativa)", "Aprovada (demonstrativa)"),
  anulada: v("Anulada", "Anulada"),
} satisfies Labels;

export const pbRuleSetStatusLabels = {
  rascunho: v("Rascunho", "Rascunho"),
  aprovada: v("Em vigor", "Em vigor"),
  substituida: v("Substituída", "Substituída"),
} satisfies Labels;

export const pbMaterialKindLabels = {
  material: v("Material", "Material"),
  curso: v("Curso", "Curso"),
} satisfies Labels;

export const pbAudienceLabels = {
  todos: v("Todos os parceiros activos", "Todos os parceiros ativos"),
  com_contrato: v("Só parceiros com contrato vigente", "Só parceiros com contrato vigente"),
} satisfies Labels;

export const pbMaterialStatusLabels = {
  rascunho: v("Rascunho", "Rascunho"),
  aprovado: v("Publicado", "Publicado"),
  retirado: v("Retirado", "Retirado"),
} satisfies Labels;

export const pbTrainingStatusLabels = {
  em_curso: v("Em curso", "Em andamento"),
  concluido: v("Concluído", "Concluído"),
} satisfies Labels;

export const pbDemoStatusLabels = {
  pedido: v("Pedido", "Solicitado"),
  agendado: v("Agendado", "Agendado"),
  recusado: v("Recusado", "Recusado"),
  cancelado: v("Cancelado", "Cancelado"),
  realizado: v("Realizado", "Realizado"),
} satisfies Labels;

export const pbRecoveryStatusLabels = {
  pedido: v("Pedido", "Solicitado"),
  aprovado: v("Aprovado — a executar", "Aprovado — a executar"),
  recusado: v("Recusado", "Recusado"),
  executado: v("Executado", "Executado"),
  cancelado: v("Cancelado", "Cancelado"),
} satisfies Labels;

export const pbRecoveryOriginLabels = {
  pedido: v("Pedido do parceiro", "Solicitação do parceiro"),
  revogacao: v("Revogação pela KILVORA", "Revogação pela KILVORA"),
} satisfies Labels;

export const partnerB05 = {
  nav: {
    commissions: v("Comissões", "Comissões"),
    library: v("Biblioteca e formação", "Biblioteca e treinamento"),
    demos: v("Demonstrações", "Demonstrações"),
    support: v("Suporte", "Suporte"),
    mfa: v("Segurança (MFA)", "Segurança (MFA)"),
  },
  common: {
    reasonHint: v("Entre 3 e 500 caracteres.", "Entre 3 e 500 caracteres."),
    version: v("Versão", "Versão"),
    when: v("Data", "Data"),
    partner: v("Parceiro", "Parceiro"),
    open: v("Abrir", "Abrir"),
    synthetic: v("Sintético", "Sintético"),
    active: v("Activo", "Ativo"),
    inactive: v("Inactivo", "Inativo"),
    yes: v("Sim", "Sim"),
    no: v("Não", "Não"),
  },
  mfa: {
    title: v("Verificação em dois passos", "Verificação em duas etapas"),
    intro: v(
      "O acesso comercial do parceiro exige um código TOTP de uma aplicação autenticadora.",
      "O acesso comercial do parceiro exige um código TOTP de um aplicativo autenticador.",
    ),
    enrollTitle: v("Activar a aplicação autenticadora", "Ativar o aplicativo autenticador"),
    enrollIntro: v(
      "Leia o código QR com a aplicação autenticadora ou introduza a chave manualmente e confirme com o primeiro código.",
      "Leia o QR code com o aplicativo autenticador ou digite a chave manualmente e confirme com o primeiro código.",
    ),
    start: v("Gerar código QR", "Gerar QR code"),
    secret: v("Chave", "Chave"),
    qrAlt: v("Código QR para a aplicação autenticadora", "QR code para o aplicativo autenticador"),
    verifyTitle: v("Introduza o código de 6 dígitos", "Digite o código de 6 dígitos"),
    code: v("Código", "Código"),
    verify: v("Verificar", "Verificar"),
    unavailable: v(
      "A verificação não está disponível. Tente mais tarde.",
      "A verificação não está disponível. Tente mais tarde.",
    ),
    failed: v("Código inválido ou expirado.", "Código inválido ou expirado."),
    verified: v(
      "Sessão verificada com TOTP. O acesso comercial está disponível.",
      "Sessão verificada com TOTP. O acesso comercial está disponível.",
    ),
    notEntitled: v(
      "A verificação em dois passos aplica-se a parceiros activos.",
      "A verificação em duas etapas se aplica a parceiros ativos.",
    ),
    recoveryTitle: v("Perdeu o dispositivo?", "Perdeu o dispositivo?"),
    recoveryIntro: v(
      "Peça a reposição do MFA. A KILVORA analisa o pedido e, se o aprovar, remove o factor actual; depois volta a inscrever-se aqui.",
      "Solicite a redefinição do MFA. A KILVORA analisa a solicitação e, se aprovar, remove o fator atual; depois você se inscreve novamente aqui.",
    ),
    recoveryReason: v("Motivo do pedido", "Motivo da solicitação"),
    recoverySubmit: v("Pedir reposição do MFA", "Solicitar redefinição do MFA"),
    recoverySent: v("Pedido de reposição registado.", "Solicitação de redefinição registrada."),
    recoveryOpen: v("Pedido de reposição em curso", "Solicitação de redefinição em andamento"),
  },
  commissions: {
    title: v("Comissões", "Comissões"),
    intro: v(
      "Cálculo demonstrativo sobre o valor líquido elegível das propostas aprovadas, segundo as regras versionadas KILVORA.",
      "Cálculo demonstrativo sobre o valor líquido elegível das propostas aprovadas, segundo as regras versionadas KILVORA.",
    ),
    disclaimer: v(
      "Valores demonstrativos: não constituem dívida reconhecida, não dão lugar a pagamento e podem ser anulados.",
      "Valores demonstrativos: não constituem dívida reconhecida, não geram pagamento e podem ser anulados.",
    ),
    proposal: v("Proposta", "Proposta"),
    netEligible: v("Valor líquido elegível", "Valor líquido elegível"),
    amount: v("Comissão demonstrativa", "Comissão demonstrativa"),
    voidReason: v("Motivo da anulação", "Motivo da anulação"),
    termsTitle: v("Condições de comissão em vigor", "Condições de comissão vigentes"),
    termsConfidential: v(
      "Informação comercial reservada, disponível só para parceiros aprovados com contrato válido. Não divulgue.",
      "Informação comercial reservada, disponível apenas para parceiros aprovados com contrato válido. Não divulgue.",
    ),
    termsContractRequired: v(
      "As condições de comissão ficam disponíveis depois de o seu contrato de parceria estar válido.",
      "As condições de comissão ficam disponíveis depois que o seu contrato de parceria estiver válido.",
    ),
    termsNone: v("Ainda não há condições aprovadas.", "Ainda não há condições aprovadas."),
    termsVersion: v("Versão", "Versão"),
    termsScope: v("Âmbito", "Escopo"),
    termsGeneric: v("Geral", "Geral"),
    termsTierMin: v("A partir de", "A partir de"),
    termsRate: v("Taxa", "Taxa"),
  },
  library: {
    title: v("Biblioteca e formação", "Biblioteca e treinamento"),
    intro: v(
      "Materiais externos aprovados pela KILVORA e cursos com avaliação básica. Sem certificação oficial.",
      "Materiais externos aprovados pela KILVORA e cursos com avaliação básica. Sem certificação oficial.",
    ),
    external: v(
      "As ligações abrem fora do portal, num separador novo. Não há ficheiros alojados no portal.",
      "Os links abrem fora do portal, em uma nova aba. Não há arquivos hospedados no portal.",
    ),
    allProducts: v("Todos os produtos", "Todos os produtos"),
    filter: v("Filtrar", "Filtrar"),
    product: v("Produto", "Produto"),
    openLink: v("Abrir ligação externa", "Abrir link externo"),
    openCourse: v("Abrir curso", "Abrir curso"),
    progress: v("Progresso", "Progresso"),
    bestScore: v("Melhor resultado", "Melhor resultado"),
    passPct: v("Nota mínima", "Nota mínima"),
    noCertification: v(
      "A conclusão regista o progresso interno; não é uma certificação oficial.",
      "A conclusão registra o progresso interno; não é uma certificação oficial.",
    ),
  },
  course: {
    start: v("Iniciar curso", "Iniciar curso"),
    started: v("Curso iniciado.", "Curso iniciado."),
    quiz: v("Avaliação", "Avaliação"),
    question: v("Pergunta", "Pergunta"),
    submit: v("Submeter respostas", "Enviar respostas"),
    submitted: v("Respostas registadas.", "Respostas registradas."),
    passed: v("Aprovado: curso concluído.", "Aprovado: curso concluído."),
    failed: v(
      "Não atingiu a nota mínima. Pode repetir a avaliação.",
      "Você não atingiu a nota mínima. Pode repetir a avaliação.",
    ),
    attempts: v("Tentativas", "Tentativas"),
    lastScore: v("Último resultado", "Último resultado"),
  },
  demos: {
    title: v("Demonstrações", "Demonstrações"),
    intro: v(
      "Peça uma demonstração; a KILVORA agenda-a num ambiente sintético autorizado (sem dados reais).",
      "Solicite uma demonstração; a KILVORA agenda em um ambiente sintético autorizado (sem dados reais).",
    ),
    newTitle: v("Pedir demonstração", "Solicitar demonstração"),
    product: v("Produto", "Produto"),
    opportunity: v("Oportunidade (opcional)", "Oportunidade (opcional)"),
    noOpportunity: v("Sem oportunidade associada", "Sem oportunidade associada"),
    preferredAt: v("Data e hora preferidas (UTC)", "Data e hora preferidas (UTC)"),
    notes: v("Notas (opcional)", "Observações (opcional)"),
    submit: v("Pedir demonstração", "Solicitar demonstração"),
    sent: v("Pedido de demonstração registado.", "Solicitação de demonstração registrada."),
    scheduledAt: v("Agendada para", "Agendada para"),
    environment: v("Ambiente sintético", "Ambiente sintético"),
    cancel: v("Cancelar demonstração", "Cancelar demonstração"),
    cancelled: v("Demonstração cancelada.", "Demonstração cancelada."),
  },
  support: {
    title: v("Suporte ao parceiro", "Suporte ao parceiro"),
    intro: v(
      "Pedidos no KILVORA SERVICE DESK, abertos na organização de que é titular. Cada parceiro vê só os seus pedidos.",
      "Chamados no KILVORA SERVICE DESK, abertos na organização da qual você é titular. Cada parceiro vê só os seus chamados.",
    ),
    newTitle: v("Novo pedido de suporte", "Novo chamado de suporte"),
    submit: v("Abrir pedido", "Abrir chamado"),
    sent: v("Pedido de suporte aberto.", "Chamado de suporte aberto."),
    mine: v("Os meus pedidos", "Meus chamados"),
    followUp: v(
      "Acompanhe a conversa na área de cliente (Suporte).",
      "Acompanhe a conversa na área do cliente (Suporte).",
    ),
  },
  admin: {
    nav: {
      commissions: v("Comissões", "Comissões"),
      library: v("Biblioteca", "Biblioteca"),
      demos: v("Demonstrações", "Demonstrações"),
      mfa: v("MFA de parceiros", "MFA de parceiros"),
    },
    commissions: {
      title: v("Regras e comissões de parceiros", "Regras e comissões de parceiros"),
      intro: v(
        "Regras versionadas por moeda (AOA e BRL independentes), por produto, serviço e escalão. Quem prepara não aprova.",
        "Regras versionadas por moeda (AOA e BRL independentes), por produto, serviço e faixa. Quem prepara não aprova.",
      ),
      noRealValues: v(
        "Sem preçário nem regras reais: só valores fictícios até aprovação comercial.",
        "Sem tabela de preços nem regras reais: só valores fictícios até aprovação comercial.",
      ),
      ruleSets: v("Conjuntos de regras", "Conjuntos de regras"),
      newRuleSet: v("Novo rascunho", "Novo rascunho"),
      notes: v("Notas (opcional)", "Observações (opcional)"),
      create: v("Criar rascunho", "Criar rascunho"),
      created: v("Rascunho criado.", "Rascunho criado."),
      lines: v("Regras", "Regras"),
      scope: v("Âmbito", "Escopo"),
      generic: v("Genérica", "Genérica"),
      serviceCode: v("Serviço (código, opcional)", "Serviço (código, opcional)"),
      productOptional: v("Produto (opcional)", "Produto (opcional)"),
      tierMin: v("Escalão mínimo (valor líquido)", "Faixa mínima (valor líquido)"),
      ratePct: v("Taxa (%)", "Taxa (%)"),
      addLine: v("Acrescentar regra", "Adicionar regra"),
      lineAdded: v("Regra acrescentada.", "Regra adicionada."),
      removeLine: v("Remover", "Remover"),
      lineRemoved: v("Regra removida.", "Regra removida."),
      approve: v("Aprovar conjunto", "Aprovar conjunto"),
      approved: v("Conjunto aprovado e em vigor.", "Conjunto aprovado e em vigor."),
      preparedBySelf: v(
        "Preparado por si: a aprovação cabe a outra pessoa.",
        "Preparado por você: a aprovação cabe a outra pessoa.",
      ),
      commissions: v("Comissões", "Comissões"),
      calculate: v("Apurar", "Apurar"),
      calculated: v("Comissão apurada.", "Comissão apurada."),
      approveCommission: v("Aprovar", "Aprovar"),
      commissionApproved: v("Comissão aprovada.", "Comissão aprovada."),
      void: v("Anular", "Anular"),
      voided: v("Comissão anulada.", "Comissão anulada."),
      ruleVersion: v("Regras v.", "Regras v."),
    },
    library: {
      title: v("Biblioteca e formação de parceiros", "Biblioteca e treinamento de parceiros"),
      intro: v(
        "Só ligações https externas (sem Storage). Quem prepara não publica; os cursos precisam de perguntas.",
        "Só links https externos (sem Storage). Quem prepara não publica; os cursos precisam de perguntas.",
      ),
      newTitle: v("Novo material ou curso", "Novo material ou curso"),
      kind: v("Tipo", "Tipo"),
      titleField: v("Título", "Título"),
      summary: v("Resumo", "Resumo"),
      url: v("Ligação externa (https)", "Link externo (https)"),
      products: v("Produtos (nenhum = todos)", "Produtos (nenhum = todos)"),
      audience: v("Perfil", "Perfil"),
      passPct: v("Nota mínima (cursos, %)", "Nota mínima (cursos, %)"),
      create: v("Criar rascunho", "Criar rascunho"),
      created: v("Rascunho criado.", "Rascunho criado."),
      questions: v("Perguntas", "Perguntas"),
      prompt: v("Pergunta", "Pergunta"),
      options: v("Opções (uma por linha, 2 a 6)", "Opções (uma por linha, 2 a 6)"),
      correct: v("Número da opção correcta", "Número da opção correta"),
      addQuestion: v("Acrescentar pergunta", "Adicionar pergunta"),
      questionAdded: v("Pergunta acrescentada.", "Pergunta adicionada."),
      approve: v("Publicar", "Publicar"),
      approved: v("Publicado.", "Publicado."),
      retire: v("Retirar", "Retirar"),
      retired: v("Retirado.", "Retirado."),
      completions: v("Conclusões", "Conclusões"),
    },
    demos: {
      title: v("Demonstrações de parceiros", "Demonstrações de parceiros"),
      intro: v(
        "Agendamento controlado apenas em ambientes sintéticos autorizados pela administração.",
        "Agendamento controlado apenas em ambientes sintéticos autorizados pela administração.",
      ),
      envs: v("Ambientes sintéticos autorizados", "Ambientes sintéticos autorizados"),
      envCode: v("Código", "Código"),
      envName: v("Nome", "Nome"),
      envUrl: v("Ligação (https)", "Link (https)"),
      envActive: v("Activo", "Ativo"),
      saveEnv: v("Guardar ambiente", "Salvar ambiente"),
      envSaved: v("Ambiente guardado.", "Ambiente salvo."),
      adminOnly: v(
        "Só a administração (com MFA) autoriza ambientes.",
        "Só a administração (com MFA) autoriza ambientes.",
      ),
      requests: v("Pedidos", "Solicitações"),
      environment: v("Ambiente", "Ambiente"),
      scheduledAt: v("Data e hora (UTC)", "Data e hora (UTC)"),
      schedule: v("Agendar", "Agendar"),
      scheduled: v("Demonstração agendada.", "Demonstração agendada."),
      refuse: v("Recusar", "Recusar"),
      refused: v("Demonstração recusada.", "Demonstração recusada."),
      complete: v("Marcar como realizada", "Marcar como realizada"),
      completed: v("Demonstração realizada.", "Demonstração realizada."),
    },
    mfa: {
      title: v("MFA de parceiros", "MFA de parceiros"),
      intro: v(
        "Pedidos de reposição e revogações. A remoção do factor é executada pela ferramenta operacional (Auth Admin) e só depois concluída aqui.",
        "Solicitações de redefinição e revogações. A remoção do fator é executada pela ferramenta operacional (Auth Admin) e só depois concluída aqui.",
      ),
      decision: v("Decisão", "Decisão"),
      approve: v("Aprovar", "Aprovar"),
      refuse: v("Recusar", "Recusar"),
      decide: v("Registar decisão", "Registrar decisão"),
      decided: v("Decisão registada.", "Decisão registrada."),
      revokeTitle: v("Revogar o MFA de um parceiro", "Revogar o MFA de um parceiro"),
      partnerId: v("Identificador do parceiro", "Identificador do parceiro"),
      revoke: v("Revogar MFA", "Revogar MFA"),
      revoked: v(
        "Revogação registada; executar a remoção do factor pela ferramenta operacional.",
        "Revogação registrada; executar a remoção do fator pela ferramenta operacional.",
      ),
      pendingExecution: v(
        "Aprovado: aguarda execução pela ferramenta operacional.",
        "Aprovado: aguarda execução pela ferramenta operacional.",
      ),
    },
  },
} as const;
