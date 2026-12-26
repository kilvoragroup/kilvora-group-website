import { type LocalizedText, v } from "@/content/types";

/**
 * Tradução de erros da base (SQLSTATE das RPCs/RLS da M1–M5) e do PostgREST para mensagens
 * neutras pt-AO/pt-BR.
 *
 * Regras:
 * - Nunca devolver `message`, `details` ou `hint` originais: só um `kind`, um `reason` de uma
 *   lista fechada e um texto fixo.
 * - `PT404` é sempre «não encontrado» neutro: não distingue «inexistente» de «sem acesso» nem
 *   revela recursos de outras contas.
 * - Códigos desconhecidos dão um erro genérico.
 */

export type PortalErrorKind =
  | "not_found"
  | "conflict"
  | "business_rule"
  | "rate_limited"
  | "invalid_input"
  | "forbidden"
  | "integrity"
  | "session_expired"
  | "unavailable"
  | "unexpected";

/** Motivos específicos conhecidos (mensagens das RPCs não administrativas da M2). */
export type PortalErrorReason =
  | "status_conflict"
  | "ticket_closed"
  | "transition_not_allowed"
  | "reason_required"
  | "evidence_required"
  | "too_many_open_tickets"
  | "invalid_type"
  | "invalid_subject"
  | "invalid_description"
  | "invalid_body"
  | "invalid_reason"
  | "invalid_evidence_ref"
  // Administração (A5)
  | "invalid_operator"
  | "invalid_target"
  | "role_already_active"
  | "self_grant_forbidden"
  | "self_revoke_forbidden"
  | "self_status_change_forbidden"
  | "last_admin"
  | "invalid_email"
  | "already_provisioned"
  | "status_not_supported"
  | "profile_anonymised"
  // Mitigação F2 (M4-BD)
  | "not_eligible"
  | "not_invited"
  | "provisioning_mismatch"
  | "has_activity"
  | "self_action_forbidden"
  | "concurrent_change"
  // MY KILVORA (M5 / KG-G1)
  | "not_a_client"
  | "invalid_name"
  | "invalid_country"
  | "invalid_sector"
  | "too_many_organizations"
  | "invitation_pending"
  | "too_many_invitations"
  | "invitation_closed"
  | "invitation_expired"
  | "account_inactive"
  | "already_member"
  | "titular_cannot_leave"
  | "subscription_inactive"
  | "invalid_quantity"
  | "invalid_justification"
  | "request_pending"
  | "request_decided"
  | "invalid_decision"
  | "invalid_service"
  | "invalid_plan"
  | "invalid_code"
  | "invalid_product"
  | "code_in_use"
  | "team_inactive"
  | "invalid_role"
  | "role_scope_unavailable"
  | "invalid_team_member"
  | "invalid_title"
  | "invalid_category"
  | "invalid_visibility"
  // Service Desk (M6 / KG-G2)
  | "invalid_calendar"
  | "invalid_comment"
  | "invalid_day"
  | "invalid_idempotency_key"
  | "invalid_impact"
  | "invalid_kind"
  | "invalid_level"
  | "invalid_note"
  | "invalid_priority"
  | "invalid_rating"
  | "invalid_slug"
  | "invalid_solution"
  | "invalid_targets"
  | "invalid_team"
  | "invalid_tier"
  | "invalid_urgency"
  | "invalid_view"
  | "already_rated"
  | "holiday_exists"
  | "no_change"
  | "slug_in_use"
  | "academy_cover_taken"
  | "version_conflict"
  | "assign_others_forbidden"
  | "assignee_not_eligible"
  | "level_insufficient"
  | "link_depth"
  | "not_assignee"
  | "not_incident"
  | "past_holiday"
  | "self_review_forbidden"
  | "service_inactive"
  | "sla_policy_missing"
  | "solution_required"
  | "survey_not_eligible"
  | "team_product_mismatch"
  | "rate_limited"
  // Partner Portal (M7 / KG-G3) e R-G3-01
  | "invalid_presentation"
  | "invalid_company"
  | "invalid_tax_id"
  | "invalid_value"
  | "invalid_currency"
  | "invalid_price"
  | "invalid_version_label"
  | "invalid_reference"
  | "invalid_dates"
  | "invalid_status"
  | "already_partner"
  | "reapply_too_soon"
  | "nda_required"
  | "contract_required"
  | "opportunity_exists"
  | "opportunity_closed"
  | "opportunity_not_ready"
  | "approved_proposal_required"
  | "proposal_exists"
  | "proposal_not_editable"
  | "proposal_empty"
  | "proposal_closed"
  | "proposal_not_submitted"
  | "price_outdated"
  | "price_unavailable"
  | "service_product_mismatch"
  | "too_many_lines"
  | "partner_not_pending"
  | "partner_inactive"
  | "agreement_pending"
  | "agreement_decided"
  | "agreement_expired"
  | "agreement_not_approved"
  | "signature_not_confirmed"
  | "conflict_decided"
  | "prospect_released"
  | "prospect_taken"
  | "team_has_members"
  | "team_has_assignments"
  | "team_in_use"
  | "team_has_open_tickets"
  // Partner Portal avançado (M8 / KG-B05) e R-G3-05
  | "reason_length"
  | "invalid_answers"
  | "invalid_audience"
  | "invalid_correct_index"
  | "invalid_date"
  | "invalid_notes"
  | "invalid_options"
  | "invalid_pass_pct"
  | "invalid_prompt"
  | "invalid_rate"
  | "invalid_scope"
  | "invalid_summary"
  | "invalid_url"
  | "invalid_material_kind"
  | "invalid_env_code"
  | "invalid_env_name"
  | "invalid_tier_min"
  | "segregation_required"
  | "already_open"
  | "draft_exists"
  | "duplicate_rule"
  | "course_without_questions"
  | "environment_not_eligible"
  | "invalid_transition"
  | "material_locked"
  | "no_account"
  | "no_rule_set"
  | "opportunity_not_eligible"
  | "rule_set_empty"
  | "rule_set_locked"
  | "too_many_open_demos"
  // Integração comercial HCM (M9 / WC.INT-HCM)
  | "invalid_employees"
  | "invalid_period"
  | "invalid_preferred_date"
  | "invalid_simulation"
  | "invalid_schedule"
  | "feedback_not_eligible"
  | "not_yet_held";

