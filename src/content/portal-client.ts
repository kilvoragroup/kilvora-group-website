import type { TicketEventType, TicketStatus, TicketType } from "@/domain/portal/types";

import { type ContentStatus, type LocalizedText, v } from "./types";

/**
 * Textos da área autenticada do cliente (A3): pedidos, mensagens, histórico, cancelamento,
 * perfil e conta, em pt-AO e pt-BR (D10).
 *
 * Estado provisório (P7): sem revisão editorial; as páginas assinalam «Em validação».
 * As mensagens de erro da base vêm de `src/domain/portal/errors.ts` (fonte única).
 * A autoria das mensagens do staff é sempre «Equipa KILVORA» (D04).
 */

export const portalClientStatus: ContentStatus = "provisorio";

export const ticketStatusLabels: Readonly<Record<TicketStatus, LocalizedText>> = {
  recebido: v("Recebido", "Recebido"),
  em_analise: v("Em análise", "Em análise"),
  aguarda_cliente: v("A aguardar a sua resposta", "Aguardando sua resposta"),
  em_preparacao_proposta: v("Proposta em preparação", "Proposta em preparação"),
  proposta_enviada: v("Proposta enviada", "Proposta enviada"),
  aceite: v("Aceite", "Aceito"),
  recusado: v("Recusado", "Recusado"),
  cancelado: v("Cancelado", "Cancelado"),
  concluido: v("Concluído", "Concluído"),
};

export const ticketTypeLabels: Readonly<Record<TicketType, LocalizedText>> = {
  desenvolvimento_websites: v("Desenvolvimento de website", "Desenvolvimento de site"),
  solucoes_digitais: v("Soluções digitais", "Soluções digitais"),
  consultoria: v("Consultoria", "Consultoria"),
  gestao: v("Gestão", "Gestão"),
  formacao: v("Formação", "Treinamento"),
  comercio: v("Comércio", "Comércio"),
  demonstracao_core: v("Demonstração do Kilvora Core", "Demonstração do Kilvora Core"),
  acesso_demo: v("Acesso de demonstração", "Acesso de demonstração"),
  informacoes_hcm: v("Informações sobre o Kilvora HCM", "Informações sobre o Kilvora HCM"),
  pedido_generico: v("Outro pedido", "Outro pedido"),
};

/** Eventos visíveis ao cliente. `note_added` é sempre interno e nunca chega ao cliente (M3). */
export const ticketEventLabels: Readonly<Record<TicketEventType, LocalizedText>> = {
  created: v("Pedido registado", "Pedido registrado"),
  status_changed: v("Estado alterado", "Status alterado"),
  assigned: v("Pedido encaminhado", "Pedido encaminhado"),
  unassigned: v("Pedido reencaminhado", "Pedido reencaminhado"),
  reopened: v("Pedido reaberto", "Pedido reaberto"),
  message_added: v("Nova mensagem", "Nova mensagem"),
  note_added: v("Actualização interna", "Atualização interna"),
};

