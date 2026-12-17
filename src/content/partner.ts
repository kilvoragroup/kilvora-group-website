import { type ContentStatus, type LocalizedText, v } from "./types";

/**
 * Textos do KILVORA PARTNER PORTAL (KG-G3, KG-B04: PP01–PP04 e PP08) e da gestão comercial de
 * parceiros na consola interna. pt-AO e pt-BR. Estado provisório: as decisões DP-G3-01…25 estão
 * aprovadas mas os textos originais ainda não foram fornecidos; as páginas assinalam
 * «Em validação». Documentos (NDA, contratos) só como METADADOS: anexos bloqueados.
 */

export const partnerStatus: ContentStatus = "provisorio";

export const partnerBrand = "KILVORA PARTNER PORTAL";

type Labels = Readonly<Record<string, LocalizedText>>;

export const ptPartnerStatusLabels = {
  pendente: v("Candidatura em análise", "Candidatura em análise"),
  activo: v("Activo", "Ativo"),
  recusado: v("Recusado", "Recusado"),
  suspenso: v("Suspenso", "Suspenso"),
  cessado: v("Cessado", "Encerrado"),
} satisfies Labels;

export const ptStageLabels = {
  identificada: v("Identificada", "Identificada"),
  qualificada: v("Qualificada", "Qualificada"),
  em_negociacao: v("Em negociação", "Em negociação"),
  ganha: v("Ganha", "Ganha"),
  perdida: v("Perdida", "Perdida"),
  cancelada: v("Cancelada", "Cancelada"),
} satisfies Labels;

export const ptProposalStatusLabels = {
  rascunho: v("Rascunho", "Rascunho"),
  submetida: v("Submetida para aprovação", "Enviada para aprovação"),
  aprovada: v("Aprovada", "Aprovada"),
  recusada: v("Recusada", "Recusada"),
  cancelada: v("Cancelada", "Cancelada"),
} satisfies Labels;

export const ptAgreementKindLabels = {
  nda: v("Acordo de confidencialidade (NDA)", "Acordo de confidencialidade (NDA)"),
  contrato: v("Contrato de parceria", "Contrato de parceria"),
} satisfies Labels;

export const ptAgreementStatusLabels = {
  registado: v("Registado (aguarda decisão)", "Registrado (aguardando decisão)"),
  aprovado: v("Aprovado", "Aprovado"),
  recusado: v("Recusado", "Recusado"),
  substituido: v("Substituído", "Substituído"),
  revogado: v("Revogado", "Revogado"),
} satisfies Labels;

export const ptConflictStatusLabels = {
  aberto: v("Em análise", "Em análise"),
  mantido: v("Mantido com o detentor", "Mantido com o detentor"),
  transferido: v("Transferido", "Transferido"),
  anulado: v("Anulado", "Anulado"),
} satisfies Labels;

export const ptProspectStatusLabels = {
  activo: v("Na carteira", "Na carteira"),
  libertado: v("Libertado", "Liberado"),
} satisfies Labels;

export const ptCountryLabels = {
  AO: v("Angola", "Angola"),
  BR: v("Brasil", "Brasil"),
} satisfies Labels;