export type PortalError = {
  readonly kind: PortalErrorKind;
  readonly reason: PortalErrorReason | null;
  readonly message: LocalizedText;
  readonly retryable: boolean;
};

const KIND_BY_SQLSTATE: Readonly<Record<string, PortalErrorKind>> = {
  PT404: "not_found",
  PT409: "conflict",
  PT422: "business_rule",
  PT429: "rate_limited",
  "22023": "invalid_input",
  "42501": "forbidden",
  "23514": "integrity",
  "23502": "integrity",
};

/** Códigos do PostgREST relevantes; os restantes `PGRST*` caem no genérico. */
const KIND_BY_POSTGREST: Readonly<Record<string, PortalErrorKind>> = {
  PGRST116: "not_found", // `.single()` sem linhas: também neutro
  PGRST301: "session_expired",
  PGRST303: "session_expired",
};

const KIND_MESSAGES: Readonly<Record<PortalErrorKind, LocalizedText>> = {
  not_found: v("Não encontrámos o que procura.", "Não encontramos o que você procura."),
  conflict: v(
    "Esta operação entra em conflito com o estado actual. Actualize a página e tente novamente.",
    "Esta operação entra em conflito com o estado atual. Atualize a página e tente novamente.",
  ),
  business_rule: v(
    "Esta operação não é permitida neste momento.",
    "Esta operação não é permitida neste momento.",
  ),
  rate_limited: v(
    "Fez demasiados pedidos seguidos. Aguarde um pouco e tente novamente.",
    "Você fez muitas solicitações seguidas. Aguarde um pouco e tente novamente.",
  ),
  invalid_input: v(
    "Alguns dados não são válidos. Reveja-os e tente novamente.",
    "Alguns dados não são válidos. Revise-os e tente novamente.",
  ),
  forbidden: v(
    "Não tem permissão para esta operação, ou a sessão terminou.",
    "Você não tem permissão para esta operação, ou a sessão terminou.",
  ),
  integrity: v(
    "Não foi possível concluir a operação com estes dados.",
    "Não foi possível concluir a operação com esses dados.",
  ),
  session_expired: v(
    "A sua sessão expirou. Entre novamente.",
    "Sua sessão expirou. Entre novamente.",
  ),
  unavailable: v(
    "O serviço está temporariamente indisponível. Tente novamente dentro de instantes.",
    "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  ),
  unexpected: v(
    "Ocorreu um erro inesperado. Tente novamente.",
    "Ocorreu um erro inesperado. Tente novamente.",
  ),
};

/** Motivo → código esperado e texto. Só é usado quando o SQLSTATE coincide. */
const REASONS: Readonly<
  Record<PortalErrorReason, { readonly code: string; readonly message: LocalizedText }>
> = {
  status_conflict: {
    code: "PT409",
    message: v(
      "O pedido foi alterado entretanto. Actualize a página e tente novamente.",
      "O pedido foi alterado nesse meio-tempo. Atualize a página e tente novamente.",
    ),
  },
  ticket_closed: {
    code: "PT409",
    message: v("Este pedido já está encerrado.", "Este pedido já está encerrado."),
  },
  transition_not_allowed: {
    code: "PT422",
    message: v(
      "Esta mudança de estado não é permitida.",
      "Esta mudança de status não é permitida.",
    ),
  },
  reason_required: {
    code: "PT422",
    message: v("Indique o motivo.", "Informe o motivo."),
  },
  evidence_required: {
    code: "PT422",
    message: v("Indique a referência da evidência.", "Informe a referência da evidência."),
  },
  too_many_open_tickets: {
    code: "PT429",
    message: v(
      "Atingiu o limite de pedidos em aberto. Aguarde a conclusão de algum antes de criar outro.",
      "Você atingiu o limite de pedidos em aberto. Aguarde a conclusão de algum antes de criar outro.",
    ),
  },
  invalid_type: {
    code: "22023",
    message: v("Escolha o tipo de pedido.", "Escolha o tipo de pedido."),
  },
  invalid_subject: {
    code: "22023",
    message: v(
      "O assunto deve ter entre 3 e 160 caracteres.",
      "O assunto deve ter entre 3 e 160 caracteres.",
    ),
  },
  invalid_description: {
    code: "22023",
    message: v(
      "A descrição deve ter entre 10 e 5000 caracteres.",
      "A descrição deve ter entre 10 e 5000 caracteres.",
    ),
  },
  invalid_body: {
    code: "22023",
    message: v(
      "A mensagem deve ter entre 1 e 5000 caracteres.",
      "A mensagem deve ter entre 1 e 5000 caracteres.",
    ),
  },
  invalid_reason: {
    code: "22023",
    message: v(
      "O motivo pode ter no máximo 1000 caracteres.",
      "O motivo pode ter no máximo 1000 caracteres.",
    ),
  },
  invalid_evidence_ref: {
    code: "22023",
    message: v(
      "A referência da evidência pode ter no máximo 300 caracteres.",
      "A referência da evidência pode ter no máximo 300 caracteres.",
    ),
  },
  invalid_operator: {
    code: "22023",
    message: v(
      "Escolha um operador activo (o requerente não pode ser o operador).",
      "Escolha um operador ativo (o solicitante não pode ser o operador).",
    ),
  },
  invalid_target: {
    code: "22023",
    message: v(
      "O papel só pode ser dado a um perfil interno activo.",
      "O papel só pode ser dado a um perfil interno ativo.",
    ),
  },
  role_already_active: {
    code: "PT409",
    message: v("Este papel já está activo.", "Este papel já está ativo."),
  },
  self_grant_forbidden: {
    code: "42501",
    message: v("Não pode dar papéis a si próprio.", "Você não pode dar papéis a si mesmo."),
  },
  self_revoke_forbidden: {
    code: "42501",
    message: v(
      "Não pode retirar os seus próprios papéis.",
      "Você não pode retirar seus próprios papéis.",
    ),
  },
  self_status_change_forbidden: {
    code: "42501",
    message: v(
      "Não pode alterar o estado do seu próprio perfil.",
      "Você não pode alterar o status do seu próprio perfil.",
    ),
  },
  last_admin: {
    code: "PT409",
    message: v(
      "Tem de existir pelo menos um administrador activo.",
      "Deve existir pelo menos um administrador ativo.",
    ),
  },
  invalid_email: {
    code: "22023",
    message: v("Indique um e-mail válido.", "Informe um e-mail válido."),
  },
  already_provisioned: {
    code: "PT409",
    message: v(
      "Já existe um provisionamento pendente para este e-mail.",
      "Já existe um provisionamento pendente para este e-mail.",
    ),
  },
  status_not_supported: {
    code: "22023",
    message: v("Estado não suportado.", "Status não suportado."),
  },
  profile_anonymised: {
    code: "PT409",
    message: v("Este perfil foi anonimizado.", "Este perfil foi anonimizado."),
  },
  not_eligible: {
    code: "PT422",
    message: v(
      "Só um cliente SUSPENSO, registado há menos de 24 horas, pode ser corrigido.",
      "Só um cliente SUSPENSO, registrado há menos de 24 horas, pode ser corrigido.",
    ),
  },
  not_invited: {
    code: "PT422",
    message: v(
      "Este registo não foi feito por convite: não é um caso F2.",
      "Este registro não foi feito por convite: não é um caso F2.",
    ),
  },
  provisioning_mismatch: {
    code: "PT422",
    message: v(
      "O provisionamento indicado não corresponde (tem de ser seu, não consumido e anterior ao registo, até 7 dias).",
      "O provisionamento informado não corresponde (deve ser seu, não consumido e anterior ao registro, até 7 dias).",
    ),
  },
  has_activity: {
    code: "PT409",
    message: v(
      "O registo já tem actividade ou outros membros e não pode ser removido.",
      "O registro já tem atividade ou outros membros e não pode ser removido.",
    ),
  },
  self_action_forbidden: {
    code: "42501",
    message: v(
      "Não pode aplicar esta operação a si próprio.",
      "Você não pode aplicar esta operação a si mesmo.",
    ),
  },
  concurrent_change: {
    code: "PT409",
    message: v(
      "O registo foi alterado entretanto. Actualize a página e tente novamente.",
      "O registro foi alterado nesse meio-tempo. Atualize a página e tente novamente.",
    ),
  },
  not_a_client: {
    code: "42501",
    message: v(
      "Esta área é exclusiva de clientes activos.",
      "Esta área é exclusiva de clientes ativos.",
    ),
  },
  invalid_name: {
    code: "22023",
    message: v(
      "O nome deve ter entre 2 e 160 caracteres.",
      "O nome deve ter entre 2 e 160 caracteres.",
    ),
  },
  invalid_country: {
    code: "22023",
    message: v(
      "Use o código de 2 letras do país (por exemplo, AO).",
      "Use o código de 2 letras do país (por exemplo, BR).",
    ),
  },
  invalid_sector: {
    code: "22023",
    message: v(
      "O sector deve ter no máximo 80 caracteres.",
      "O setor deve ter no máximo 80 caracteres.",
    ),
  },
  too_many_organizations: {
    code: "PT429",
    message: v(
      "Atingiu o limite de organizações. Tente novamente mais tarde.",
      "Você atingiu o limite de organizações. Tente novamente mais tarde.",
    ),
  },
  invitation_pending: {
    code: "PT409",
    message: v(
      "Já existe um convite pendente para este e-mail.",
      "Já existe um convite pendente para este e-mail.",
    ),
  },
  too_many_invitations: {
    code: "PT429",
    message: v(
      "Atingiu o limite de convites. Revogue convites pendentes ou tente mais tarde.",
      "Você atingiu o limite de convites. Revogue convites pendentes ou tente mais tarde.",
    ),
  },
  invitation_closed: {
    code: "PT409",
    message: v("Este convite já foi encerrado.", "Este convite já foi encerrado."),
  },
  invitation_expired: {
    code: "PT409",
    message: v(
      "Este convite expirou. Peça um novo convite ao titular.",
      "Este convite expirou. Peça um novo convite ao titular.",
    ),
  },
  account_inactive: {
    code: "PT422",
    message: v("Esta organização não está activa.", "Esta organização não está ativa."),
  },
  already_member: {
    code: "PT409",
    message: v("Já é membro desta organização.", "Você já é membro desta organização."),
  },
  titular_cannot_leave: {
    code: "PT409",
    message: v(
      "O titular não pode sair nem ser removido da organização.",
      "O titular não pode sair nem ser removido da organização.",
    ),
  },
  subscription_inactive: {
    code: "PT422",
    message: v(
      "Só é possível pedir ampliação de subscrições activas.",
      "Só é possível pedir ampliação de assinaturas ativas.",
    ),
  },
  invalid_quantity: {
    code: "22023",
    message: v(
      "Indique uma quantidade válida (superior à actual).",
      "Informe uma quantidade válida (superior à atual).",
    ),
  },
  invalid_justification: {
    code: "22023",
    message: v(
      "A justificação deve ter entre 10 e 1000 caracteres.",
      "A justificativa deve ter entre 10 e 1000 caracteres.",
    ),
  },
  request_pending: {
    code: "PT409",
    message: v(
      "Já existe um pedido de ampliação pendente para esta subscrição.",
      "Já existe um pedido de ampliação pendente para esta assinatura.",
    ),
  },
  request_decided: {
    code: "PT409",
    message: v("Este pedido já foi decidido.", "Este pedido já foi decidido."),
  },
  invalid_decision: {
    code: "22023",
    message: v("Escolha aprovar ou recusar.", "Escolha aprovar ou recusar."),
  },
  invalid_service: {
    code: "22023",
    message: v("Escolha um serviço do catálogo.", "Escolha um serviço do catálogo."),
  },
  invalid_plan: {
    code: "22023",
    message: v(
      "O plano deve ter entre 1 e 80 caracteres.",
      "O plano deve ter entre 1 e 80 caracteres.",
    ),
  },
  invalid_code: {
    code: "22023",
    message: v(
      "O código deve começar por uma letra e usar só minúsculas, números e hífenes (2–40).",
      "O código deve começar com uma letra e usar só minúsculas, números e hífens (2–40).",
    ),
  },
  invalid_product: {
    code: "22023",
    message: v("Escolha um produto válido.", "Escolha um produto válido."),
  },
  code_in_use: {
    code: "PT409",
    message: v("Este código já está em uso.", "Este código já está em uso."),
  },
  team_inactive: {
    code: "PT422",
    message: v("Esta equipa está inactiva.", "Esta equipe está inativa."),
  },
  invalid_role: {
    code: "22023",
    message: v("Escolha um papel do catálogo.", "Escolha um papel do catálogo."),
  },
  role_scope_unavailable: {
    code: "PT422",
    message: v(
      "Os papéis de parceiro só ficam disponíveis com o Partner Portal (G3).",
      "Os papéis de parceiro só ficam disponíveis com o Partner Portal (G3).",
    ),
  },
  invalid_team_member: {
    code: "22023",
    message: v(
      "O utilizador tem de pertencer à equipa indicada.",
      "O usuário deve pertencer à equipe informada.",
    ),
  },
  invalid_title: {
    code: "22023",
    message: v(
      "O título deve ter entre 3 e 160 caracteres.",
      "O título deve ter entre 3 e 160 caracteres.",
    ),
  },
  invalid_category: {
    code: "22023",
    message: v("Escolha uma categoria válida.", "Escolha uma categoria válida."),
  },
  invalid_visibility: {
    code: "22023",
    message: v("Escolha uma visibilidade válida.", "Escolha uma visibilidade válida."),
  }, // Service Desk (M6 / KG-G2)
  invalid_calendar: {
    code: "22023",
    message: v("Escolha um calendário válido.", "Escolha um calendário válido."),
  },
  invalid_comment: {
    code: "22023",
    message: v(
      "O comentário pode ter no máximo 1000 caracteres.",
      "O comentário pode ter no máximo 1000 caracteres.",
    ),
  },
  invalid_day: {
    code: "22023",
    message: v(
      "Indique uma data dentro do intervalo permitido.",
      "Informe uma data dentro do intervalo permitido.",
    ),
  },
  invalid_idempotency_key: {
    code: "22023",
    message: v(
      "Não foi possível identificar o envio. Actualize a página e tente novamente.",
      "Não foi possível identificar o envio. Atualize a página e tente novamente.",
    ),
  },
  invalid_impact: {
    code: "22023",
    message: v("Escolha o impacto.", "Escolha o impacto."),
  },
  invalid_kind: {
    code: "22023",
    message: v("Escolha incidente ou solicitação.", "Escolha incidente ou solicitação."),
  },
  invalid_level: {
    code: "22023",
    message: v(
      "Escolha um nível superior ao actual (até N4).",
      "Escolha um nível superior ao atual (até N4).",
    ),
  },
  invalid_note: {
    code: "22023",
    message: v(
      "A nota pode ter no máximo 500 caracteres.",
      "A nota pode ter no máximo 500 caracteres.",
    ),
  },
  invalid_priority: {
    code: "22023",
    message: v("Escolha uma prioridade de P1 a P4.", "Escolha uma prioridade de P1 a P4."),
  },
  invalid_rating: {
    code: "22023",
    message: v("Escolha uma avaliação de 1 a 5.", "Escolha uma avaliação de 1 a 5."),
  },
  invalid_slug: {
    code: "22023",
    message: v("O identificador do artigo é inválido.", "O identificador do artigo é inválido."),
  },
  invalid_solution: {
    code: "22023",
    message: v(
      "A solução deve ter entre 10 e 5000 caracteres.",
      "A solução deve ter entre 10 e 5000 caracteres.",
    ),
  },
  invalid_targets: {
    code: "22023",
    message: v(
      "Metas SLA inválidas: indique quantidades inteiras de 1 a 1000 e a unidade.",
      "Metas SLA inválidas: informe quantidades inteiras de 1 a 1000 e a unidade.",
    ),
  },
  invalid_team: {
    code: "22023",
    message: v("Escolha uma equipa activa.", "Escolha uma equipe ativa."),
  },
  invalid_tier: {
    code: "22023",
    message: v("Escolha o nível contratual.", "Escolha o nível contratual."),
  },
  invalid_urgency: {
    code: "22023",
    message: v("Escolha a urgência.", "Escolha a urgência."),
  },
  invalid_view: {
    code: "22023",
    message: v("Vista de fila inválida.", "Visão de fila inválida."),
  },
  already_rated: {
    code: "PT409",
    message: v("Esta resolução já foi avaliada.", "Esta resolução já foi avaliada."),
  },
  holiday_exists: {
    code: "PT409",
    message: v("Este feriado já está registado.", "Este feriado já está registrado."),
  },
  no_change: {
    code: "PT409",
    message: v(
      "Nada mudou: a equipa e o responsável são os actuais.",
      "Nada mudou: a equipe e o responsável são os atuais.",
    ),
  },
  slug_in_use: {
    code: "PT409",
    message: v(
      "Já existe um artigo com este identificador.",
      "Já existe um artigo com este identificador.",
    ),
  },
  academy_cover_taken: {
    code: "PT409",
    message: v("Capa já ocupada.", "Capa já ocupada."),
  },
  version_conflict: {
    code: "PT409",
    message: v(
      "O pedido foi alterado entretanto. Actualize a página e reveja antes de repetir.",
      "O pedido foi alterado nesse meio tempo. Atualize a página e revise antes de repetir.",
    ),
  },
  assign_others_forbidden: {
    code: "PT422",
    message: v(
      "Só a gestão do suporte atribui pedidos a outros agentes.",
      "Só a gestão do suporte atribui pedidos a outros agentes.",
    ),
  },
  assignee_not_eligible: {
    code: "PT422",
    message: v(
      "Este agente não é elegível (papel, nível, equipa ou perfil).",
      "Este agente não é elegível (função, nível, equipe ou perfil).",
    ),
  },
  level_insufficient: {
    code: "PT422",
    message: v(
      "O seu nível de suporte não permite esta operação (exige N2 ou superior).",
      "Seu nível de suporte não permite esta operação (exige N2 ou superior).",
    ),
  },
  link_depth: {
    code: "PT422",
    message: v(
      "Só é possível ligar a um incidente principal, sem cadeias.",
      "Só é possível vincular a um incidente principal, sem cadeias.",
    ),
  },
  not_assignee: {
    code: "PT422",
    message: v(
      "Só o responsável (ou a gestão) inicia o tratamento.",
      "Só o responsável (ou a gestão) inicia o tratamento.",
    ),
  },
  not_incident: {
    code: "PT422",
    message: v("Só incidentes podem ser relacionados.", "Só incidentes podem ser relacionados."),
  },
  past_holiday: {
    code: "PT422",
    message: v("Só se retiram feriados futuros.", "Só é possível retirar feriados futuros."),
  },
  self_review_forbidden: {
    code: "PT422",
    message: v(
      "O autor não pode rever o próprio artigo.",
      "O autor não pode revisar o próprio artigo.",
    ),
  },
  service_inactive: {
    code: "PT422",
    message: v("Este serviço de suporte está inactivo.", "Este serviço de suporte está inativo."),
  },
  sla_policy_missing: {
    code: "PT422",
    message: v(
      "Não há política SLA para o nível contratual.",
      "Não há política SLA para o nível contratual.",
    ),
  },
  solution_required: {
    code: "PT422",
    message: v("Registe a solução antes de resolver.", "Registre a solução antes de resolver."),
  },
  survey_not_eligible: {
    code: "PT422",
    message: v(
      "Só pedidos resolvidos podem ser avaliados.",
      "Só pedidos resolvidos podem ser avaliados.",
    ),
  },
  team_product_mismatch: {
    code: "PT422",
    message: v(
      "A equipa tem de ser do mesmo produto do pedido.",
      "A equipe deve ser do mesmo produto do pedido.",
    ),
  },
  rate_limited: {
    code: "PT429",
    message: v(
      "Abriu demasiados pedidos na última hora. Tente mais tarde.",
      "Você abriu pedidos demais na última hora. Tente mais tarde.",
    ),
  },
  // Partner Portal (M7 / KG-G3) e R-G3-01
  invalid_presentation: {
    code: "22023",
    message: v(
      "A apresentação deve ter entre 10 e 1000 caracteres.",
      "A apresentação deve ter entre 10 e 1000 caracteres.",
    ),
  },
  invalid_company: {
    code: "22023",
    message: v(
      "O nome da empresa deve ter entre 2 e 160 caracteres.",
      "O nome da empresa deve ter entre 2 e 160 caracteres.",
    ),
  },
  invalid_tax_id: {
    code: "22023",
    message: v(
      "O NIF deve ter entre 5 e 20 letras ou algarismos.",
      "O CNPJ/NIF deve ter entre 5 e 20 letras ou dígitos.",
    ),
  },
  invalid_value: {
    code: "22023",
    message: v(
      "Indique um valor estimado válido (positivo, até 2 casas decimais).",
      "Informe um valor estimado válido (positivo, até 2 casas decimais).",
    ),
  },
  invalid_currency: {
    code: "22023",
    message: v("Escolha uma moeda suportada.", "Escolha uma moeda suportada."),
  },
  invalid_price: {
    code: "22023",
    message: v(
      "Indique um preço positivo com até 2 casas decimais.",
      "Informe um preço positivo com até 2 casas decimais.",
    ),
  },
  invalid_version_label: {
    code: "22023",
    message: v(
      "A versão do documento tem um formato inválido.",
      "A versão do documento tem um formato inválido.",
    ),
  },
  invalid_reference: {
    code: "22023",
    message: v(
      "A referência do documento deve ter entre 3 e 80 caracteres.",
      "A referência do documento deve ter entre 3 e 80 caracteres.",
    ),
  },
  invalid_dates: {
    code: "22023",
    message: v(
      "A data de fim da vigência tem de ser posterior à de início.",
      "A data de fim da vigência deve ser posterior à de início.",
    ),
  },
  invalid_status: {
    code: "22023",
    message: v("Escolha um estado válido.", "Escolha um status válido."),
  },
  already_partner: {
    code: "PT409",
    message: v(
      "Já existe um registo de parceiro para esta conta.",
      "Já existe um cadastro de parceiro para esta conta.",
    ),
  },
  reapply_too_soon: {
    code: "PT429",
    message: v(
      "Só pode voltar a candidatar-se 24 horas depois da recusa.",
      "Você só pode se candidatar novamente 24 horas após a recusa.",
    ),
  },
  nda_required: {
    code: "PT422",
    message: v(
      "É necessário um NDA aprovado e vigente.",
      "É necessário um NDA aprovado e vigente.",
    ),
  },
  contract_required: {
    code: "PT422",
    message: v(
      "É necessário um contrato de parceria aprovado e vigente.",
      "É necessário um contrato de parceria aprovado e vigente.",
    ),
  },
  opportunity_exists: {
    code: "PT409",
    message: v(
      "Já existe uma oportunidade aberta para este prospecto e produto.",
      "Já existe uma oportunidade aberta para este prospect e produto.",
    ),
  },
  opportunity_closed: {
    code: "PT422",
    message: v("A oportunidade já está encerrada.", "A oportunidade já está encerrada."),
  },
  opportunity_not_ready: {
    code: "PT422",
    message: v(
      "A oportunidade ainda não permite esta operação.",
      "A oportunidade ainda não permite esta operação.",
    ),
  },
  approved_proposal_required: {
    code: "PT422",
    message: v(
      "Só pode marcar como ganha com uma proposta aprovada.",
      "Só é possível marcar como ganha com uma proposta aprovada.",
    ),
  },
  proposal_exists: {
    code: "PT409",
    message: v(
      "Já existe uma proposta activa para esta oportunidade.",
      "Já existe uma proposta ativa para esta oportunidade.",
    ),
  },
  proposal_not_editable: {
    code: "PT422",
    message: v(
      "A proposta só pode ser alterada em rascunho.",
      "A proposta só pode ser alterada em rascunho.",
    ),
  },
  proposal_empty: {
    code: "PT422",
    message: v(
      "Acrescente pelo menos uma linha à proposta.",
      "Adicione pelo menos uma linha à proposta.",
    ),
  },
  proposal_closed: {
    code: "PT422",
    message: v(
      "A proposta já foi decidida ou cancelada.",
      "A proposta já foi decidida ou cancelada.",
    ),
  },
  proposal_not_submitted: {
    code: "PT422",
    message: v("Só se decidem propostas submetidas.", "Só são decididas propostas submetidas."),
  },
  price_outdated: {
    code: "PT422",
    message: v(
      "O preçário oficial mudou. Actualize as linhas da proposta.",
      "A tabela de preços oficial mudou. Atualize as linhas da proposta.",
    ),
  },
  price_unavailable: {
    code: "PT422",
    message: v(
      "Este serviço ainda não tem preço oficial publicado nesta moeda.",
      "Este serviço ainda não tem preço oficial publicado nesta moeda.",
    ),
  },
  service_product_mismatch: {
    code: "PT422",
    message: v(
      "O serviço tem de ser do produto da oportunidade.",
      "O serviço deve ser do produto da oportunidade.",
    ),
  },
  too_many_lines: {
    code: "PT422",
    message: v(
      "A proposta atingiu o número máximo de linhas.",
      "A proposta atingiu o número máximo de linhas.",
    ),
  },
  partner_not_pending: {
    code: "PT422",
    message: v("Só se decidem candidaturas pendentes.", "Só são decididas candidaturas pendentes."),
  },
  partner_inactive: {
    code: "PT422",
    message: v("O parceiro não está activo.", "O parceiro não está ativo."),
  },
  agreement_pending: {
    code: "PT409",
    message: v(
      "Já existe um documento deste tipo a aguardar decisão.",
      "Já existe um documento deste tipo aguardando decisão.",
    ),
  },
  agreement_decided: {
    code: "PT422",
    message: v("O documento já foi decidido.", "O documento já foi decidido."),
  },
  agreement_expired: {
    code: "PT422",
    message: v("A vigência do documento já terminou.", "A vigência do documento já terminou."),
  },
  agreement_not_approved: {
    code: "PT422",
    message: v("Só se revogam documentos aprovados.", "Só são revogados documentos aprovados."),
  },
  signature_not_confirmed: {
    code: "PT422",
    message: v(
      "Confirme a assinatura antes de aprovar: nunca é presumida.",
      "Confirme a assinatura antes de aprovar: ela nunca é presumida.",
    ),
  },
  conflict_decided: {
    code: "PT422",
    message: v("O conflito já foi decidido.", "O conflito já foi decidido."),
  },
  prospect_released: {
    code: "PT422",
    message: v("O prospecto foi libertado da carteira.", "O prospect foi liberado da carteira."),
  },
  prospect_taken: {
    code: "PT409",
    message: v(
      "O prospecto já pertence a uma carteira activa.",
      "O prospect já pertence a uma carteira ativa.",
    ),
  },
  team_has_members: {
    code: "PT422",
    message: v(
      "Retire primeiro os membros activos da equipa.",
      "Remova primeiro os membros ativos da equipe.",
    ),
  },
  team_has_assignments: {
    code: "PT422",
    message: v(
      "A equipa ainda tem papéis atribuídos activos.",
      "A equipe ainda tem funções atribuídas ativas.",
    ),
  },
  team_in_use: {
    code: "PT422",
    message: v(
      "A equipa é a fila por omissão de um serviço de suporte.",
      "A equipe é a fila padrão de um serviço de suporte.",
    ),
  },
  team_has_open_tickets: {
    code: "PT422",
    message: v(
      "A equipa ainda tem pedidos de suporte em aberto.",
      "A equipe ainda tem chamados de suporte em aberto.",
    ),
  },
  reason_length: {
    code: "22023",
    message: v(
      "O motivo deve ter entre 3 e 500 caracteres.",
      "O motivo deve ter entre 3 e 500 caracteres.",
    ),
  },
  invalid_answers: {
    code: "22023",
    message: v("Responda a todas as perguntas.", "Responda a todas as perguntas."),
  },
  invalid_audience: {
    code: "22023",
    message: v("Escolha o perfil de parceiro.", "Escolha o perfil de parceiro."),
  },
  invalid_correct_index: {
    code: "22023",
    message: v("Indique qual das opções é a correcta.", "Indique qual das opções é a correta."),
  },
  invalid_date: {
    code: "22023",
    message: v("Indique uma data futura (até um ano).", "Informe uma data futura (até um ano)."),
  },
  invalid_notes: {
    code: "22023",
    message: v(
      "As notas devem ter entre 3 e 500 caracteres.",
      "As notas devem ter entre 3 e 500 caracteres.",
    ),
  },
  invalid_options: {
    code: "22023",
    message: v(
      "Indique entre 2 e 6 opções, cada uma com 1 a 200 caracteres.",
      "Informe entre 2 e 6 opções, cada uma com 1 a 200 caracteres.",
    ),
  },
  invalid_pass_pct: {
    code: "22023",
    message: v(
      "Nos cursos, indique a nota mínima (1–100 %); nos materiais, deixe em branco.",
      "Nos cursos, informe a nota mínima (1–100 %); nos materiais, deixe em branco.",
    ),
  },
  invalid_prompt: {
    code: "22023",
    message: v(
      "A pergunta deve ter entre 3 e 500 caracteres.",
      "A pergunta deve ter entre 3 e 500 caracteres.",
    ),
  },
  invalid_rate: {
    code: "22023",
    message: v(
      "A taxa deve ser superior a 0 e no máximo 100 %.",
      "A taxa deve ser maior que 0 e no máximo 100 %.",
    ),
  },
  invalid_scope: {
    code: "22023",
    message: v(
      "Indique o produto ou o serviço, não ambos.",
      "Informe o produto ou o serviço, não ambos.",
    ),
  },
  invalid_summary: {
    code: "22023",
    message: v(
      "O resumo deve ter entre 3 e 1000 caracteres.",
      "O resumo deve ter entre 3 e 1000 caracteres.",
    ),
  },
  invalid_url: {
    code: "22023",
    message: v(
      "Use uma ligação https externa (sem ficheiros do portal), até 500 caracteres.",
      "Use um link https externo (sem arquivos do portal), até 500 caracteres.",
    ),
  },
  invalid_material_kind: {
    code: "22023",
    message: v("Escolha material ou curso.", "Escolha material ou curso."),
  },
  invalid_env_code: {
    code: "22023",
    message: v(
      "O código deve começar por uma letra e usar só minúsculas, números, - ou _ (3–40).",
      "O código deve começar com uma letra e usar só minúsculas, números, - ou _ (3–40).",
    ),
  },
  invalid_env_name: {
    code: "22023",
    message: v(
      "O nome deve ter entre 3 e 120 caracteres.",
      "O nome deve ter entre 3 e 120 caracteres.",
    ),
  },
  invalid_tier_min: {
    code: "22023",
    message: v(
      "O escalão mínimo deve ser um valor igual ou superior a 0.",
      "A faixa mínima deve ser um valor igual ou maior que 0.",
    ),
  },
  segregation_required: {
    code: "PT422",
    message: v(
      "Quem preparou não pode aprovar: é necessária outra pessoa.",
      "Quem preparou não pode aprovar: é necessária outra pessoa.",
    ),
  },
  already_open: {
    code: "PT409",
    message: v("Já existe um pedido em aberto.", "Já existe uma solicitação em aberto."),
  },
  draft_exists: {
    code: "PT409",
    message: v("Já existe um rascunho para esta moeda.", "Já existe um rascunho para esta moeda."),
  },
  duplicate_rule: {
    code: "PT409",
    message: v(
      "Já existe uma regra com este âmbito e escalão.",
      "Já existe uma regra com este escopo e faixa.",
    ),
  },
  course_without_questions: {
    code: "PT422",
    message: v(
      "Acrescente pelo menos uma pergunta antes de aprovar o curso.",
      "Adicione pelo menos uma pergunta antes de aprovar o curso.",
    ),
  },
  environment_not_eligible: {
    code: "PT422",
    message: v(
      "O ambiente não está activo, não é sintético ou não corresponde ao produto.",
      "O ambiente não está ativo, não é sintético ou não corresponde ao produto.",
    ),
  },
  invalid_transition: {
    code: "PT422",
    message: v(
      "Esta mudança de estado não é permitida.",
      "Esta mudança de status não é permitida.",
    ),
  },
  material_locked: {
    code: "PT422",
    message: v(
      "O material já foi aprovado ou retirado e não pode ser alterado.",
      "O material já foi aprovado ou retirado e não pode ser alterado.",
    ),
  },
  no_account: {
    code: "PT422",
    message: v(
      "Não tem uma organização de que seja titular para abrir pedidos de suporte.",
      "Você não tem uma organização da qual seja titular para abrir chamados.",
    ),
  },
  no_rule_set: {
    code: "PT422",
    message: v(
      "Não há regras de comissão aprovadas para esta moeda.",
      "Não há regras de comissão aprovadas para esta moeda.",
    ),
  },
  opportunity_not_eligible: {
    code: "PT422",
    message: v(
      "A oportunidade não está aberta ou é de outro produto.",
      "A oportunidade não está aberta ou é de outro produto.",
    ),
  },
  rule_set_empty: {
    code: "PT422",
    message: v(
      "Acrescente pelo menos uma regra antes de aprovar.",
      "Adicione pelo menos uma regra antes de aprovar.",
    ),
  },
  rule_set_locked: {
    code: "PT422",
    message: v("Só os rascunhos podem ser alterados.", "Só os rascunhos podem ser alterados."),
  },
  too_many_open_demos: {
    code: "PT429",
    message: v(
      "Atingiu o limite de demonstrações em aberto.",
      "Você atingiu o limite de demonstrações em aberto.",
    ),
  },
  // Integração comercial HCM (M9 / WC.INT-HCM)
  invalid_employees: {
    code: "22023",
    message: v(
      "Indique o número de colaboradores (1 a 100 000).",
      "Informe o número de colaboradores (1 a 100 000).",
    ),
  },
  invalid_period: {
    code: "22023",
    message: v("Escolha um período preferido.", "Escolha um período preferido."),
  },
  invalid_preferred_date: {
    code: "22023",
    message: v(
      "Indique uma data a partir de hoje (até 180 dias).",
      "Informe uma data a partir de hoje (até 180 dias).",
    ),
  },
  invalid_simulation: {
    code: "22023",
    message: v(
      "A simulação não é válida. Refaça-a e tente novamente.",
      "A simulação não é válida. Refaça-a e tente novamente.",
    ),
  },
  invalid_schedule: {
    code: "22023",
    message: v(
      "Indique uma data e hora futuras (até 180 dias).",
      "Informe uma data e hora futuras (até 180 dias).",
    ),
  },
  feedback_not_eligible: {
    code: "PT422",
    message: v(
      "A avaliação só fica disponível depois da demonstração ou do envio da proposta.",
      "A avaliação só fica disponível depois da demonstração ou do envio da proposta.",
    ),
  },
  not_yet_held: {
    code: "PT422",
    message: v(
      "A demonstração só pode ser marcada como realizada depois da data agendada.",
      "A demonstração só pode ser marcada como realizada depois da data agendada.",
    ),
  },
};

const RETRYABLE: ReadonlySet<PortalErrorKind> = new Set([
  "rate_limited",
  "unavailable",
  "conflict",
]);

function build(kind: PortalErrorKind, reason: PortalErrorReason | null = null): PortalError {
  return {
    kind,
    reason,
    message: reason ? REASONS[reason].message : KIND_MESSAGES[kind],
    retryable: RETRYABLE.has(kind),
  };
}

function readString(source: object, key: string): string | null {
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function isNetworkFailure(error: object): boolean {
  if (error instanceof TypeError) return true; // `fetch` falhado
  const name = readString(error, "name");
  return name === "AbortError" || name === "TimeoutError";
}

/** Converte qualquer erro (PostgrestError, erro de rede, desconhecido) num `PortalError`. */
export function mapPortalError(error: unknown): PortalError {
  if (!error || typeof error !== "object") return build("unexpected");
  if (isNetworkFailure(error)) return build("unavailable");

  const code = readString(error, "code");
  if (!code) return build("unexpected");

  const postgrestKind = KIND_BY_POSTGREST[code];
  if (postgrestKind) return build(postgrestKind);

  const kind = KIND_BY_SQLSTATE[code];
  if (!kind) return build("unexpected");

  // O `message` da base só é usado como chave numa lista fechada; nunca é devolvido.
  const raw = readString(error, "message");
  if (raw && Object.hasOwn(REASONS, raw)) {
    const reason = raw as PortalErrorReason;
    if (REASONS[reason].code === code) return build(kind, reason);
  }
  return build(kind);
}