export const portalClient = {
  nav: {
    label: v("Área de cliente", "Área do cliente"),
    tickets: v("Os meus pedidos", "Meus pedidos"),
    newTicket: v("Novo pedido", "Novo pedido"),
    account: v("Perfil e conta", "Perfil e conta"),
    organization: v("Organização", "Organização"),
    services: v("Serviços", "Serviços"),
    documents: v("Documentos", "Documentos"),
    notifications: v("Notificações", "Notificações"),
    support: v("Suporte", "Suporte"),
    signOut: v("Terminar sessão", "Sair"),
  },
  /** UX-PREMIUM.R1 — conta interna nas entradas de MY KILVORA e do Partner Portal. */
  staffAccount: {
    eyebrow: v("Conta interna", "Conta interna"),
    title: v(
      "Esta área destina-se a clientes e parceiros",
      "Esta área é para clientes e parceiros",
    ),
    body: v(
      "Tem sessão iniciada com uma conta interna da KILVORA GROUP. O MY KILVORA e o Partner Portal só estão disponíveis para contas de cliente e para parceiros aprovados com verificação em dois passos.",
      "Você entrou com uma conta interna da KILVORA GROUP. O MY KILVORA e o Partner Portal só estão disponíveis para contas de cliente e para parceiros aprovados com verificação em duas etapas.",
    ),
    hint: v(
      "Para usar esta área, termine a sessão e entre com uma conta de cliente ou de parceiro.",
      "Para usar esta área, saia e entre com uma conta de cliente ou de parceiro.",
    ),
    console: v("Ir para a consola interna", "Ir para o console interno"),
  },
  home: {
    title: v("Os meus pedidos", "Meus pedidos"),
    intro: v(
      "Acompanhe os pedidos da sua conta e fale com a equipa KILVORA.",
      "Acompanhe os pedidos da sua conta e fale com a equipe KILVORA.",
    ),
    empty: v(
      "Ainda não tem pedidos. Crie o primeiro para falar connosco.",
      "Você ainda não tem pedidos. Crie o primeiro para falar com a gente.",
    ),
    reference: v("Referência", "Referência"),
    subject: v("Assunto", "Assunto"),
    type: v("Tipo", "Tipo"),
    status: v("Estado", "Status"),
    updated: v("Última actualização", "Última atualização"),
  },
  newTicket: {
    title: v("Novo pedido", "Novo pedido"),
    intro: v(
      "Descreva o que precisa. A equipa KILVORA analisa o pedido e responde nesta área.",
      "Descreva o que você precisa. A equipe KILVORA analisa o pedido e responde nesta área.",
    ),
    type: v("Tipo de pedido", "Tipo de pedido"),
    typePlaceholder: v("Escolha uma opção", "Escolha uma opção"),
    plan: v("Plano de website", "Plano de site"),
    planHint: v(
      "Opcional. Pode escolher um dos planos publicados ou deixar a definir com a equipa.",
      "Opcional. Você pode escolher um dos planos publicados ou deixar para definir com a equipe.",
    ),
    planUndecided: v("Ainda não sei / a definir", "Ainda não sei / a definir"),
    development: v("Desenvolvimento", "Desenvolvimento"),
    maintenance: v("Manutenção", "Manutenção"),
    perMonth: v("/mês", "/mês"),
    subject: v("Assunto", "Assunto"),
    subjectHint: v("Entre 3 e 160 caracteres.", "Entre 3 e 160 caracteres."),
    details: v("Descrição", "Descrição"),
    detailsHint: v(
      "Pelo menos 10 caracteres. Não inclua palavras-passe nem dados de pagamento.",
      "Pelo menos 10 caracteres. Não inclua senhas nem dados de pagamento.",
    ),
    submit: v("Enviar pedido", "Enviar pedido"),
    created: v(
      "Pedido registado. A equipa KILVORA vai analisá-lo.",
      "Pedido registrado. A equipe KILVORA vai analisá-lo.",
    ),
  },
  /** Bloco do plano escolhido, gravado no texto do pedido (fotografia dos valores aprovados). */
  planBlock: {
    plan: v("Plano pretendido", "Plano pretendido"),
    development: v(
      "Desenvolvimento (valor de referência)",
      "Desenvolvimento (valor de referência)",
    ),
    maintenance: v("Manutenção (valor de referência)", "Manutenção (valor de referência)"),
    perMonth: v("/mês", "/mês"),
    notice: v(
      "Valores de referência para Angola, em kwanzas (Kz), sujeitos a confirmação comercial. Não constituem cotação vinculativa.",
      "Valores de referência para Angola, em kwanzas (Kz), sujeitos a confirmação comercial. Não constituem cotação vinculativa.",
    ),
    details: v("Descrição do cliente", "Descrição do cliente"),
  },
  detail: {
    back: v("Voltar aos pedidos", "Voltar aos pedidos"),
    type: v("Tipo", "Tipo"),
    status: v("Estado", "Status"),
    created: v("Criado em", "Criado em"),
    closed: v("Encerrado em", "Encerrado em"),
    description: v("Descrição", "Descrição"),
    messages: v("Mensagens", "Mensagens"),
    noMessages: v("Ainda não há mensagens.", "Ainda não há mensagens."),
    you: v("Você", "Você"),
    team: v("Equipa KILVORA", "Equipe KILVORA"),
    messageLabel: v("Nova mensagem", "Nova mensagem"),
    messageHint: v("Entre 1 e 5000 caracteres.", "Entre 1 e 5000 caracteres."),
    send: v("Enviar mensagem", "Enviar mensagem"),
    sent: v("Mensagem enviada.", "Mensagem enviada."),
    closedNotice: v(
      "Este pedido está encerrado. Para um novo assunto, crie outro pedido.",
      "Este pedido está encerrado. Para um novo assunto, crie outro pedido.",
    ),
    history: v("Histórico", "Histórico"),
    reason: v("Motivo", "Motivo"),
    cancelTitle: v("Cancelar pedido", "Cancelar pedido"),
    cancelIntro: v(
      "O cancelamento encerra o pedido e não pode ser desfeito por si.",
      "O cancelamento encerra o pedido e não pode ser desfeito por você.",
    ),
    cancelReason: v("Motivo (opcional)", "Motivo (opcional)"),
    cancelSubmit: v("Cancelar pedido", "Cancelar pedido"),
    cancelled: v("Pedido cancelado.", "Pedido cancelado."),
  },
  account: {
    title: v("Perfil e conta", "Perfil e conta"),
    intro: v(
      "Actualize os seus dados de contacto e os dados da sua conta.",
      "Atualize seus dados de contato e os dados da sua conta.",
    ),
    profileTitle: v("Perfil", "Perfil"),
    fullName: v("Nome completo", "Nome completo"),
    phone: v("Telefone (opcional)", "Telefone (opcional)"),
    phoneHint: v("Por exemplo, +244 923 000 000.", "Por exemplo, +55 11 90000-0000."),
    locale: v("Variante de português", "Variante de português"),
    localeAO: v("Português de Angola", "Português de Angola"),
    localeBR: v("Português do Brasil", "Português do Brasil"),
    saveProfile: v("Guardar perfil", "Salvar perfil"),
    profileSaved: v("Perfil actualizado.", "Perfil atualizado."),
    accountTitle: v("Conta", "Conta"),
    accountName: v("Nome da conta", "Nome da conta"),
    country: v("País (código de 2 letras, opcional)", "País (código de 2 letras, opcional)"),
    countryHint: v("Por exemplo, AO ou BR.", "Por exemplo, AO ou BR."),
    sector: v("Sector de actividade (opcional)", "Setor de atividade (opcional)"),
    saveAccount: v("Guardar conta", "Salvar conta"),
    accountSaved: v("Conta actualizada.", "Conta atualizada."),
    notOwner: v(
      "Só o titular pode alterar os dados da conta.",
      "Só o titular pode alterar os dados da conta.",
    ),
    noAccount: v(
      "Não há nenhuma conta activa associada ao seu perfil.",
      "Não há nenhuma conta ativa associada ao seu perfil.",
    ),
  },
  fields: {
    required: v("Preencha este campo.", "Preencha este campo."),
    type: v("Escolha o tipo de pedido.", "Escolha o tipo de pedido."),
    plan: v("Escolha um plano válido, ou «a definir».", "Escolha um plano válido, ou «a definir»."),
    planNotAllowed: v(
      "Só os pedidos de website podem indicar um plano.",
      "Só os pedidos de site podem indicar um plano.",
    ),
    subject: v(
      "O assunto deve ter entre 3 e 160 caracteres.",
      "O assunto deve ter entre 3 e 160 caracteres.",
    ),
    details: v(
      "A descrição deve ter pelo menos 10 caracteres e caber no limite do pedido.",
      "A descrição deve ter pelo menos 10 caracteres e caber no limite do pedido.",
    ),
    body: v(
      "A mensagem deve ter entre 1 e 5000 caracteres.",
      "A mensagem deve ter entre 1 e 5000 caracteres.",
    ),
    reason: v(
      "O motivo pode ter no máximo 1000 caracteres.",
      "O motivo pode ter no máximo 1000 caracteres.",
    ),
    fullName: v(
      "O nome deve ter entre 1 e 120 caracteres.",
      "O nome deve ter entre 1 e 120 caracteres.",
    ),
    phone: v("Telefone inválido.", "Telefone inválido."),
    locale: v("Escolha uma variante.", "Escolha uma variante."),
    accountName: v(
      "O nome da conta deve ter entre 1 e 160 caracteres.",
      "O nome da conta deve ter entre 1 e 160 caracteres.",
    ),
    country: v(
      "Use o código de 2 letras do país (por exemplo, AO).",
      "Use o código de 2 letras do país (por exemplo, BR).",
    ),
    sector: v(
      "O sector deve ter no máximo 80 caracteres.",
      "O setor deve ter no máximo 80 caracteres.",
    ),
    // Consola interna (A4)
    toStatus: v("Escolha um novo estado permitido.", "Escolha um novo status permitido."),
    reasonRequired: v("Indique o motivo.", "Informe o motivo."),
    evidenceRef: v(
      "A referência da evidência pode ter no máximo 300 caracteres.",
      "A referência da evidência pode ter no máximo 300 caracteres.",
    ),
    evidenceRequired: v(
      "Indique a referência da evidência (por exemplo, o documento da proposta).",
      "Informe a referência da evidência (por exemplo, o documento da proposta).",
    ),
    // Administração (A5)
    operator: v("Escolha um operador válido.", "Escolha um operador válido."),
    role: v("Escolha um papel válido.", "Escolha uma função válida."),
    status: v("Escolha um estado válido.", "Escolha um status válido."),
    email: v("Indique um e-mail válido.", "Informe um e-mail válido."),
    userId: v(
      "Indique o identificador do utilizador (UUID).",
      "Informe o identificador do usuário (UUID).",
    ),
    confirm: v(
      "Confirme que o perfil foi suspenso e que compreende que a remoção é definitiva.",
      "Confirme que o perfil foi suspenso e que você entende que a remoção é definitiva.",
    ),
    provisioningId: v(
      "Indique o número do provisionamento.",
      "Informe o número do provisionamento.",
    ),
    totp: v(
      "Introduza o código de 6 algarismos da aplicação autenticadora.",
      "Digite o código de 6 dígitos do aplicativo autenticador.",
    ),
    // MY KILVORA (KG-G1)
    orgName: v(
      "O nome deve ter entre 2 e 160 caracteres.",
      "O nome deve ter entre 2 e 160 caracteres.",
    ),
    organization: v("Escolha uma das suas organizações.", "Escolha uma das suas organizações."),
    invitationId: v("Convite inválido.", "Convite inválido."),
    subscriptionId: v("Subscrição inválida.", "Assinatura inválida."),
    requestedTotal: v(
      "Indique um número inteiro superior à capacidade actual (até 100 000).",
      "Informe um número inteiro superior à capacidade atual (até 100 000).",
    ),
    justification: v(
      "A justificação deve ter entre 10 e 1000 caracteres.",
      "A justificativa deve ter entre 10 e 1000 caracteres.",
    ),
    teamCode: v(
      "Use 2–40 caracteres: minúsculas, números e hífenes, a começar por uma letra.",
      "Use 2–40 caracteres: minúsculas, números e hífens, começando com uma letra.",
    ),
    teamName: v(
      "O nome deve ter entre 2 e 80 caracteres.",
      "O nome deve ter entre 2 e 80 caracteres.",
    ),
    product: v("Escolha um produto.", "Escolha um produto."),
    teamId: v("Escolha uma equipa válida.", "Escolha uma equipe válida."),
    roleCode: v("Escolha um papel do catálogo.", "Escolha uma função do catálogo."),
    roleReason: v(
      "O motivo deve ter entre 3 e 300 caracteres.",
      "O motivo deve ter entre 3 e 300 caracteres.",
    ),
    assignmentId: v("Atribuição inválida.", "Atribuição inválida."),
    accountId: v("Escolha uma organização.", "Escolha uma organização."),
    serviceCode: v("Escolha um serviço do catálogo.", "Escolha um serviço do catálogo."),
    servicePlan: v(
      "O plano deve ter entre 1 e 80 caracteres.",
      "O plano deve ter entre 1 e 80 caracteres.",
    ),
    licensesTotal: v("Indique um total entre 0 e 100 000.", "Informe um total entre 0 e 100 000."),
    licensesUsed: v(
      "A ocupação deve estar entre 0 e o total.",
      "A ocupação deve estar entre 0 e o total.",
    ),
    subscriptionStatus: v("Escolha um estado.", "Escolha um status."),
    requestId: v("Pedido inválido.", "Pedido inválido."),
    decision: v("Escolha aprovar ou recusar.", "Escolha aprovar ou recusar."),
    decisionNote: v(
      "A nota pode ter no máximo 1000 caracteres.",
      "A nota pode ter no máximo 1000 caracteres.",
    ),
    documentTitle: v(
      "O título deve ter entre 3 e 160 caracteres.",
      "O título deve ter entre 3 e 160 caracteres.",
    ),
    category: v("Escolha uma categoria.", "Escolha uma categoria."),
    visibility: v("Escolha a visibilidade.", "Escolha a visibilidade."),
    documentId: v("Documento inválido.", "Documento inválido."),
    // Service Desk (KG-G2)
    supportKind: v("Escolha incidente ou solicitação.", "Escolha incidente ou solicitação."),
    supportCategory: v(
      "Escolha a categoria da solicitação (um incidente não tem categoria).",
      "Escolha a categoria da solicitação (um incidente não tem categoria).",
    ),
    supportDescription: v(
      "A descrição deve ter entre 10 e 5000 caracteres.",
      "A descrição deve ter entre 10 e 5000 caracteres.",
    ),
    impact: v("Escolha o impacto.", "Escolha o impacto."),
    urgency: v("Escolha a urgência.", "Escolha a urgência."),
    priority: v("Escolha P1, P2, P3, P4 ou a matriz.", "Escolha P1, P2, P3, P4 ou a matriz."),
    ticketId: v("Pedido inválido.", "Pedido inválido."),
    version: v(
      "Versão do pedido inválida. Actualize a página.",
      "Versão do pedido inválida. Atualize a página.",
    ),
    supportReason: v(
      "O motivo deve ter entre 3 e 1000 caracteres.",
      "O motivo deve ter entre 3 e 1000 caracteres.",
    ),
    solution: v(
      "A solução deve ter entre 10 e 5000 caracteres.",
      "A solução deve ter entre 10 e 5000 caracteres.",
    ),
    level: v(
      "Escolha um nível superior ao actual (até N4).",
      "Escolha um nível superior ao atual (até N4).",
    ),
    rating: v("Escolha uma avaliação de 1 a 5.", "Escolha uma avaliação de 1 a 5."),
    comment: v(
      "O comentário pode ter no máximo 1000 caracteres.",
      "O comentário pode ter no máximo 1000 caracteres.",
    ),
    slug: v(
      "Use 3–80 caracteres: minúsculas, números e hífenes, a começar por letra ou número.",
      "Use 3–80 caracteres: minúsculas, números e hífens, começando com letra ou número.",
    ),
    articleBody: v(
      "O conteúdo deve ter entre 20 e 20 000 caracteres.",
      "O conteúdo deve ter entre 20 e 20 000 caracteres.",
    ),
    calendar: v("Escolha um calendário.", "Escolha um calendário."),
    day: v("Indique uma data válida.", "Informe uma data válida."),
    holidayName: v(
      "A designação deve ter entre 3 e 80 caracteres.",
      "A designação deve ter entre 3 e 80 caracteres.",
    ),
    tier: v("Escolha o nível contratual.", "Escolha o nível contratual."),
    amount: v(
      "Indique um número inteiro entre 1 e 1000.",
      "Informe um número inteiro entre 1 e 1000.",
    ),
    unit: v("Escolha horas ou dias úteis.", "Escolha horas ou dias úteis."),
    policyNote: v(
      "A nota pode ter no máximo 500 caracteres.",
      "A nota pode ter no máximo 500 caracteres.",
    ),
    serviceCodeFormat: v(
      "Use 3–40 caracteres: minúsculas, números e «_», a começar por uma letra.",
      "Use 3–40 caracteres: minúsculas, números e «_», começando com uma letra.",
    ),
    serviceName: v(
      "O nome deve ter entre 3 e 120 caracteres.",
      "O nome deve ter entre 3 e 120 caracteres.",
    ),
    serviceDescription: v(
      "A descrição deve ter entre 3 e 500 caracteres.",
      "A descrição deve ter entre 3 e 500 caracteres.",
    ),
    parentId: v(
      "Indique o identificador do incidente principal.",
      "Informe o identificador do incidente principal.",
    ),
    assigneeId: v("Escolha um agente elegível.", "Escolha um agente elegível."),
    reviewNote: v(
      "Indique a nota de revisão (3–1000 caracteres) ao devolver o artigo.",
      "Informe a nota de revisão (3–1000 caracteres) ao devolver o artigo.",
    ),
    // Partner Portal (KG-G3)
    recordId: v("Registo inválido. Actualize a página.", "Registro inválido. Atualize a página."),
    partnerName: v(
      "O nome comercial deve ter entre 3 e 120 caracteres.",
      "O nome comercial deve ter entre 3 e 120 caracteres.",
    ),
    partnerCountry: v("Escolha Angola ou Brasil.", "Escolha Angola ou Brasil."),
    partnerSector: v(
      "O sector deve ter entre 2 e 80 caracteres.",
      "O setor deve ter entre 2 e 80 caracteres.",
    ),
    presentation: v(
      "A apresentação deve ter entre 10 e 1000 caracteres.",
      "A apresentação deve ter entre 10 e 1000 caracteres.",
    ),
    companyName: v(
      "O nome da empresa deve ter entre 2 e 160 caracteres, com letras ou algarismos.",
      "O nome da empresa deve ter entre 2 e 160 caracteres, com letras ou dígitos.",
    ),
    taxId: v(
      "O NIF deve ter entre 5 e 20 letras ou algarismos.",
      "O CNPJ/NIF deve ter entre 5 e 20 letras ou dígitos.",
    ),
    opportunityTitle: v(
      "O título deve ter entre 3 e 160 caracteres.",
      "O título deve ter entre 3 e 160 caracteres.",
    ),
    amountValue: v(
      "Indique um valor positivo com até 2 casas decimais.",
      "Informe um valor positivo com até 2 casas decimais.",
    ),
    stage: v("Escolha uma fase permitida.", "Escolha uma fase permitida."),
    lineQuantity: v(
      "Indique uma quantidade entre 0 e 100 000 (0 remove a linha).",
      "Informe uma quantidade entre 0 e 100 000 (0 remove a linha).",
    ),
    partnerStatus: v(
      "Escolha suspender, reactivar ou cessar.",
      "Escolha suspender, reativar ou encerrar.",
    ),
    agreementKind: v("Escolha NDA ou contrato.", "Escolha NDA ou contrato."),
    versionLabel: v(
      "Use até 20 caracteres: letras, algarismos, «.», «_» ou «-».",
      "Use até 20 caracteres: letras, dígitos, «.», «_» ou «-».",
    ),
    agreementReference: v(
      "A referência deve ter entre 3 e 80 caracteres.",
      "A referência deve ter entre 3 e 80 caracteres.",
    ),
    validUntil: v(
      "O fim da vigência tem de ser igual ou posterior ao início.",
      "O fim da vigência deve ser igual ou posterior ao início.",
    ),
    signature: v(
      "Confirme que verificou a assinatura antes de aprovar.",
      "Confirme que verificou a assinatura antes de aprovar.",
    ),
    conflictDecision: v(
      "Escolha manter o detentor ou transferir.",
      "Escolha manter o detentor ou transferir.",
    ),
    currency: v("Escolha a moeda.", "Escolha a moeda."),
    unitPrice: v(
      "Indique um preço positivo com até 2 casas decimais.",
      "Informe um preço positivo com até 2 casas decimais.",
    ),
    // Integração comercial HCM (WC.INT-HCM)
    demoCountry: v("Escolha Angola ou Brasil.", "Escolha Angola ou Brasil."),
    employees: v(
      "Indique o número de colaboradores activos (1 a 100 000).",
      "Informe o número de colaboradores ativos (1 a 100 000).",
    ),
    demoPeriod: v("Escolha um período preferido.", "Escolha um período preferido."),
    preferredDate: v(
      "Indique uma data a partir de hoje (até 180 dias), ou deixe em branco.",
      "Informe uma data a partir de hoje (até 180 dias), ou deixe em branco.",
    ),
    commercialMessage: v(
      "A mensagem deve ter entre 10 e 2000 caracteres.",
      "A mensagem deve ter entre 10 e 2000 caracteres.",
    ),
    simulation: v(
      "A simulação não é válida para pedido de proposta. Refaça-a no simulador.",
      "A simulação não é válida para pedido de proposta. Refaça-a no simulador.",
    ),
    demoTarget: v("Escolha uma acção permitida.", "Escolha uma ação permitida."),
    scheduledAt: v(
      "Indique a data e hora (futuras, até 180 dias).",
      "Informe a data e hora (futuras, até 180 dias).",
    ),
    demoNote: v(
      "A nota deve ter entre 3 e 500 caracteres.",
      "A nota deve ter entre 3 e 500 caracteres.",
    ),
  },
} as const;

export type PortalFieldKey = keyof typeof portalClient.fields;