export const ptEventLabels = {
  partner_applied: v("Candidatura submetida", "Candidatura enviada"),
  partner_reapplied: v("Nova candidatura submetida", "Nova candidatura enviada"),
  partner_approved: v("Parceiro aprovado", "Parceiro aprovado"),
  partner_refused: v("Candidatura recusada", "Candidatura recusada"),
  partner_suspended: v("Parceiro suspenso", "Parceiro suspenso"),
  partner_reactivated: v("Parceiro reactivado", "Parceiro reativado"),
  partner_ceased: v("Parceria cessada", "Parceria encerrada"),
  agreement_registered: v("Documento registado", "Documento registrado"),
  agreement_approved: v("Documento aprovado", "Documento aprovado"),
  agreement_refused: v("Documento recusado", "Documento recusado"),
  agreement_revoked: v("Documento revogado", "Documento revogado"),
  prospect_registered: v("Prospecto registado", "Prospect registrado"),
  prospect_assigned: v("Prospecto atribuído", "Prospect atribuído"),
  prospect_transferred_in: v(
    "Prospecto recebido por transferência",
    "Prospect recebido por transferência",
  ),
  prospect_transferred_out: v(
    "Prospecto transferido para outra carteira",
    "Prospect transferido para outra carteira",
  ),
  conflict_opened: v("Conflito de carteira aberto", "Conflito de carteira aberto"),
  conflict_resolved: v("Conflito decidido", "Conflito decidido"),
  opportunity_created: v("Oportunidade criada", "Oportunidade criada"),
  opportunity_stage: v("Fase alterada", "Fase alterada"),
  opportunity_cancelled: v("Oportunidade cancelada", "Oportunidade cancelada"),
  proposal_created: v("Proposta criada", "Proposta criada"),
  proposal_submitted: v("Proposta submetida", "Proposta enviada"),
  proposal_approved: v("Proposta aprovada", "Proposta aprovada"),
  proposal_refused: v("Proposta recusada", "Proposta recusada"),
  proposal_cancelled: v("Proposta cancelada", "Proposta cancelada"),
  // KG-B05 (M8) e R-G3-05
  commission_calculated: v("Comissão apurada", "Comissão apurada"),
  commission_approved: v("Comissão aprovada", "Comissão aprovada"),
  commission_voided: v("Comissão anulada", "Comissão anulada"),
  training_started: v("Formação iniciada", "Treinamento iniciado"),
  training_completed: v("Formação concluída", "Treinamento concluído"),
  demo_requested: v("Demonstração pedida", "Demonstração solicitada"),
  demo_scheduled: v("Demonstração agendada", "Demonstração agendada"),
  demo_refused: v("Demonstração recusada", "Demonstração recusada"),
  demo_cancelled: v("Demonstração cancelada", "Demonstração cancelada"),
  demo_completed: v("Demonstração realizada", "Demonstração realizada"),
  support_opened: v("Pedido de suporte aberto", "Chamado de suporte aberto"),
  mfa_recovery_requested: v("Reposição do MFA pedida", "Redefinição do MFA solicitada"),
  mfa_recovery_decided: v("Reposição do MFA decidida", "Redefinição do MFA decidida"),
  mfa_recovery_executed: v("MFA reposto", "MFA redefinido"),
  mfa_revoked: v("MFA revogado pela KILVORA", "MFA revogado pela KILVORA"),
} satisfies Labels;

export const ptActorLabels = {
  parceiro: v("Parceiro", "Parceiro"),
  comercial: v("Equipa comercial KILVORA", "Equipe comercial KILVORA"),
} satisfies Labels;

