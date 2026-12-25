/**
 * Tipos gerados a partir da base Supabase LOCAL (esquema `public`). Não editar à mão.
 *
 * Regenerar após cada migração:
 *   npx.cmd supabase gen types --lang typescript --schema public > src/lib/supabase/database.types.ts
 *   npx.cmd prettier --write src/lib/supabase/database.types.ts
 * (e voltar a acrescentar este cabeçalho).
 *
 * Descrevem a ESTRUTURA das tabelas, não os privilégios: por exemplo, `ticket_events.evidence_ref`
 * aparece no tipo `Row`, mas a M3 não concede SELECT dessa coluna. As leituras usam listas de
 * colunas explícitas; nunca `select("*")`.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      account_members: {
        Row: {
          account_id: string;
          can_view_all_tickets: boolean;
          created_at: string;
          invited_by: string | null;
          member_role: Database["public"]["Enums"]["member_role"];
          revoked_at: string | null;
          revoked_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          can_view_all_tickets?: boolean;
          created_at?: string;
          invited_by?: string | null;
          member_role?: Database["public"]["Enums"]["member_role"];
          revoked_at?: string | null;
          revoked_by?: string | null;
          user_id: string;
        };
        Update: {
          account_id?: string;
          can_view_all_tickets?: boolean;
          created_at?: string;
          invited_by?: string | null;
          member_role?: Database["public"]["Enums"]["member_role"];
          revoked_at?: string | null;
          revoked_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_members_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_members_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_members_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      accounts: {
        Row: {
          country: string | null;
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          sector: string | null;
          status: Database["public"]["Enums"]["account_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          name: string;
          sector?: string | null;
          status?: Database["public"]["Enums"]["account_status"];
          updated_at?: string;
        };
        Update: {
          country?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          name?: string;
          sector?: string | null;
          status?: Database["public"]["Enums"]["account_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "accounts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          id: string;
          kind: Database["public"]["Enums"]["profile_kind"];
          locale: string;
          phone: string | null;
          status: Database["public"]["Enums"]["profile_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string | null;
          id: string;
          kind?: Database["public"]["Enums"]["profile_kind"];
          locale?: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["profile_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["profile_kind"];
          locale?: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["profile_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      ticket_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          event_type: Database["public"]["Enums"]["ticket_event_type"];
          evidence_ref: string | null;
          from_status: Database["public"]["Enums"]["ticket_status"] | null;
          id: number;
          reason: string | null;
          ticket_id: string;
          to_status: Database["public"]["Enums"]["ticket_status"] | null;
          visibility: Database["public"]["Enums"]["event_visibility"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          event_type: Database["public"]["Enums"]["ticket_event_type"];
          evidence_ref?: string | null;
          from_status?: Database["public"]["Enums"]["ticket_status"] | null;
          id?: never;
          reason?: string | null;
          ticket_id: string;
          to_status?: Database["public"]["Enums"]["ticket_status"] | null;
          visibility: Database["public"]["Enums"]["event_visibility"];
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          event_type?: Database["public"]["Enums"]["ticket_event_type"];
          evidence_ref?: string | null;
          from_status?: Database["public"]["Enums"]["ticket_status"] | null;
          id?: never;
          reason?: string | null;
          ticket_id?: string;
          to_status?: Database["public"]["Enums"]["ticket_status"] | null;
          visibility?: Database["public"]["Enums"]["event_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "ticket_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_events_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_internal_notes: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: number;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: never;
          ticket_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: never;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_internal_notes_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_internal_notes_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_messages: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: number;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: never;
          ticket_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: never;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_messages_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          account_id: string;
          assigned_operator_id: string | null;
          closed_at: string | null;
          created_at: string;
          description: string;
          id: string;
          reference: string;
          requester_id: string;
          status: Database["public"]["Enums"]["ticket_status"];
          subject: string;
          type: Database["public"]["Enums"]["ticket_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          assigned_operator_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          description: string;
          id?: string;
          reference: string;
          requester_id: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject: string;
          type: Database["public"]["Enums"]["ticket_type"];
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          assigned_operator_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          reference?: string;
          requester_id?: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject?: string;
          type?: Database["public"]["Enums"]["ticket_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_assigned_operator_id_fkey";
            columns: ["assigned_operator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_requester_member_fk";
            columns: ["account_id", "requester_id"];
            isOneToOne: false;
            referencedRelation: "account_members";
            referencedColumns: ["account_id", "user_id"];
          },
        ];
      };
      user_roles: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          id: number;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          id?: never;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          id?: never;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["staff_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_account_invitation: { Args: { p_invitation_id: string }; Returns: string };
      account_capacity_requests: {
        Args: { p_account_id: string };
        Returns: {
          created_at: string;
          current_total: number;
          decided_at: string;
          id: string;
          reference: string;
          requested_total: number;
          service_name: string;
          status: string;
          subscription_id: string;
          ticket_id: string;
        }[];
      };
      account_documents_list: {
        Args: { p_account_id: string };
        Returns: {
          category: string;
          created_at: string;
          file_available: boolean;
          id: string;
          title: string;
          visibility: string;
        }[];
      };
      account_invitations_overview: {
        Args: { p_account_id: string };
        Returns: {
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          state: string;
        }[];
      };
      account_members_overview: {
        Args: { p_account_id: string };
        Returns: {
          can_view_all_tickets: boolean;
          full_name: string;
          is_self: boolean;
          joined_at: string;
          member_role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        }[];
      };
      account_subscriptions_list: {
        Args: { p_account_id: string };
        Returns: {
          ends_on: string;
          id: string;
          licenses_total: number;
          licenses_used: number;
          pending_request: boolean;
          plan: string;
          product: string;
          service_code: string;
          service_name: string;
          starts_on: string;
          status: string;
          synthetic: boolean;
          unit: string;
        }[];
      };
      add_internal_note: { Args: { p_body: string; p_ticket_id: string }; Returns: number };
      add_ticket_message: { Args: { p_body: string; p_ticket_id: string }; Returns: number };
      admin_audit_log: {
        Args: { p_entity_id?: string; p_entity_type?: string; p_limit?: number; p_since?: string };
        Returns: {
          action: string;
          actor_aal: string;
          actor_id: string;
          after: Json;
          before: Json;
          entity_id: string;
          entity_type: string;
          id: number;
          occurred_at: string;
        }[];
      };
      admin_cancel_staff_provisioning: { Args: { p_provisioning_id: number }; Returns: undefined };
      admin_capacity_requests: {
        Args: { p_only_pending?: boolean };
        Returns: {
          account_id: string;
          account_name: string;
          created_at: string;
          current_total: number;
          id: string;
          justification: string;
          reference: string;
          requested_total: number;
          service_name: string;
          status: string;
        }[];
      };
      admin_create_team: {
        Args: { p_code: string; p_name: string; p_product: string };
        Returns: string;
      };
      admin_decide_capacity_request: {
        Args: { p_decision: string; p_note: string; p_request_id: string };
        Returns: undefined;
      };
      admin_grant_role_assignment: {
        Args: { p_reason: string; p_role_code: string; p_team_id: string; p_user_id: string };
        Returns: string;
      };
      admin_provision_staff: { Args: { p_email: string }; Returns: number };
      admin_register_document: {
        Args: { p_account_id: string; p_category: string; p_title: string; p_visibility: string };
        Returns: string;
      };
      admin_remove_misclassified_registration: {
        Args: { p_provisioning_id: number; p_user_id: string };
        Returns: Json;
      };
      admin_revoke_role_assignment: {
        Args: { p_assignment_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_role_assignments_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          full_name: string;
          granted_at: string;
          id: string;
          reason: string;
          role_code: string;
          role_label: string;
          team_code: string;
          user_id: string;
        }[];
      };
      admin_set_profile_status: {
        Args: { p_status: Database["public"]["Enums"]["profile_status"]; p_user_id: string };
        Returns: undefined;
      };
      admin_set_team_active: {
        Args: { p_active: boolean; p_reason: string; p_team_id: string };
        Returns: undefined;
      };
      admin_set_team_member: {
        Args: { p_active: boolean; p_team_id: string; p_user_id: string };
        Returns: undefined;
      };
      admin_staff_directory: {
        Args: Record<PropertyKey, never>;
        Returns: {
          base_roles: string[];
          full_name: string;
          team_codes: string[];
          user_id: string;
        }[];
      };
      admin_staff_provisioning_status: {
        Args: { p_provisioning_id: number };
        Returns: {
          consumed_user_id: string;
          created_at: string;
          email_masked: string;
          expires_at: string;
          id: number;
          provisioned_by_me: boolean;
          state: string;
        }[];
      };
      admin_teams_overview: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          code: string;
          id: string;
          member_count: number;
          name: string;
          product: string;
        }[];
      };
      admin_upsert_subscription: {
        Args: {
          p_account_id: string;
          p_licenses_total: number;
          p_licenses_used: number;
          p_plan: string;
          p_service_code: string;
          p_status: string;
        };
        Returns: string;
      };
      admin_withdraw_document: { Args: { p_document_id: string }; Returns: undefined };
      assign_ticket: { Args: { p_operator_id?: string; p_ticket_id: string }; Returns: Json };
      change_ticket_status: {
        Args: {
          p_evidence_ref?: string;
          p_expected_status?: Database["public"]["Enums"]["ticket_status"];
          p_reason?: string;
          p_ticket_id: string;
          p_to_status: Database["public"]["Enums"]["ticket_status"];
        };
        Returns: Json;
      };
      create_account_ticket: {
        Args: {
          p_account_id: string;
          p_description: string;
          p_subject: string;
          p_type: Database["public"]["Enums"]["ticket_type"];
        };
        Returns: Json;
      };
      create_organization: {
        Args: { p_country?: string; p_name: string; p_sector?: string };
        Returns: string;
      };
      create_ticket: {
        Args: {
          p_description: string;
          p_subject: string;
          p_type: Database["public"]["Enums"]["ticket_type"];
        };
        Returns: Json;
      };
      decline_account_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      grant_role: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"]; p_user_id: string };
        Returns: number;
      };
      invite_account_member: { Args: { p_account_id: string; p_email: string }; Returns: string };
      mark_notifications_read: { Args: { p_ticket_id?: string }; Returns: undefined };
      my_account_invitations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_name: string;
          created_at: string;
          expires_at: string;
          id: string;
        }[];
      };
      my_notifications: {
        Args: { p_limit?: number };
        Returns: {
          kind: string;
          occurred_at: string;
          reference: string;
          subject: string;
          ticket_id: string;
          unread: boolean;
        }[];
      };
      my_organizations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          country: string;
          joined_at: string;
          member_role: Database["public"]["Enums"]["member_role"];
          name: string;
          sector: string;
        }[];
      };
      pb_admin_commission_approve: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_commission_calculate: {
        Args: { p_expected_version: number; p_id: string };
        Returns: Json;
      };
      pb_admin_commission_void: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_commissions: { Args: { p_status: string }; Returns: Json };
      pb_admin_complete_demo: { Args: { p_expected_version: number; p_id: string }; Returns: Json };
      pb_admin_complete_mfa_recovery: { Args: { p_id: string }; Returns: Json };
      pb_admin_decide_mfa_recovery: {
        Args: { p_approve: boolean; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_demo_env_upsert: {
        Args: {
          p_active: boolean;
          p_code: string;
          p_name: string;
          p_product: string;
          p_url: string;
        };
        Returns: Json;
      };
      pb_admin_demo_envs: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_admin_demos: { Args: { p_status: string }; Returns: Json };
      pb_admin_material_approve: {
        Args: { p_expected_version: number; p_id: string };
        Returns: Json;
      };
      pb_admin_material_create: {
        Args: {
          p_audience: string;
          p_kind: string;
          p_pass_pct: number;
          p_products: string[];
          p_summary: string;
          p_title: string;
          p_url: string;
        };
        Returns: Json;
      };
      pb_admin_material_retire: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_materials: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_admin_mfa_recoveries: { Args: { p_only_open: boolean }; Returns: Json };
      pb_admin_mfa_recovery_ticket: { Args: { p_id: string }; Returns: Json };
      pb_admin_quiz_add: {
        Args: {
          p_correct_index: number;
          p_material_id: string;
          p_options: string[];
          p_prompt: string;
        };
        Returns: Json;
      };
      pb_admin_refuse_demo: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_revoke_partner_mfa: {
        Args: { p_partner_id: string; p_reason: string };
        Returns: Json;
      };
      pb_admin_rule_line_add: {
        Args: {
          p_product: string;
          p_rate_pct: number;
          p_rule_set_id: string;
          p_service_code: string;
          p_tier_min: number;
        };
        Returns: Json;
      };
      pb_admin_rule_line_remove: { Args: { p_line_id: string }; Returns: Json };
      pb_admin_rule_set_approve: {
        Args: { p_reason: string; p_rule_set_id: string };
        Returns: Json;
      };
      pb_admin_rule_set_create: { Args: { p_currency: string; p_notes: string }; Returns: Json };
      pb_admin_rule_sets: { Args: { p_currency: string }; Returns: Json };
      pb_admin_schedule_demo: {
        Args: {
          p_env_id: string;
          p_expected_version: number;
          p_id: string;
          p_scheduled_at: string;
        };
        Returns: Json;
      };
      pb_cancel_demo: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: Json;
      };
      pb_mfa_status: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_my_commission_terms: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_my_commissions: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_my_demos: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_my_library: { Args: { p_product: string }; Returns: Json };
      pb_my_support: { Args: Record<PropertyKey, never>; Returns: Json };
      pb_open_support: {
        Args: {
          p_category: string;
          p_description: string;
          p_idempotency_key: string;
          p_impact: string;
          p_kind: string;
          p_service_code: string;
          p_subject: string;
          p_urgency: string;
        };
        Returns: Json;
      };
      pb_request_demo: {
        Args: {
          p_notes: string;
          p_opportunity_id: string;
          p_preferred_at: string;
          p_product: string;
        };
        Returns: Json;
      };
      pb_request_mfa_recovery: { Args: { p_reason: string }; Returns: Json };
      pb_training: { Args: { p_material_id: string }; Returns: Json };
      pb_training_start: { Args: { p_material_id: string }; Returns: Json };
      pb_training_submit: { Args: { p_answers: number[]; p_material_id: string }; Returns: Json };
      pt_admin_assign_prospect: {
        Args: { p_partner_id: string; p_prospect_id: string; p_reason: string };
        Returns: undefined;
      };
      pt_admin_conflicts: {
        Args: { p_only_open?: boolean };
        Returns: {
          claimant_name: string;
          claimant_partner_id: string;
          claimed_name: string;
          claimed_tax_id: string;
          company_name: string;
          country: string;
          created_at: string;
          decided_at: string;
          decision_reason: string;
          holder_name: string;
          holder_open_opportunities: number;
          holder_partner_id: string;
          id: string;
          prospect_id: string;
          status: string;
          tax_id: string;
        }[];
      };
      pt_admin_decide_agreement: {
        Args: {
          p_approve: boolean;
          p_id: string;
          p_reason: string;
          p_signature_confirmed: boolean;
        };
        Returns: undefined;
      };
      pt_admin_decide_partner: {
        Args: { p_approve: boolean; p_expected_version: number; p_id: string; p_reason: string };
        Returns: undefined;
      };
      pt_admin_decide_proposal: {
        Args: { p_approve: boolean; p_expected_version: number; p_id: string; p_reason: string };
        Returns: undefined;
      };
      pt_admin_partner: { Args: { p_id: string }; Returns: Json };
      pt_admin_partners: {
        Args: { p_status?: string };
        Returns: {
          applied_at: string;
          contract_valid: boolean;
          country: string;
          decided_at: string;
          display_name: string;
          id: string;
          nda_valid: boolean;
          open_conflicts: number;
          open_opportunities: number;
          pending_proposals: number;
          prospects: number;
          sector: string;
          status: string;
          version: number;
        }[];
      };
      pt_admin_proposals: {
        Args: { p_status?: string };
        Returns: {
          company_name: string;
          currency: string;
          decided_at: string;
          id: string;
          opportunity_id: string;
          opportunity_reference: string;
          partner_id: string;
          partner_name: string;
          product: string;
          reference: string;
          status: string;
          submitted_at: string;
          title: string;
          total: number;
          version: number;
        }[];
      };
      pt_admin_prospects: {
        Args: { p_status?: string };
        Returns: {
          company_name: string;
          country: string;
          created_at: string;
          id: string;
          partner_id: string;
          partner_name: string;
          partner_status: string;
          released_at: string;
          status: string;
          tax_id: string;
        }[];
      };
      pt_admin_publish_price: {
        Args: { p_currency: string; p_service_code: string; p_unit_price: number };
        Returns: string;
      };
      pt_admin_register_agreement: {
        Args: {
          p_kind: string;
          p_partner_id: string;
          p_reference: string;
          p_valid_from: string;
          p_valid_until: string;
          p_version_label: string;
        };
        Returns: string;
      };
      pt_admin_resolve_conflict: {
        Args: { p_decision: string; p_id: string; p_reason: string };
        Returns: undefined;
      };
      pt_admin_revoke_agreement: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      pt_admin_set_partner_status: {
        Args: { p_expected_version: number; p_id: string; p_reason: string; p_to: string };
        Returns: Json;
      };
      pt_apply: {
        Args: {
          p_country: string;
          p_display_name: string;
          p_presentation: string;
          p_sector: string;
        };
        Returns: string;
      };
      pt_cancel_proposal: {
        Args: { p_expected_version: number; p_id: string; p_reason: string };
        Returns: undefined;
      };
      pt_create_opportunity: {
        Args: {
          p_estimated_value: number;
          p_product: string;
          p_prospect_id: string;
          p_title: string;
        };
        Returns: string;
      };
      pt_create_proposal: { Args: { p_opportunity_id: string }; Returns: string };
      pt_my_agreements: {
        Args: Record<PropertyKey, never>;
        Returns: {
          decided_at: string;
          id: string;
          in_force: boolean;
          kind: string;
          reference: string;
          signature_confirmed: boolean;
          status: string;
          valid_from: string;
          valid_until: string;
          version_label: string;
        }[];
      };
      pt_my_opportunities: {
        Args: Record<PropertyKey, never>;
        Returns: {
          company_name: string;
          currency: string;
          estimated_value: number;
          id: string;
          product: string;
          prospect_id: string;
          reference: string;
          stage: string;
          title: string;
          updated_at: string;
          version: number;
        }[];
      };
      pt_my_partner: { Args: Record<PropertyKey, never>; Returns: Json };
      pt_my_prospects: {
        Args: Record<PropertyKey, never>;
        Returns: {
          company_name: string;
          country: string;
          created_at: string;
          id: string;
          open_opportunities: number;
          tax_id: string;
        }[];
      };
      pt_opportunity: { Args: { p_id: string }; Returns: Json };
      pt_price_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          currency: string;
          price_id: string;
          product: string;
          published_at: string;
          service_code: string;
          service_name: string;
          unit: string;
          unit_price: number;
          version: number;
        }[];
      };
      pt_proposal: { Args: { p_id: string }; Returns: Json };
      pt_register_prospect: {
        Args: { p_company_name: string; p_country: string; p_tax_id: string };
        Returns: Json;
      };
      pt_set_opportunity_stage: {
        Args: { p_expected_version: number; p_id: string; p_reason: string; p_to: string };
        Returns: undefined;
      };
      pt_set_proposal_line: {
        Args: {
          p_expected_version: number;
          p_proposal_id: string;
          p_quantity: number;
          p_service_code: string;
        };
        Returns: number;
      };
      pt_submit_proposal: {
        Args: { p_expected_version: number; p_id: string };
        Returns: undefined;
      };
      remove_account_member: {
        Args: { p_account_id: string; p_user_id: string };
        Returns: undefined;
      };
      reopen_ticket: { Args: { p_reason: string; p_ticket_id: string }; Returns: Json };
      request_capacity_increase: {
        Args: { p_justification: string; p_requested_total: number; p_subscription_id: string };
        Returns: Json;
      };
      revoke_account_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      revoke_role: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"]; p_user_id: string };
        Returns: undefined;
      };
      role_catalog_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          code: string;
          description: string;
          label: string;
          scope: string;
        }[];
      };
      sd_add_note: { Args: { p_body: string; p_ticket_id: string }; Returns: number };
      sd_admin_account_support: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          account_name: string;
          calendar_code: string;
          configured: boolean;
          country: string;
          tier: string;
        }[];
      };
      sd_admin_add_holiday: {
        Args: { p_calendar: string; p_day: string; p_name: string };
        Returns: undefined;
      };
      sd_admin_publish_sla_policy: {
        Args: {
          p_note: string;
          p_pause_on_customer_wait: boolean;
          p_targets: Json;
          p_tier: string;
        };
        Returns: Json;
      };
      sd_admin_remove_holiday: { Args: { p_calendar: string; p_day: string }; Returns: undefined };
      sd_admin_services: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          code: string;
          default_team_id: string;
          description: string;
          name: string;
          product: string;
          sort_order: number;
          team_name: string;
        }[];
      };
      sd_admin_set_account_support: {
        Args: { p_account_id: string; p_calendar: string; p_tier: string };
        Returns: undefined;
      };
      sd_admin_upsert_service: {
        Args: {
          p_active: boolean;
          p_code: string;
          p_default_team_id: string;
          p_description: string;
          p_name: string;
          p_product: string;
        };
        Returns: undefined;
      };
      sd_agent_context: { Args: Record<PropertyKey, never>; Returns: Json };
      sd_agent_reply: { Args: { p_body: string; p_ticket_id: string }; Returns: number };
      sd_assign: {
        Args: {
          p_assignee_id: string;
          p_expected_version: number;
          p_reason: string;
          p_team_id: string;
          p_ticket_id: string;
        };
        Returns: number;
      };
      sd_assignable_agents: {
        Args: { p_team_id?: string; p_ticket_id: string };
        Returns: {
          full_name: string;
          user_id: string;
        }[];
      };
      sd_calendars_overview: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          holidays: Json;
          name: string;
          timezone: string;
          work_days: number[];
          work_end: string;
          work_start: string;
        }[];
      };
      sd_client_cancel: { Args: { p_reason: string; p_ticket_id: string }; Returns: undefined };
      sd_client_confirm: { Args: { p_ticket_id: string }; Returns: undefined };
      sd_client_events: {
        Args: { p_ticket_id: string };
        Returns: {
          created_at: string;
          event_type: string;
          to_status: string;
        }[];
      };
      sd_client_reopen: { Args: { p_reason: string; p_ticket_id: string }; Returns: undefined };
      sd_client_reply: { Args: { p_body: string; p_ticket_id: string }; Returns: number };
      sd_client_ticket: { Args: { p_ticket_id: string }; Returns: Json };
      sd_close: { Args: { p_expected_version: number; p_ticket_id: string }; Returns: number };
      sd_create_ticket: {
        Args: {
          p_account_id: string;
          p_category: string;
          p_description: string;
          p_idempotency_key: string;
          p_impact: string;
          p_kind: string;
          p_service_code: string;
          p_subject: string;
          p_urgency: string;
        };
        Returns: Json;
      };
      sd_dashboard: {
        Args: { p_days?: number; p_product?: string; p_team_id?: string };
        Returns: Json;
      };
      sd_escalate: {
        Args: {
          p_expected_version: number;
          p_reason: string;
          p_ticket_id: string;
          p_to_level: number;
        };
        Returns: number;
      };
      sd_kb_archive: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      sd_kb_article: {
        Args: { p_slug: string };
        Returns: {
          body: string;
          product: string;
          published_at: string;
          slug: string;
          title: string;
          version: number;
          visibility: string;
        }[];
      };
      sd_kb_review: {
        Args: { p_approve: boolean; p_id: string; p_note: string };
        Returns: undefined;
      };
      sd_kb_save: {
        Args: {
          p_body: string;
          p_id: string;
          p_product: string;
          p_slug: string;
          p_title: string;
          p_visibility: string;
        };
        Returns: string;
      };
      sd_kb_search: {
        Args: { p_product?: string; p_query?: string };
        Returns: {
          excerpt: string;
          product: string;
          published_at: string;
          slug: string;
          title: string;
          visibility: string;
        }[];
      };
      sd_kb_staff_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_name: string;
          body: string;
          id: string;
          is_author: boolean;
          product: string;
          review_note: string;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
          version: number;
          visibility: string;
        }[];
      };
      sd_kb_submit: { Args: { p_id: string }; Returns: undefined };
      sd_link_incident: {
        Args: { p_parent_id: string; p_reason: string; p_ticket_id: string };
        Returns: undefined;
      };
      sd_mark_notifications_read: { Args: { p_id?: number }; Returns: number };
      sd_my_notifications: {
        Args: { p_limit?: number };
        Returns: {
          created_at: string;
          id: number;
          kind: string;
          reference: string;
          ticket_id: string;
          unread: boolean;
        }[];
      };
      sd_my_tickets: {
        Args: { p_account_id: string };
        Returns: {
          created_at: string;
          id: string;
          kind: string;
          priority: string;
          product: string;
          reference: string;
          service_name: string;
          status: string;
          subject: string;
          updated_at: string;
        }[];
      };
      sd_public_messages: {
        Args: { p_ticket_id: string };
        Returns: {
          author_name: string;
          body: string;
          created_at: string;
          from_staff: boolean;
          id: number;
          is_own: boolean;
        }[];
      };
      sd_queue: {
        Args: { p_limit?: number; p_product?: string; p_team_id?: string; p_view?: string };
        Returns: {
          account_name: string;
          assignee_id: string;
          assignee_name: string;
          created_at: string;
          due_at: string;
          id: string;
          kind: string;
          priority: string;
          priority_validated: boolean;
          product: string;
          reference: string;
          sla_state: string;
          status: string;
          subject: string;
          support_level: number;
          team_id: string;
          team_name: string;
          updated_at: string;
        }[];
      };
      sd_resolve: {
        Args: { p_expected_version: number; p_solution: string; p_ticket_id: string };
        Returns: number;
      };
      sd_service_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          description: string;
          name: string;
          product: string;
        }[];
      };
      sd_set_status: {
        Args: { p_expected_version: number; p_reason: string; p_ticket_id: string; p_to: string };
        Returns: number;
      };
      sd_sla_policies: {
        Args: Record<PropertyKey, never>;
        Returns: {
          first_response_amount: number;
          first_response_unit: string;
          is_current: boolean;
          pause_on_customer_wait: boolean;
          policy_id: string;
          priority: string;
          published_at: string;
          resolution_amount: number;
          resolution_unit: string;
          tier: string;
          version: number;
        }[];
      };
      sd_sla_scan: { Args: Record<PropertyKey, never>; Returns: number };
      sd_staff_cancel: { Args: { p_reason: string; p_ticket_id: string }; Returns: undefined };
      sd_staff_reopen: { Args: { p_reason: string; p_ticket_id: string }; Returns: undefined };
      sd_staff_ticket: { Args: { p_ticket_id: string }; Returns: Json };
      sd_staff_timeline: {
        Args: { p_ticket_id: string };
        Returns: {
          actor_name: string;
          body: string;
          created_at: string;
          detail: Json;
          entry: string;
          entry_id: number;
          event_type: string;
          from_status: string;
          to_status: string;
          visibility: string;
        }[];
      };
      sd_submit_survey: {
        Args: { p_comment: string; p_rating: number; p_ticket_id: string };
        Returns: undefined;
      };
      sd_teams: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          id: string;
          name: string;
          product: string;
        }[];
      };
      sd_triage: {
        Args: {
          p_expected_version: number;
          p_impact: string;
          p_priority: string;
          p_reason: string;
          p_ticket_id: string;
          p_urgency: string;
        };
        Returns: number;
      };
      service_catalog_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          description: string;
          name: string;
          product: string;
          synthetic: boolean;
          unit: string;
        }[];
      };
      set_member_ticket_access: {
        Args: { p_account_id: string; p_allowed: boolean; p_user_id: string };
        Returns: undefined;
      };
      staff_ticket_events: {
        Args: { p_ticket_id: string };
        Returns: {
          actor_id: string | null;
          created_at: string;
          event_type: Database["public"]["Enums"]["ticket_event_type"];
          evidence_ref: string | null;
          from_status: Database["public"]["Enums"]["ticket_status"] | null;
          id: number;
          reason: string | null;
          ticket_id: string;
          to_status: Database["public"]["Enums"]["ticket_status"] | null;
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
        SetofOptions: {
          from: "*";
          to: "ticket_events";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      wc_admin_commercial: { Args: { p_ticket_id: string }; Returns: Json };
      wc_admin_demos: { Args: { p_status?: string }; Returns: Json };
      wc_admin_feedback_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      wc_admin_set_demo: {
        Args: {
          p_expected_version: number;
          p_note: string;
          p_reason: string;
          p_scheduled_at: string;
          p_ticket_id: string;
          p_to: string;
        };
        Returns: Json;
      };
      wc_my_commercial: { Args: { p_ticket_id: string }; Returns: Json };
      wc_request_demo: {
        Args: {
          p_account_id: string;
          p_country: string;
          p_employees: number;
          p_message: string;
          p_preferred_from: string;
          p_preferred_period: string;
        };
        Returns: Json;
      };
      wc_request_proposal: {
        Args: { p_account_id: string; p_message: string; p_simulation: Json };
        Returns: Json;
      };
      wc_submit_feedback: {
        Args: {
          p_comment: string;
          p_demo: number;
          p_product: number;
          p_service: number;
          p_ticket_id: string;
        };
        Returns: undefined;
      };
      web_admin_campaign_stats: { Args: { p_days: number }; Returns: Json };
      web_admin_campaigns: { Args: Record<PropertyKey, never>; Returns: Json };
      web_admin_faq: { Args: Record<PropertyKey, never>; Returns: Json };
      web_admin_feedback: { Args: { p_status?: string }; Returns: Json };
      web_admin_feedback_detail: { Args: { p_id: string }; Returns: Json };
      web_admin_media: { Args: Record<PropertyKey, never>; Returns: Json };
      web_admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json };
      web_admin_moderate_review: {
        Args: { p_action: string; p_expected_version: number; p_id: string; p_text: string };
        Returns: Json;
      };
      web_admin_reviews: { Args: { p_status?: string }; Returns: Json };
      web_admin_save_campaign: {
        Args: { p_data: Json; p_expected_version: number; p_id: string };
        Returns: Json;
      };
      web_admin_save_faq: {
        Args: { p_data: Json; p_expected_version: number; p_id: string };
        Returns: Json;
      };
      web_admin_save_media: {
        Args: { p_data: Json; p_expected_version: number; p_id: string };
        Returns: Json;
      };
      web_admin_update_feedback: {
        Args: {
          p_assign_self: boolean;
          p_expected_version: number;
          p_id: string;
          p_note: string;
          p_note_public: boolean;
          p_priority: string;
          p_resolution: string;
          p_sd_reference: string;
          p_status: string;
        };
        Returns: Json;
      };
      web_client_media: { Args: { p_product: string }; Returns: Json };
      web_faq_vote: { Args: { p_key: string; p_useful: boolean }; Returns: Json };
      web_feedback_reply: { Args: { p_id: string; p_message: string }; Returns: Json };
      web_feedback_sd_link: { Args: { p_id: string }; Returns: Json };
      web_my_feedback: { Args: Record<PropertyKey, never>; Returns: Json };
      web_my_feedback_detail: { Args: { p_id: string }; Returns: Json };
      web_my_reviews: { Args: Record<PropertyKey, never>; Returns: Json };
      web_public_campaigns: {
        Args: { p_market: string; p_position: string; p_product: string };
        Returns: Json;
      };
      web_public_faq: { Args: Record<PropertyKey, never>; Returns: Json };
      web_public_media: { Args: { p_product: string }; Returns: Json };
      web_public_reviews: { Args: { p_product: string }; Returns: Json };
      web_submit_feedback: {
        Args: {
          p_account_id: string;
          p_company: string;
          p_consent_contact: boolean;
          p_consent_privacy: boolean;
          p_contact_name: string;
          p_description: string;
          p_kind: string;
          p_phone: string;
          p_product: string;
          p_subject: string;
        };
        Returns: Json;
      };
      web_submit_review: {
        Args: {
          p_comment: string;
          p_company: string;
          p_consent: boolean;
          p_display_name: string;
          p_product: string;
          p_rating: number;
        };
        Returns: Json;
      };
      web_track_campaign: { Args: { p_id: string; p_kind: string }; Returns: boolean };
    };
    Enums: {
      account_status: "activa" | "arquivada";
      event_visibility: "cliente" | "interno";
      member_role: "titular" | "membro";
      profile_kind: "cliente" | "interno";
      profile_status: "activo" | "suspenso" | "anonimizado";
      staff_role: "operador" | "admin";
      ticket_event_type:
        | "created"
        | "status_changed"
        | "assigned"
        | "unassigned"
        | "reopened"
        | "message_added"
        | "note_added";
      ticket_status:
        | "recebido"
        | "em_analise"
        | "aguarda_cliente"
        | "em_preparacao_proposta"
        | "proposta_enviada"
        | "aceite"
        | "recusado"
        | "cancelado"
        | "concluido";
      ticket_type:
        | "desenvolvimento_websites"
        | "solucoes_digitais"
        | "consultoria"
        | "gestao"
        | "formacao"
        | "comercio"
        | "demonstracao_core"
        | "acesso_demo"
        | "informacoes_hcm"
        | "pedido_generico";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_status: ["activa", "arquivada"],
      event_visibility: ["cliente", "interno"],
      member_role: ["titular", "membro"],
      profile_kind: ["cliente", "interno"],
      profile_status: ["activo", "suspenso", "anonimizado"],
      staff_role: ["operador", "admin"],
      ticket_event_type: [
        "created",
        "status_changed",
        "assigned",
        "unassigned",
        "reopened",
        "message_added",
        "note_added",
      ],
      ticket_status: [
        "recebido",
        "em_analise",
        "aguarda_cliente",
        "em_preparacao_proposta",
        "proposta_enviada",
        "aceite",
        "recusado",
        "cancelado",
        "concluido",
      ],
      ticket_type: [
        "desenvolvimento_websites",
        "solucoes_digitais",
        "consultoria",
        "gestao",
        "formacao",
        "comercio",
        "demonstracao_core",
        "acesso_demo",
        "informacoes_hcm",
        "pedido_generico",
      ],
    },
  },
} as const;
