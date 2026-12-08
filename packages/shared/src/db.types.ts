export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          after: Json | null;
          at: string;
          before: Json | null;
          entity: string;
          entity_id: string | null;
          id: number;
          reason: string | null;
          audit_kind: string | null;
          audit_params: Json | null;
          audit_row_text: string | null;
        };
        ComputedFields: 'audit_kind' | 'audit_params' | 'audit_row_text';
        Insert: {
          action: string;
          actor_id?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity: string;
          entity_id?: string | null;
          id?: never;
          reason?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity?: string;
          entity_id?: string | null;
          id?: never;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      breaks: {
        Row: {
          client_op_id: string;
          ended_at: string | null;
          id: string;
          profile_id: string;
          shift_id: string;
          started_at: string;
          time_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_op_id: string;
          ended_at?: string | null;
          id?: string;
          profile_id: string;
          shift_id: string;
          started_at: string;
          time_entry_id: string;
        };
        Update: {
          client_op_id?: string;
          ended_at?: string | null;
          id?: string;
          profile_id?: string;
          shift_id?: string;
          started_at?: string;
          time_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'breaks_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'breaks_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'breaks_time_entry_id_fkey';
            columns: ['time_entry_id'];
            isOneToOne: false;
            referencedRelation: 'time_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      certification_types: {
        Row: {
          code: string;
          has_expiry: boolean;
          label_en: string;
          label_it: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          has_expiry?: boolean;
          label_en: string;
          label_it: string;
        };
        Update: {
          code?: string;
          has_expiry?: boolean;
          label_en?: string;
          label_it?: string;
        };
        Relationships: [];
      };
      chat_channels: {
        Row: {
          id: string;
          kind: Database['public']['Enums']['channel_kind'];
          name: string;
          project_id: string | null;
          read_only: boolean;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          kind: Database['public']['Enums']['channel_kind'];
          name: string;
          project_id?: string | null;
          read_only?: boolean;
        };
        Update: {
          id?: string;
          kind?: Database['public']['Enums']['channel_kind'];
          name?: string;
          project_id?: string | null;
          read_only?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_channels_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: true;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_members: {
        Row: {
          channel_id: string;
          last_read_at: string | null;
          last_seen_at: string | null;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel_id: string;
          last_read_at?: string | null;
          last_seen_at?: string | null;
          profile_id: string;
        };
        Update: {
          channel_id?: string;
          last_read_at?: string | null;
          last_seen_at?: string | null;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_members_channel_id_fkey';
            columns: ['channel_id'];
            isOneToOne: false;
            referencedRelation: 'chat_channels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_members_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_messages: {
        Row: {
          author_id: string;
          body: string;
          channel_id: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          channel_id: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          channel_id?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_messages_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_channel_id_fkey';
            columns: ['channel_id'];
            isOneToOne: false;
            referencedRelation: 'chat_channels';
            referencedColumns: ['id'];
          },
        ];
      };
      client_ops: {
        Row: {
          client_op_id: string;
          created_at: string;
          profile_id: string;
          result: NonNullable<Json>;
          rpc: string;
        };
        ComputedFields: never;
        Insert: {
          client_op_id: string;
          created_at?: string;
          profile_id: string;
          result: NonNullable<Json>;
          rpc: string;
        };
        Update: {
          client_op_id?: string;
          created_at?: string;
          profile_id?: string;
          result?: NonNullable<Json>;
          rpc?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_ops_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      dog_handlers: {
        Row: {
          dog_id: string;
          id: string;
          is_primary: boolean;
          profile_id: string;
          valid_from: string;
          valid_to: string | null;
        };
        ComputedFields: never;
        Insert: {
          dog_id: string;
          id?: string;
          is_primary?: boolean;
          profile_id: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Update: {
          dog_id?: string;
          id?: string;
          is_primary?: boolean;
          profile_id?: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'dog_handlers_dog_id_fkey';
            columns: ['dog_id'];
            isOneToOne: false;
            referencedRelation: 'dogs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'dog_handlers_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      dogs: {
        Row: {
          active: boolean;
          id: string;
          name: string;
          notes: string | null;
          olfactory: Database['public']['Enums']['dog_olfactory'];
          owner_id: string | null;
          ownership: Database['public']['Enums']['dog_ownership'];
          patrol: boolean;
          protection: boolean;
          status: Database['public']['Enums']['dog_status'];
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          id?: string;
          name: string;
          notes?: string | null;
          olfactory?: Database['public']['Enums']['dog_olfactory'];
          owner_id?: string | null;
          ownership: Database['public']['Enums']['dog_ownership'];
          patrol?: boolean;
          protection?: boolean;
          status?: Database['public']['Enums']['dog_status'];
        };
        Update: {
          active?: boolean;
          id?: string;
          name?: string;
          notes?: string | null;
          olfactory?: Database['public']['Enums']['dog_olfactory'];
          owner_id?: string | null;
          ownership?: Database['public']['Enums']['dog_ownership'];
          patrol?: boolean;
          protection?: boolean;
          status?: Database['public']['Enums']['dog_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'dogs_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_reports: {
        Row: {
          archive_backed_up_at: string | null;
          archive_downloaded_at: string | null;
          archive_path: string | null;
          archive_status: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          last_nudged_at: string | null;
          period_month: string;
          profile_id: string;
          rejection_reason: string | null;
          sent_at: string | null;
          sent_pdf_path: string | null;
          status: Database['public']['Enums']['report_status'];
        };
        ComputedFields: never;
        Insert: {
          archive_backed_up_at?: string | null;
          archive_downloaded_at?: string | null;
          archive_path?: string | null;
          archive_status?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          last_nudged_at?: string | null;
          period_month: string;
          profile_id: string;
          rejection_reason?: string | null;
          sent_at?: string | null;
          sent_pdf_path?: string | null;
          status?: Database['public']['Enums']['report_status'];
        };
        Update: {
          archive_backed_up_at?: string | null;
          archive_downloaded_at?: string | null;
          archive_path?: string | null;
          archive_status?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          last_nudged_at?: string | null;
          period_month?: string;
          profile_id?: string;
          rejection_reason?: string | null;
          sent_at?: string | null;
          sent_pdf_path?: string | null;
          status?: Database['public']['Enums']['report_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'expense_reports_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expense_reports_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          amount_cents: number;
          category: Database['public']['Enums']['expense_category'];
          created_at: string;
          id: string;
          note: string | null;
          profile_id: string;
          project_id: string;
          receipt_deleted_at: string | null;
          receipt_path: string;
          report_id: string;
          shift_id: string | null;
          spent_on: string;
          status: Database['public']['Enums']['expense_status'];
          vip_advance: boolean;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category: Database['public']['Enums']['expense_category'];
          created_at?: string;
          id?: string;
          note?: string | null;
          profile_id: string;
          project_id: string;
          receipt_deleted_at?: string | null;
          receipt_path: string;
          report_id: string;
          shift_id?: string | null;
          spent_on: string;
          status?: Database['public']['Enums']['expense_status'];
          vip_advance?: boolean;
        };
        Update: {
          amount_cents?: number;
          category?: Database['public']['Enums']['expense_category'];
          created_at?: string;
          id?: string;
          note?: string | null;
          profile_id?: string;
          project_id?: string;
          receipt_deleted_at?: string | null;
          receipt_path?: string;
          report_id?: string;
          shift_id?: string | null;
          spent_on?: string;
          status?: Database['public']['Enums']['expense_status'];
          vip_advance?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_report_id_profile_id_fkey';
            columns: ['report_id', 'profile_id'];
            isOneToOne: false;
            referencedRelation: 'expense_reports';
            referencedColumns: ['id', 'profile_id'];
          },
          {
            foreignKeyName: 'expenses_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      job_runs: {
        Row: {
          job: string;
          ran_at: string;
          run_key: string;
        };
        ComputedFields: never;
        Insert: {
          job: string;
          ran_at?: string;
          run_key: string;
        };
        Update: {
          job?: string;
          ran_at?: string;
          run_key?: string;
        };
        Relationships: [];
      };
      leave_requests: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          end_date: string;
          id: string;
          note: string | null;
          profile_id: string;
          start_date: string;
          status: Database['public']['Enums']['leave_status'];
          leave_payload: Json | null;
        };
        ComputedFields: 'leave_payload';
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          end_date: string;
          id?: string;
          note?: string | null;
          profile_id: string;
          start_date: string;
          status?: Database['public']['Enums']['leave_status'];
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          end_date?: string;
          id?: string;
          note?: string | null;
          profile_id?: string;
          start_date?: string;
          status?: Database['public']['Enums']['leave_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'leave_requests_cancelled_by_fkey';
            columns: ['cancelled_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_requests_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_requests_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      month_closures: {
        Row: {
          closed_at: string;
          closed_by: string;
          month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string;
          closed_by: string;
          month: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
        };
        Update: {
          closed_at?: string;
          closed_by?: string;
          month?: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'month_closures_closed_by_fkey';
            columns: ['closed_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'month_closures_reopened_by_fkey';
            columns: ['reopened_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          payload: NonNullable<Json>;
          profile_id: string;
          pushed_at: string | null;
          read_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          payload?: NonNullable<Json>;
          profile_id: string;
          pushed_at?: string | null;
          read_at?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          payload?: NonNullable<Json>;
          profile_id?: string;
          pushed_at?: string | null;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      operator_certifications: {
        Row: {
          cert_code: string;
          expires_on: string | null;
          id: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          cert_code: string;
          expires_on?: string | null;
          id?: string;
          profile_id: string;
        };
        Update: {
          cert_code?: string;
          expires_on?: string | null;
          id?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'operator_certifications_cert_code_fkey';
            columns: ['cert_code'];
            isOneToOne: false;
            referencedRelation: 'certification_types';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'operator_certifications_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          active: boolean;
          alias: string | null;
          created_at: string;
          email: string;
          first_name: string;
          full_name: string;
          id: string;
          is_k9: boolean;
          last_name: string;
          legal_name: string | null;
          locale: string;
          phone: string | null;
          system_role: Database['public']['Enums']['system_role'];
          updated_at: string;
          works_shifts: boolean;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          alias?: string | null;
          created_at?: string;
          email: string;
          first_name: string;
          full_name: string;
          id: string;
          is_k9?: boolean;
          last_name: string;
          legal_name?: never;
          locale?: string;
          phone?: string | null;
          system_role?: Database['public']['Enums']['system_role'];
          updated_at?: string;
          works_shifts?: boolean;
        };
        Update: {
          active?: boolean;
          alias?: string | null;
          created_at?: string;
          email?: string;
          first_name?: string;
          full_name?: string;
          id?: string;
          is_k9?: boolean;
          last_name?: string;
          legal_name?: never;
          locale?: string;
          phone?: string | null;
          system_role?: Database['public']['Enums']['system_role'];
          updated_at?: string;
          works_shifts?: boolean;
        };
        Relationships: [];
      };
      project_type_requirements: {
        Row: {
          cert_code: string;
          project_type: string;
        };
        ComputedFields: never;
        Insert: {
          cert_code: string;
          project_type: string;
        };
        Update: {
          cert_code?: string;
          project_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'project_type_requirements_cert_code_fkey';
            columns: ['cert_code'];
            isOneToOne: false;
            referencedRelation: 'certification_types';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'project_type_requirements_project_type_fkey';
            columns: ['project_type'];
            isOneToOne: false;
            referencedRelation: 'project_types';
            referencedColumns: ['code'];
          },
        ];
      };
      project_types: {
        Row: {
          code: string;
          is_operational: boolean;
          label_en: string;
          label_it: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          is_operational?: boolean;
          label_en: string;
          label_it: string;
        };
        Update: {
          code?: string;
          is_operational?: boolean;
          label_en?: string;
          label_it?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          active: boolean;
          code_name: string;
          color: Database['public']['Enums']['project_color'];
          id: string;
          lat: number;
          lng: number;
          location_name: string;
          project_type: string;
          radius_m: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code_name: string;
          color: Database['public']['Enums']['project_color'];
          id?: string;
          lat: number;
          lng: number;
          location_name: string;
          project_type: string;
          radius_m?: number;
        };
        Update: {
          active?: boolean;
          code_name?: string;
          color?: Database['public']['Enums']['project_color'];
          id?: string;
          lat?: number;
          lng?: number;
          location_name?: string;
          project_type?: string;
          radius_m?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_project_type_fkey';
            columns: ['project_type'];
            isOneToOne: false;
            referencedRelation: 'project_types';
            referencedColumns: ['code'];
          },
        ];
      };
      push_tokens: {
        Row: {
          id: string;
          platform: string;
          profile_id: string;
          token: string;
          updated_at: string;
          web_keys: Json | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          platform: string;
          profile_id: string;
          token: string;
          updated_at?: string;
          web_keys?: Json | null;
        };
        Update: {
          id?: string;
          platform?: string;
          profile_id?: string;
          token?: string;
          updated_at?: string;
          web_keys?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      settings: {
        Row: {
          key: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      shift_assignments: {
        Row: {
          dog_id: string | null;
          id: string;
          is_team_leader: boolean;
          profile_id: string;
          shift_id: string;
        };
        ComputedFields: never;
        Insert: {
          dog_id?: string | null;
          id?: string;
          is_team_leader?: boolean;
          profile_id: string;
          shift_id: string;
        };
        Update: {
          dog_id?: string | null;
          id?: string;
          is_team_leader?: boolean;
          profile_id?: string;
          shift_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shift_assignments_dog_id_fkey';
            columns: ['dog_id'];
            isOneToOne: false;
            referencedRelation: 'dogs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shift_assignments_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shift_assignments_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      shift_swaps: {
        Row: {
          block_reasons: string[];
          created_at: string;
          decided_at: string | null;
          from_profile: string;
          id: string;
          shift_id: string;
          status: Database['public']['Enums']['swap_status'];
          to_profile: string;
        };
        ComputedFields: never;
        Insert: {
          block_reasons?: string[];
          created_at?: string;
          decided_at?: string | null;
          from_profile: string;
          id?: string;
          shift_id: string;
          status?: Database['public']['Enums']['swap_status'];
          to_profile: string;
        };
        Update: {
          block_reasons?: string[];
          created_at?: string;
          decided_at?: string | null;
          from_profile?: string;
          id?: string;
          shift_id?: string;
          status?: Database['public']['Enums']['swap_status'];
          to_profile?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shift_swaps_from_profile_fkey';
            columns: ['from_profile'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shift_swaps_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shift_swaps_to_profile_fkey';
            columns: ['to_profile'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      shifts: {
        Row: {
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          end_reminder_sent_at: string | null;
          ends_at: string;
          id: string;
          is_open_ended: boolean;
          kind: Database['public']['Enums']['shift_kind'];
          notes: string | null;
          override_lat: number | null;
          override_lng: number | null;
          override_location_name: string | null;
          override_radius_m: number | null;
          project_id: string;
          report_owner_id: string | null;
          requires_k9: boolean;
          service_closed_at: string | null;
          service_closed_by: string | null;
          service_opened_at: string | null;
          service_status: Database['public']['Enums']['service_status'];
          starts_at: string;
          tl_report_notes: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          end_reminder_sent_at?: string | null;
          ends_at: string;
          id?: string;
          is_open_ended?: boolean;
          kind?: Database['public']['Enums']['shift_kind'];
          notes?: string | null;
          override_lat?: number | null;
          override_lng?: number | null;
          override_location_name?: string | null;
          override_radius_m?: number | null;
          project_id: string;
          report_owner_id?: string | null;
          requires_k9?: boolean;
          service_closed_at?: string | null;
          service_closed_by?: string | null;
          service_opened_at?: string | null;
          service_status?: Database['public']['Enums']['service_status'];
          starts_at: string;
          tl_report_notes?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          end_reminder_sent_at?: string | null;
          ends_at?: string;
          id?: string;
          is_open_ended?: boolean;
          kind?: Database['public']['Enums']['shift_kind'];
          notes?: string | null;
          override_lat?: number | null;
          override_lng?: number | null;
          override_location_name?: string | null;
          override_radius_m?: number | null;
          project_id?: string;
          report_owner_id?: string | null;
          requires_k9?: boolean;
          service_closed_at?: string | null;
          service_closed_by?: string | null;
          service_opened_at?: string | null;
          service_status?: Database['public']['Enums']['service_status'];
          starts_at?: string;
          tl_report_notes?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shifts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_report_owner_id_fkey';
            columns: ['report_owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_service_closed_by_fkey';
            columns: ['service_closed_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      sos_alerts: {
        Row: {
          level: string;
          profile_id: string;
          responded_at: string | null;
          response: string | null;
          sos_id: string;
        };
        ComputedFields: never;
        Insert: {
          level: string;
          profile_id: string;
          responded_at?: string | null;
          response?: string | null;
          sos_id: string;
        };
        Update: {
          level?: string;
          profile_id?: string;
          responded_at?: string | null;
          response?: string | null;
          sos_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sos_alerts_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sos_alerts_sos_id_fkey';
            columns: ['sos_id'];
            isOneToOne: false;
            referencedRelation: 'sos_events';
            referencedColumns: ['id'];
          },
        ];
      };
      sos_events: {
        Row: {
          accuracy_m: number | null;
          client_op_id: string;
          closed_reason: string | null;
          created_at: string;
          delayed: boolean;
          device_at: string;
          id: string;
          lat: number | null;
          live_at: string | null;
          lng: number | null;
          position_at: string | null;
          profile_id: string;
          report: string | null;
          report_at: string | null;
          report_by: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          shift_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          client_op_id: string;
          closed_reason?: string | null;
          created_at?: string;
          delayed?: boolean;
          device_at: string;
          id?: string;
          lat?: number | null;
          live_at?: string | null;
          lng?: number | null;
          position_at?: string | null;
          profile_id: string;
          report?: string | null;
          report_at?: string | null;
          report_by?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          shift_id?: string | null;
        };
        Update: {
          accuracy_m?: number | null;
          client_op_id?: string;
          closed_reason?: string | null;
          created_at?: string;
          delayed?: boolean;
          device_at?: string;
          id?: string;
          lat?: number | null;
          live_at?: string | null;
          lng?: number | null;
          position_at?: string | null;
          profile_id?: string;
          report?: string | null;
          report_at?: string | null;
          report_by?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          shift_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sos_events_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sos_events_report_by_fkey';
            columns: ['report_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sos_events_resolved_by_fkey';
            columns: ['resolved_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sos_events_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      sos_live_sessions: {
        Row: {
          ended_at: string | null;
          profile_id: string;
          role: string;
          session_id: string;
          sos_id: string;
          started_at: string;
          tracks: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          ended_at?: string | null;
          profile_id: string;
          role: string;
          session_id: string;
          sos_id: string;
          started_at: string;
          tracks?: NonNullable<Json>;
        };
        Update: {
          ended_at?: string | null;
          profile_id?: string;
          role?: string;
          session_id?: string;
          sos_id?: string;
          started_at?: string;
          tracks?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'sos_live_sessions_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sos_live_sessions_sos_id_fkey';
            columns: ['sos_id'];
            isOneToOne: false;
            referencedRelation: 'sos_events';
            referencedColumns: ['id'];
          },
        ];
      };
      storage_usage: {
        Row: {
          archives_mb: number;
          day: string;
          db_mb: number;
          receipts_mb: number;
        };
        ComputedFields: never;
        Insert: {
          archives_mb: number;
          day: string;
          db_mb: number;
          receipts_mb: number;
        };
        Update: {
          archives_mb?: number;
          day?: string;
          db_mb?: number;
          receipts_mb?: number;
        };
        Relationships: [];
      };
      time_entries: {
        Row: {
          client_op_id: string;
          clock_in_accuracy_m: number | null;
          clock_in_at: string;
          clock_in_distance_m: number | null;
          clock_in_lat: number | null;
          clock_in_lng: number | null;
          clock_out_at: string | null;
          clock_skew_flag: boolean;
          closed_by: Database['public']['Enums']['entry_closed_by'] | null;
          corrected: boolean;
          created_at: string;
          created_offline: boolean;
          device_clock_skew_s: number | null;
          end_request_reminded_at: string | null;
          end_requested_at: string | null;
          id: string;
          mock_location: boolean;
          out_of_zone: boolean;
          oz_resolution: Database['public']['Enums']['oz_resolution'] | null;
          profile_id: string;
          shift_id: string;
          end_payload: Json | null;
        };
        ComputedFields: 'end_payload';
        Insert: {
          client_op_id: string;
          clock_in_accuracy_m?: number | null;
          clock_in_at: string;
          clock_in_distance_m?: number | null;
          clock_in_lat?: number | null;
          clock_in_lng?: number | null;
          clock_out_at?: string | null;
          clock_skew_flag?: boolean;
          closed_by?: Database['public']['Enums']['entry_closed_by'] | null;
          corrected?: boolean;
          created_at?: string;
          created_offline?: boolean;
          device_clock_skew_s?: number | null;
          end_request_reminded_at?: string | null;
          end_requested_at?: string | null;
          id?: string;
          mock_location?: boolean;
          out_of_zone?: boolean;
          oz_resolution?: Database['public']['Enums']['oz_resolution'] | null;
          profile_id: string;
          shift_id: string;
        };
        Update: {
          client_op_id?: string;
          clock_in_accuracy_m?: number | null;
          clock_in_at?: string;
          clock_in_distance_m?: number | null;
          clock_in_lat?: number | null;
          clock_in_lng?: number | null;
          clock_out_at?: string | null;
          clock_skew_flag?: boolean;
          closed_by?: Database['public']['Enums']['entry_closed_by'] | null;
          corrected?: boolean;
          created_at?: string;
          created_offline?: boolean;
          device_clock_skew_s?: number | null;
          end_request_reminded_at?: string | null;
          end_requested_at?: string | null;
          id?: string;
          mock_location?: boolean;
          out_of_zone?: boolean;
          oz_resolution?: Database['public']['Enums']['oz_resolution'] | null;
          profile_id?: string;
          shift_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'time_entries_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_expense: {
        Args: {
          p_amount_cents: number;
          p_category: Database['public']['Enums']['expense_category'];
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_expense_id: string;
          p_note?: string;
          p_offline?: boolean;
          p_project_id: string;
          p_receipt_path: string;
          p_vip_advance: boolean;
        };
        Returns: Json;
      };
      add_expense_core: {
        Args: {
          p_amount_cents: number;
          p_category: Database['public']['Enums']['expense_category'];
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_expense_id: string;
          p_note: string;
          p_offline: boolean;
          p_project_id: string;
          p_receipt_path: string;
          p_vip_advance: boolean;
        };
        Returns: Json;
      };
      admin_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      app_now: { Args: Record<PropertyKey, never>; Returns: string };
      app_test_mode: { Args: Record<PropertyKey, never>; Returns: boolean };
      app_today: { Args: Record<PropertyKey, never>; Returns: string };
      assert_active_user: { Args: Record<PropertyKey, never>; Returns: undefined };
      assert_admin: { Args: Record<PropertyKey, never>; Returns: undefined };
      audit_dm: { Args: { p_d: string }; Returns: string };
      audit_entries: {
        Args: { p_action?: string; p_from?: string; p_limit?: number; p_profile_id?: string; p_to?: string };
        Returns: Json;
      };
      audit_fill: { Args: { p_params: Json; p_tpl: string }; Returns: string };
      audit_hm: { Args: { p_at: string }; Returns: string };
      audit_kind: {
        Args: {
          l: Omit<
            Database['public']['Tables']['audit_log']['Row'],
            Database['public']['Tables']['audit_log']['ComputedFields']
          >;
        };
        Returns: string;
      };
      audit_label: { Args: { p_group: string; p_key?: string }; Returns: string };
      audit_master_write: {
        Args: { p_after: Json; p_before: Json; p_entity: string; p_entity_id: string };
        Returns: undefined;
      };
      audit_name: { Args: { p_id: string }; Returns: string };
      audit_params: {
        Args: {
          l: Omit<
            Database['public']['Tables']['audit_log']['Row'],
            Database['public']['Tables']['audit_log']['ComputedFields']
          >;
        };
        Returns: Json;
      };
      audit_row_text: {
        Args: {
          l: Omit<
            Database['public']['Tables']['audit_log']['Row'],
            Database['public']['Tables']['audit_log']['ComputedFields']
          >;
        };
        Returns: string;
      };
      audit_template: { Args: { p_action: string; p_variant?: string }; Returns: string };
      auth_role: { Args: Record<PropertyKey, never>; Returns: string };
      autoclose_service: { Args: { p_shift: string }; Returns: boolean };
      can_see_dog: { Args: { p_dog: string }; Returns: boolean };
      can_see_live_shift: { Args: { p_shift: string }; Returns: boolean };
      can_see_project: { Args: { p_project: string }; Returns: boolean };
      can_see_shift: { Args: { p_shift: string }; Returns: boolean };
      cancel_end_request: { Args: { p_shift_id: string }; Returns: Json };
      cancel_leave: { Args: { p_leave_id: string }; Returns: Json };
      cancel_pending_swaps: { Args: { p_only: string[]; p_payload: Json; p_shift: string }; Returns: undefined };
      cancel_swap: { Args: { p_swap_id: string }; Returns: Json };
      channel_member_ids: { Args: { p_channel: string }; Returns: string[] };
      check_conflicts: { Args: { p_draft: Json }; Returns: Json };
      close_entry_at: {
        Args: { p_at: string; p_by: Database['public']['Enums']['entry_closed_by']; p_entry: string };
        Returns: undefined;
      };
      close_month: { Args: { p_month: string }; Returns: Json };
      close_service: { Args: { p_shift_id: string; p_time_entry_ids: string[] }; Returns: Json };
      confirm_end: { Args: { p_time_entry_id: string }; Returns: Json };
      correct_time_entry: {
        Args: {
          p_clear_out_of_zone: boolean;
          p_clock_in_at: string;
          p_clock_out_at: string;
          p_reason: string;
          p_time_entry_id: string;
        };
        Returns: Json;
      };
      decide_expense_report: {
        Args: { p_approve: boolean; p_approved_expense_ids?: string[]; p_reason?: string; p_report_id: string };
        Returns: Json;
      };
      decide_leave: { Args: { p_approve: boolean; p_leave_id: string }; Returns: Json };
      delete_expense: { Args: { p_expense_id: string }; Returns: Json };
      delete_shift: { Args: { p_shift_id: string }; Returns: Json };
      deny_end: { Args: { p_time_entry_id: string }; Returns: Json };
      end_break: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      end_break_core: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      end_payload: {
        Args: {
          v: Omit<
            Database['public']['Tables']['time_entries']['Row'],
            Database['public']['Tables']['time_entries']['ComputedFields']
          >;
        };
        Returns: Json;
      };
      entry_minutes: { Args: { p_entry: string }; Returns: Record<string, unknown> };
      expense_report_of: {
        Args: { p_month: string; p_profile: string };
        Returns: {
          archive_backed_up_at: string | null;
          archive_downloaded_at: string | null;
          archive_path: string | null;
          archive_status: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          last_nudged_at: string | null;
          period_month: string;
          profile_id: string;
          rejection_reason: string | null;
          sent_at: string | null;
          sent_pdf_path: string | null;
          status: Database['public']['Enums']['report_status'];
        };
        SetofOptions: {
          from: '*';
          to: 'expense_reports';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      fmt_local_date: { Args: { p_day: string }; Returns: string };
      fmt_time: { Args: { p_at: string }; Returns: string };
      fmt_wd: { Args: { p_day: string }; Returns: string };
      fmt_wd_date: { Args: { p_at: string }; Returns: string };
      fmt_wd_num: { Args: { p_at: string }; Returns: string };
      fn_break_minutes: { Args: { p_entry: string; p_now?: string }; Returns: number };
      fn_conflicts: { Args: { p_draft: Json }; Returns: Json };
      fn_conflicts_count: { Args: { p_list: Json }; Returns: number };
      fn_money: { Args: { p_cents: number }; Returns: string };
      fn_month_it: { Args: { p_month: string }; Returns: string };
      fn_work_minutes: { Args: { p_entry: string; p_now?: string }; Returns: number };
      haversine_m: { Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }; Returns: number };
      hours_report: {
        Args: { p_from: string; p_profile_id?: string; p_project_id?: string; p_status?: string; p_to: string };
        Returns: Json;
      };
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_channel_member: { Args: { p_channel: string }; Returns: boolean };
      is_mfa: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_on_shift: { Args: { p_shift: string }; Returns: boolean };
      is_sos_recipient: { Args: { p_sos: string }; Returns: boolean };
      is_sos_sender: { Args: { p_sos: string }; Returns: boolean };
      is_tl_of: { Args: { p_shift: string }; Returns: boolean };
      job_backup_check: { Args: Record<PropertyKey, never>; Returns: number };
      job_cert_expiry: { Args: Record<PropertyKey, never>; Returns: number };
      job_claim: { Args: { p_job: string; p_key: string }; Returns: boolean };
      job_cleanup_ops: { Args: Record<PropertyKey, never>; Returns: number };
      job_end_request_reminder: { Args: Record<PropertyKey, never>; Returns: number };
      job_overtime: { Args: Record<PropertyKey, never>; Returns: number };
      job_retention: { Args: Record<PropertyKey, never>; Returns: number };
      job_storage_usage: { Args: Record<PropertyKey, never>; Returns: number };
      job_swap_expiry: { Args: Record<PropertyKey, never>; Returns: number };
      leave_payload: {
        Args: {
          v: Omit<
            Database['public']['Tables']['leave_requests']['Row'],
            Database['public']['Tables']['leave_requests']['ComputedFields']
          >;
        };
        Returns: Json;
      };
      lock_end_request: {
        Args: { p_time_entry_id: string };
        Returns: {
          client_op_id: string;
          clock_in_accuracy_m: number | null;
          clock_in_at: string;
          clock_in_distance_m: number | null;
          clock_in_lat: number | null;
          clock_in_lng: number | null;
          clock_out_at: string | null;
          clock_skew_flag: boolean;
          closed_by: Database['public']['Enums']['entry_closed_by'] | null;
          corrected: boolean;
          created_at: string;
          created_offline: boolean;
          device_clock_skew_s: number | null;
          end_request_reminded_at: string | null;
          end_requested_at: string | null;
          id: string;
          mock_location: boolean;
          out_of_zone: boolean;
          oz_resolution: Database['public']['Enums']['oz_resolution'] | null;
          profile_id: string;
          shift_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'time_entries';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      mark_archive_downloaded: { Args: { p_report_ids: string[] }; Returns: Json };
      mark_channel_read: { Args: { p_channel_id: string; p_seen?: boolean }; Returns: Json };
      mark_notifications_read: { Args: { p_all?: boolean; p_ids?: string[] }; Returns: Json };
      month_is_closed: { Args: { p_at: string }; Returns: boolean };
      my_open_entry: {
        Args: { p_shift_id: string };
        Returns: {
          client_op_id: string;
          clock_in_accuracy_m: number | null;
          clock_in_at: string;
          clock_in_distance_m: number | null;
          clock_in_lat: number | null;
          clock_in_lng: number | null;
          clock_out_at: string | null;
          clock_skew_flag: boolean;
          closed_by: Database['public']['Enums']['entry_closed_by'] | null;
          corrected: boolean;
          created_at: string;
          created_offline: boolean;
          device_clock_skew_s: number | null;
          end_request_reminded_at: string | null;
          end_requested_at: string | null;
          id: string;
          mock_location: boolean;
          out_of_zone: boolean;
          oz_resolution: Database['public']['Enums']['oz_resolution'] | null;
          profile_id: string;
          shift_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'time_entries';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_shift_report: { Args: { p_shift_id: string }; Returns: Json };
      my_swaps: { Args: Record<PropertyKey, never>; Returns: Json };
      notify: { Args: { p_kind: string; p_payload: Json; p_profile: string }; Returns: undefined };
      notify_skew: { Args: { p_profile: string; p_skew_s: number }; Returns: undefined };
      notify_system: { Args: { p_kind: string; p_payload: Json; p_profile: string }; Returns: undefined };
      op_replay: { Args: { p_op: string }; Returns: Json };
      op_save: { Args: { p_op: string; p_result: Json; p_rpc: string }; Returns: Json };
      op_time: {
        Args: { p_device_at: string; p_device_now: string; p_offline: boolean };
        Returns: Record<string, unknown>;
      };
      other_active_admins: { Args: { p_id: string }; Returns: boolean };
      profile_directory: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          full_name: string;
          id: string;
          is_k9: boolean;
          works_shifts: boolean;
        }[];
      };
      profile_display_name: { Args: { p_alias: string; p_first: string; p_last: string }; Returns: string };
      punch_in: {
        Args: {
          p_accuracy_m: number;
          p_client_op_id: string;
          p_confirm_out_of_zone: boolean;
          p_device_at: string;
          p_device_now: string;
          p_lat: number;
          p_lng: number;
          p_mocked: boolean;
          p_offline: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      punch_in_core: {
        Args: {
          p_accuracy_m: number;
          p_client_op_id: string;
          p_confirm_out_of_zone: boolean;
          p_device_at: string;
          p_device_now: string;
          p_lat: number;
          p_lng: number;
          p_mocked: boolean;
          p_offline: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      queue_reject: {
        Args: { p_code: string; p_detail: string; p_op: string; p_rpc: string; p_shift_id: string };
        Returns: Json;
      };
      receipt_in_use: { Args: { p_path: string }; Returns: boolean };
      receipt_sent: { Args: { p_path: string }; Returns: boolean };
      register_push_token: { Args: { p_platform: string; p_token: string; p_web_keys?: Json }; Returns: Json };
      reopen_expense_report: { Args: { p_report_id: string }; Returns: Json };
      reopen_month: { Args: { p_month: string; p_reason: string }; Returns: Json };
      report_sos: { Args: { p_sos_id: string; p_text: string }; Returns: Json };
      request_end: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      request_end_core: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      request_leave: { Args: { p_end: string; p_note?: string; p_start: string }; Returns: Json };
      request_swap: { Args: { p_shift_id: string; p_to_profile: string }; Returns: Json };
      resolve_out_of_zone: {
        Args: { p_arrival_at?: string; p_mode: Database['public']['Enums']['oz_resolution']; p_time_entry_id: string };
        Returns: Json;
      };
      resolve_sos: { Args: { p_reason?: string; p_sos_id: string }; Returns: Json };
      respond_sos: { Args: { p_response: string; p_sos_id: string }; Returns: Json };
      respond_swap: { Args: { p_accept: boolean; p_swap_id: string }; Returns: Json };
      revoke_leave: { Args: { p_leave_id: string; p_reason: string }; Returns: Json };
      revoke_user_sessions: { Args: { p_user: string }; Returns: number };
      rome_local: { Args: { p_at: string }; Returns: string };
      save_service_report: { Args: { p_notes: string; p_shift_id: string }; Returns: Json };
      save_shift: { Args: { p_draft: Json; p_force: boolean }; Returns: Json };
      self_decision: { Args: { p_subject: string }; Returns: boolean };
      send_expense_report: { Args: { p_report_id: string }; Returns: Json };
      send_sos: {
        Args: {
          p_accuracy_m: number;
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_lat: number;
          p_lng: number;
          p_offline?: boolean;
        };
        Returns: Json;
      };
      service_summary: { Args: { p_shift_id: string }; Returns: Json };
      set_dog_status: {
        Args: { p_dog_id: string; p_status: Database['public']['Enums']['dog_status'] };
        Returns: Json;
      };
      setting_int: { Args: { p_default: number; p_key: string }; Returns: number };
      shares_shift_with: { Args: { p_profile: string }; Returns: boolean };
      shift_history: { Args: { p_shift_id: string }; Returns: Json };
      sos_live_can_view: { Args: { p_sender: string; p_shift: string; p_sos: string }; Returns: boolean };
      sos_live_get: {
        Args: { p_sos_id: string };
        Returns: {
          accuracy_m: number | null;
          client_op_id: string;
          closed_reason: string | null;
          created_at: string;
          delayed: boolean;
          device_at: string;
          id: string;
          lat: number | null;
          live_at: string | null;
          lng: number | null;
          position_at: string | null;
          profile_id: string;
          report: string | null;
          report_at: string | null;
          report_by: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          shift_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'sos_events';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sos_live_publish_check: { Args: { p_sos_id: string }; Returns: Json };
      sos_live_session: { Args: { p_session_id: string }; Returns: Json };
      sos_live_started: { Args: { p_session_id: string; p_sos_id: string; p_tracks: Json }; Returns: Json };
      sos_live_stop: { Args: { p_sos_id: string }; Returns: Json };
      sos_live_view_check: { Args: { p_sos_id: string }; Returns: Json };
      sos_live_viewer_ended: { Args: { p_session_id: string }; Returns: Json };
      sos_live_viewer_started: { Args: { p_session_id: string; p_sos_id: string; p_tracks: Json }; Returns: Json };
      sos_shift: { Args: { p_at: string; p_profile: string }; Returns: string };
      sos_targets: {
        Args: { p_sender: string; p_shift: string };
        Returns: {
          level: string;
          profile_id: string;
        }[];
      };
      start_break: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      start_break_core: {
        Args: {
          p_client_op_id: string;
          p_device_at: string;
          p_device_now: string;
          p_offline?: boolean;
          p_shift_id: string;
        };
        Returns: Json;
      };
      storage_calc: { Args: Record<PropertyKey, never>; Returns: Json };
      storage_status: { Args: Record<PropertyKey, never>; Returns: Json };
      swap_candidates: { Args: { p_shift_id: string }; Returns: Json };
      swap_check_requester: { Args: { p_from: string; p_shift: string }; Returns: undefined };
      swap_eval: { Args: { p_from: string; p_shift: string; p_to: string }; Returns: Record<string, unknown> };
      swap_is_candidate: { Args: { p_from: string; p_shift: string; p_to: string }; Returns: boolean };
      swap_payload: { Args: { p_from: string; p_shift: string; p_to: string }; Returns: Json };
      transfer_team_leader: { Args: { p_shift_id: string; p_to_profile: string }; Returns: Json };
      unregister_push_token: { Args: { p_token: string }; Returns: Json };
      update_sos_position: {
        Args: { p_accuracy_m: number; p_lat: number; p_lng: number; p_sos_id: string };
        Returns: Json;
      };
      vault_secret: { Args: { p_name: string }; Returns: string };
    };
    Enums: {
      channel_kind: 'project' | 'announcements' | 'k9' | 'custom';
      dog_olfactory: 'antidroga' | 'edd' | 'none';
      dog_ownership: 'personal' | 'pool';
      dog_status: 'operational' | 'training' | 'resting' | 'injured';
      entry_closed_by: 'self' | 'team_leader' | 'admin';
      expense_category: 'fuel' | 'meals' | 'hotel' | 'taxi' | 'parking' | 'dog' | 'other';
      expense_status: 'draft' | 'sent' | 'approved' | 'rejected';
      leave_status: 'pending' | 'approved' | 'rejected' | 'cancelled';
      oz_resolution: 'confirmed_on_site' | 'arrival_corrected' | 'admin_corrected';
      project_color: 'blue' | 'purple' | 'pink' | 'sand' | 'sage';
      report_status: 'draft' | 'sent' | 'approved' | 'rejected';
      service_status: 'not_open' | 'open' | 'closed';
      shift_kind: 'operational' | 'training';
      swap_status: 'pending' | 'accepted' | 'declined' | 'blocked' | 'cancelled';
      system_role: 'admin' | 'operator';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      channel_kind: ['project', 'announcements', 'k9', 'custom'],
      dog_olfactory: ['antidroga', 'edd', 'none'],
      dog_ownership: ['personal', 'pool'],
      dog_status: ['operational', 'training', 'resting', 'injured'],
      entry_closed_by: ['self', 'team_leader', 'admin'],
      expense_category: ['fuel', 'meals', 'hotel', 'taxi', 'parking', 'dog', 'other'],
      expense_status: ['draft', 'sent', 'approved', 'rejected'],
      leave_status: ['pending', 'approved', 'rejected', 'cancelled'],
      oz_resolution: ['confirmed_on_site', 'arrival_corrected', 'admin_corrected'],
      project_color: ['blue', 'purple', 'pink', 'sand', 'sage'],
      report_status: ['draft', 'sent', 'approved', 'rejected'],
      service_status: ['not_open', 'open', 'closed'],
      shift_kind: ['operational', 'training'],
      swap_status: ['pending', 'accepted', 'declined', 'blocked', 'cancelled'],
      system_role: ['admin', 'operator'],
    },
  },
} as const;