export const partner = {
  common: {
    inValidation: v(
      "Decisões DP-G3 aprovadas; textos finais por fornecer. Em validação.",
      "Decisões DP-G3 aprovadas; textos finais a fornecer. Em validação.",
    ),
    attachmentsBlocked: v(
      "Os documentos são registados só como metadados (versão, referência e vigência). O envio de ficheiros está bloqueado até validação de segurança.",
      "Os documentos são registrados só como metadados (versão, referência e vigência). O envio de arquivos está bloqueado até validação de segurança.",
    ),
    officialPrices: v(
      "Os preços vêm sempre do preçário oficial publicado pela KILVORA e não podem ser alterados pelo parceiro.",
      "Os preços vêm sempre da tabela oficial publicada pela KILVORA e não podem ser alterados pelo parceiro.",
    ),
    reference: v("Referência", "Referência"),
    status: v("Estado", "Status"),
    stage: v("Fase", "Fase"),
    product: v("Produto", "Produto"),
    company: v("Empresa", "Empresa"),
    country: v("País", "País"),
    taxId: v("NIF", "CNPJ/NIF"),
    title: v("Título", "Título"),
    value: v("Valor estimado", "Valor estimado"),
    total: v("Total", "Total"),
    currency: v("Moeda", "Moeda"),
    updated: v("Actualizado", "Atualizado"),
    created: v("Criado", "Criado"),
    reason: v("Motivo", "Motivo"),
    reasonHint: v("Entre 3 e 1000 caracteres.", "Entre 3 e 1000 caracteres."),
    reasonOptional: v("Nota (opcional)", "Nota (opcional)"),
    none: v("Sem registos.", "Sem registros."),
    history: v("Histórico", "Histórico"),
    actor: v("Autor", "Autor"),
    sending: v("A enviar…", "Enviando…"),
    open: v("Abrir", "Abrir"),
    service: v("Serviço", "Serviço"),
    quantity: v("Quantidade", "Quantidade"),
    unitPrice: v("Preço unitário", "Preço unitário"),
    lineTotal: v("Subtotal", "Subtotal"),
    priceOutdated: v(
      "O preçário mudou desde que esta linha foi criada: actualize a quantidade para aplicar o preço em vigor.",
      "A tabela de preços mudou desde que esta linha foi criada: atualize a quantidade para aplicar o preço vigente.",
    ),
    decision: v("Decisão", "Decisão"),
    approve: v("Aprovar", "Aprovar"),
    refuse: v("Recusar", "Recusar"),
    inForce: v("Vigente", "Vigente"),
    notInForce: v("Não vigente", "Não vigente"),
    validity: v("Vigência", "Vigência"),
    version: v("Versão", "Versão"),
    signature: v("Assinatura confirmada", "Assinatura confirmada"),
    yes: v("Sim", "Sim"),
    no: v("Não", "Não"),
    openEnded: v("sem termo", "sem prazo"),
    inactiveAccess: v(
      "A carteira, as oportunidades, as propostas e o preçário estão disponíveis só para parceiros activos.",
      "A carteira, as oportunidades, as propostas e a tabela de preços estão disponíveis só para parceiros ativos.",
    ),
    seeStatus: v("Ver o estado da parceria", "Ver o status da parceria"),
  },
  nav: {
    label: v("Navegação do Partner Portal", "Navegação do Partner Portal"),
    home: v("Início", "Início"),
    portfolio: v("Carteira", "Carteira"),
    opportunities: v("Oportunidades", "Oportunidades"),
    prices: v("Preçário", "Tabela de preços"),
    agreements: v("Documentos", "Documentos"),
    clientArea: v("Área de cliente", "Área do cliente"),
  },
  home: {
    title: v("Partner Portal", "Partner Portal"),
    intro: v(
      "Registo de parceiros, carteira, oportunidades e propostas com aprovação central KILVORA.",
      "Cadastro de parceiros, carteira, oportunidades e propostas com aprovação central KILVORA.",
    ),
    applyTitle: v("Candidatar-se a parceiro", "Candidatar-se a parceiro"),
    applyIntro: v(
      "A candidatura é analisada pela equipa comercial. Só depois da aprovação, e com o NDA aprovado, terá acesso à carteira e às oportunidades.",
      "A candidatura é analisada pela equipe comercial. Só após a aprovação, e com o NDA aprovado, você terá acesso à carteira e às oportunidades.",
    ),
    displayName: v("Nome comercial", "Nome comercial"),
    country: v("País de actuação", "País de atuação"),
    sector: v("Sector (opcional)", "Setor (opcional)"),
    presentation: v("Apresentação (opcional)", "Apresentação (opcional)"),
    presentationHint: v(
      "Entre 10 e 1000 caracteres. Não inclua dados pessoais de terceiros.",
      "Entre 10 e 1000 caracteres. Não inclua dados pessoais de terceiros.",
    ),
    apply: v("Submeter candidatura", "Enviar candidatura"),
    applied: v("Candidatura submetida.", "Candidatura enviada."),
    statusTitle: v("Estado da parceria", "Status da parceria"),
    pendingText: v(
      "A sua candidatura aguarda decisão da equipa comercial KILVORA.",
      "Sua candidatura aguarda decisão da equipe comercial KILVORA.",
    ),
    refusedText: v(
      "A candidatura foi recusada. Pode voltar a candidatar-se 24 horas depois da recusa.",
      "A candidatura foi recusada. Você pode se candidatar novamente 24 horas após a recusa.",
    ),
    suspendedText: v(
      "A parceria está suspensa: o acesso à carteira, às oportunidades e às propostas está bloqueado. O histórico mantém-se.",
      "A parceria está suspensa: o acesso à carteira, às oportunidades e às propostas está bloqueado. O histórico é mantido.",
    ),
    ceasedText: v(
      "A parceria foi cessada: o acesso comercial foi revogado e a carteira libertada. O histórico é preservado pela KILVORA.",
      "A parceria foi encerrada: o acesso comercial foi revogado e a carteira liberada. O histórico é preservado pela KILVORA.",
    ),
    ndaMissing: v(
      "Sem NDA aprovado e vigente não é possível criar oportunidades.",
      "Sem NDA aprovado e vigente não é possível criar oportunidades.",
    ),
    contractMissing: v(
      "Sem contrato de parceria aprovado e vigente não é possível criar nem submeter propostas.",
      "Sem contrato de parceria aprovado e vigente não é possível criar nem enviar propostas.",
    ),
    counts: {
      prospects: v("Prospectos na carteira", "Prospects na carteira"),
      open: v("Oportunidades abertas", "Oportunidades abertas"),
      negotiating: v("Em negociação", "Em negociação"),
      pending: v("Propostas a aguardar decisão", "Propostas aguardando decisão"),
      approved: v("Propostas aprovadas", "Propostas aprovadas"),
      won: v("Oportunidades ganhas", "Oportunidades ganhas"),
    },
    claimsTitle: v("Registos em análise de conflito", "Registros em análise de conflito"),
    claimsIntro: v(
      "Empresas que já pertenciam a outra carteira. A equipa comercial decide; o detentor nunca é revelado.",
      "Empresas que já pertenciam a outra carteira. A equipe comercial decide; o detentor nunca é revelado.",
    ),
  },
  portfolio: {
    title: v("Carteira", "Carteira"),
    intro: v(
      "Prospectos atribuídos à sua carteira. O registo é deduplicado por país, nome normalizado e NIF/CNPJ.",
      "Prospects atribuídos à sua carteira. O cadastro é deduplicado por país, nome normalizado e CNPJ/NIF.",
    ),
    registerTitle: v("Registar prospecto", "Cadastrar prospect"),
    companyName: v("Nome da empresa", "Nome da empresa"),
    taxId: v("NIF (opcional)", "CNPJ/NIF (opcional)"),
    register: v("Registar", "Cadastrar"),
    registered: v("Prospecto registado na sua carteira.", "Prospect cadastrado na sua carteira."),
    existing: v("Esta empresa já está na sua carteira.", "Esta empresa já está na sua carteira."),
    conflict: v(
      "Esta empresa já pertence a outra carteira. O pedido foi registado como conflito e será decidido pela equipa comercial.",
      "Esta empresa já pertence a outra carteira. O pedido foi registrado como conflito e será decidido pela equipe comercial.",
    ),
    openOpportunities: v("Oportunidades abertas", "Oportunidades abertas"),
    newOpportunity: v("Nova oportunidade", "Nova oportunidade"),
    empty: v("A carteira ainda não tem prospectos.", "A carteira ainda não tem prospects."),
  },
  opportunities: {
    title: v("Oportunidades", "Oportunidades"),
    intro: v(
      "Oportunidades da sua carteira, por fase. Ganhar exige uma proposta aprovada pela KILVORA.",
      "Oportunidades da sua carteira, por fase. Ganhar exige uma proposta aprovada pela KILVORA.",
    ),
    createTitle: v("Criar oportunidade", "Criar oportunidade"),
    prospect: v("Prospecto", "Prospect"),
    titleLabel: v("Título", "Título"),
    valueLabel: v("Valor estimado (opcional)", "Valor estimado (opcional)"),
    valueHint: v(
      "Na moeda do país do prospecto (AOA ou BRL).",
      "Na moeda do país do prospect (AOA ou BRL).",
    ),
    create: v("Criar oportunidade", "Criar oportunidade"),
    created: v("Oportunidade criada.", "Oportunidade criada."),
    empty: v("Ainda não há oportunidades.", "Ainda não há oportunidades."),
    noProspects: v(
      "Registe primeiro um prospecto na carteira.",
      "Cadastre primeiro um prospect na carteira.",
    ),
    detailTitle: v("Oportunidade", "Oportunidade"),
    advance: v("Avançar para", "Avançar para"),
    advanced: v("Fase actualizada.", "Fase atualizada."),
    win: v("Marcar como ganha", "Marcar como ganha"),
    closeTitle: v("Encerrar sem ganho", "Encerrar sem ganho"),
    closeAs: v("Encerrar como", "Encerrar como"),
    close: v("Encerrar", "Encerrar"),
    closed: v("Oportunidade encerrada.", "Oportunidade encerrada."),
    proposalsTitle: v("Propostas", "Propostas"),
    newProposal: v("Criar proposta", "Criar proposta"),
    proposalCreated: v("Proposta criada.", "Proposta criada."),
    closeReason: v("Motivo do encerramento", "Motivo do encerramento"),
  },
  proposal: {
    title: v("Proposta", "Proposta"),
    linesTitle: v("Linhas (preçário oficial)", "Linhas (tabela oficial)"),
    addLine: v("Definir linha", "Definir linha"),
    lineHint: v(
      "Escolha o serviço e a quantidade; 0 remove a linha. O preço é o oficial em vigor.",
      "Escolha o serviço e a quantidade; 0 remove a linha. O preço é o oficial vigente.",
    ),
    lineSaved: v("Linha actualizada.", "Linha atualizada."),
    submit: v("Submeter para aprovação", "Enviar para aprovação"),
    submitted: v(
      "Proposta submetida para aprovação central.",
      "Proposta enviada para aprovação central.",
    ),
    cancel: v("Cancelar proposta", "Cancelar proposta"),
    cancelled: v("Proposta cancelada.", "Proposta cancelada."),
    decided: v("Decisão registada.", "Decisão registrada."),
    decisionReason: v("Fundamento da decisão", "Fundamento da decisão"),
    cancelReason: v("Motivo do cancelamento", "Motivo do cancelamento"),
    noServices: v(
      "Não há serviços com preço oficial publicado para este produto e moeda.",
      "Não há serviços com preço oficial publicado para este produto e moeda.",
    ),
    pricesCurrent: v("Preços em vigor", "Preços vigentes"),
    pricesOutdated: v("Há preços substituídos", "Há preços substituídos"),
  },
  prices: {
    title: v("Preçário oficial", "Tabela de preços oficial"),
    intro: v(
      "Preços em vigor publicados pela KILVORA. Só leitura.",
      "Preços vigentes publicados pela KILVORA. Somente leitura.",
    ),
    unit: v("Unidade", "Unidade"),
    published: v("Publicado", "Publicado"),
    empty: v("Ainda não há preços publicados.", "Ainda não há preços publicados."),
  },
  agreements: {
    title: v("Documentos da parceria", "Documentos da parceria"),
    intro: v(
      "NDA e contrato registados pela equipa comercial. A assinatura é confirmada explicitamente; nunca é presumida.",
      "NDA e contrato registrados pela equipe comercial. A assinatura é confirmada explicitamente; nunca é presumida.",
    ),
    kind: v("Tipo", "Tipo"),
    empty: v("Ainda não há documentos registados.", "Ainda não há documentos registrados."),
  },
  // -------------------------------------------------------------------------------------------
  // Consola interna (pessoal comercial: admin ou commercial_admin, com aal2)
  // -------------------------------------------------------------------------------------------
  admin: {
    title: v("Parceiros", "Parceiros"),
    intro: v(
      "Gestão comercial de parceiros: candidaturas, documentos, conflitos de carteira, propostas e preçário oficial. Reservado ao pessoal comercial com MFA.",
      "Gestão comercial de parceiros: candidaturas, documentos, conflitos de carteira, propostas e tabela oficial. Reservado ao pessoal comercial com MFA.",
    ),
    nav: v("Parceiros", "Parceiros"),
    filter: v("Filtrar por estado", "Filtrar por status"),
    all: v("Todos", "Todos"),
    apply: v("Aplicar", "Aplicar"),
    partner: v("Parceiro", "Parceiro"),
    applied: v("Candidatura", "Candidatura"),
    nda: v("NDA", "NDA"),
    contract: v("Contrato", "Contrato"),
    openConflicts: v("Conflitos", "Conflitos"),
    pendingProposals: v("Propostas pendentes", "Propostas pendentes"),
    empty: v("Sem parceiros neste estado.", "Sem parceiros neste status."),
    detailTitle: v("Ficha do parceiro", "Ficha do parceiro"),
    contact: v("Contacto (conta)", "Contato (conta)"),
    presentation: v("Apresentação", "Apresentação"),
    roleActive: v("Papel de parceiro activo", "Função de parceiro ativa"),
    decideTitle: v("Decidir candidatura", "Decidir candidatura"),
    decideHint: v(
      "A aprovação exige NDA aprovado e vigente e concede o papel de parceiro. A recusa exige motivo.",
      "A aprovação exige NDA aprovado e vigente e concede a função de parceiro. A recusa exige motivo.",
    ),
    decide: v("Registar decisão", "Registrar decisão"),
    decided: v("Decisão registada.", "Decisão registrada."),
    statusTitle: v("Suspender, reactivar ou cessar", "Suspender, reativar ou encerrar"),
    statusHint: v(
      "A cessação é definitiva: cancela o trabalho aberto, liberta a carteira, anula conflitos, revoga o contrato e o papel de parceiro. O histórico é preservado.",
      "O encerramento é definitivo: cancela o trabalho aberto, libera a carteira, anula conflitos, revoga o contrato e a função de parceiro. O histórico é preservado.",
    ),
    statusTo: v("Novo estado", "Novo status"),
    statusTargets: {
      suspenso: v("Suspender", "Suspender"),
      activo: v("Reactivar", "Reativar"),
      cessado: v("Cessar parceria (definitivo)", "Encerrar parceria (definitivo)"),
    },
    statusSaved: v("Estado do parceiro actualizado.", "Status do parceiro atualizado."),
    ceasedSummary: v(
      "Cessação concluída: oportunidades canceladas {o}; prospectos libertados {p}; conflitos anulados {c}.",
      "Encerramento concluído: oportunidades canceladas {o}; prospects liberados {p}; conflitos anulados {c}.",
    ),
    agreementsTitle: v("Documentos (metadados)", "Documentos (metadados)"),
    registerAgreement: v("Registar documento", "Registrar documento"),
    agreementKind: v("Tipo", "Tipo"),
    versionLabel: v("Versão", "Versão"),
    agreementReference: v("Referência interna", "Referência interna"),
    validFrom: v("Início da vigência", "Início da vigência"),
    validUntil: v("Fim da vigência (opcional)", "Fim da vigência (opcional)"),
    registered: v("Documento registado.", "Documento registrado."),
    decideAgreement: v("Decidir documento", "Decidir documento"),
    segregation: v(
      "Segregação de funções: quem registou o documento não o pode aprovar.",
      "Segregação de funções: quem registrou o documento não pode aprová-lo.",
    ),
    signatureConfirm: v(
      "Confirmo que verifiquei a assinatura do documento",
      "Confirmo que verifiquei a assinatura do documento",
    ),
    revoke: v("Revogar documento", "Revogar documento"),
    revoked: v("Documento revogado.", "Documento revogado."),
    prospectsTitle: v("Carteira", "Carteira"),
    opportunitiesTitle: v("Oportunidades", "Oportunidades"),
    proposalsTitle: v("Propostas", "Propostas"),
    historyTitle: v("Histórico da parceria", "Histórico da parceria"),
    conflictsTitle: v("Conflitos de carteira", "Conflitos de carteira"),
    conflictsIntro: v(
      "Pedidos de registo de empresas que já estavam noutra carteira. Manter preserva o detentor; transferir move o prospecto e cancela o trabalho aberto do anterior detentor.",
      "Pedidos de cadastro de empresas que já estavam em outra carteira. Manter preserva o detentor; transferir move o prospect e cancela o trabalho aberto do detentor anterior.",
    ),
    claimant: v("Requerente", "Requerente"),
    holder: v("Detentor", "Detentor"),
    keep: v("Manter com o detentor", "Manter com o detentor"),
    transfer: v("Transferir para o requerente", "Transferir para o requerente"),
    resolve: v("Decidir conflito", "Decidir conflito"),
    resolved: v("Conflito decidido.", "Conflito decidido."),
    noHolder: v(
      "Sem detentor activo (prospecto libertado).",
      "Sem detentor ativo (prospect liberado).",
    ),
    showAll: v("Ver também decididos", "Ver também decididos"),
    showOpen: v("Só em análise", "Só em análise"),
    releasedTitle: v("Prospectos libertados", "Prospects liberados"),
    assign: v("Atribuir a parceiro", "Atribuir a parceiro"),
    assigned: v("Prospecto atribuído.", "Prospect atribuído."),
    proposalsQueue: v("Propostas a aguardar aprovação", "Propostas aguardando aprovação"),
    proposalsEmpty: v("Sem propostas a aguardar decisão.", "Sem propostas aguardando decisão."),
    decideProposal: v("Decidir proposta", "Decidir proposta"),
    selfDecision: v(
      "Segregação de funções: não pode decidir propostas criadas por si.",
      "Segregação de funções: você não pode decidir propostas criadas por você.",
    ),
    pricesTitle: v("Preçário oficial", "Tabela oficial"),
    pricesIntro: v(
      "Cada publicação cria uma nova versão imutável; a anterior fica substituída e as propostas em rascunho com o preço antigo têm de ser actualizadas.",
      "Cada publicação cria uma nova versão imutável; a anterior fica substituída e as propostas em rascunho com o preço antigo precisam ser atualizadas.",
    ),
    publish: v("Publicar preço", "Publicar preço"),
    published: v("Preço publicado.", "Preço publicado."),
    sections: {
      partners: v("Parceiros", "Parceiros"),
      conflicts: v("Conflitos", "Conflitos"),
      proposals: v("Propostas", "Propostas"),
      prices: v("Preçário", "Tabela de preços"),
    },
  },
  teams: {
    activeTitle: v("Activação da equipa", "Ativação da equipe"),
    hint: v(
      "Desactivar exige motivo e uma equipa sem membros activos, sem papéis atribuídos, sem serviços de suporte por omissão e sem pedidos abertos. Fica registado no histórico e na auditoria.",
      "Desativar exige motivo e uma equipe sem membros ativos, sem funções atribuídas, sem serviços de suporte padrão e sem chamados abertos. Fica registrado no histórico e na auditoria.",
    ),
    deactivate: v("Desactivar equipa", "Desativar equipe"),
    reactivate: v("Reactivar equipa", "Reativar equipe"),
    reason: v("Motivo (3–300 caracteres)", "Motivo (3–300 caracteres)"),
    saved: v("Estado da equipa actualizado.", "Status da equipe atualizado."),
    inactive: v("Inactiva", "Inativa"),
  },
} as const;
