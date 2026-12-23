export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agenda_meeting_action_items: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_user_id: string | null
          created_at: string
          description: string
          due_date: string | null
          due_date_confirmed: boolean
          due_date_text: string | null
          event_id: string
          evidence: NonNullable<Json>
          id: string
          minutes_version_id: string
          org_id: string
          position: number
          responsible_text: string | null
          session_id: string
          status: string
          suggested_user_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_user_id?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          due_date_confirmed?: boolean
          due_date_text?: string | null
          event_id: string
          evidence?: NonNullable<Json>
          id?: string
          minutes_version_id: string
          org_id: string
          position?: number
          responsible_text?: string | null
          session_id: string
          status?: string
          suggested_user_id?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_user_id?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          due_date_confirmed?: boolean
          due_date_text?: string | null
          event_id?: string
          evidence?: NonNullable<Json>
          id?: string
          minutes_version_id?: string
          org_id?: string
          position?: number
          responsible_text?: string | null
          session_id?: string
          status?: string
          suggested_user_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_action_items_minutes_version_id_fkey"
            columns: ["minutes_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_minutes_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_meeting_actions_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_administrative_tombstones: {
        Row: {
          actor_user_id: string | null
          capture_state: string
          deleted_at: string
          deletion_scope: string
          event_context_hash: string
          event_id: string
          id: string
          latest_minutes_hash: string | null
          latest_transcript_hash: string | null
          minutes_version_count: number
          org_id: string
          processing_state: string
          receipt_count: number
          session_created_at: string
          session_id: string
          session_version: number
          transcript_segment_count: number
          transcript_version_count: number
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          capture_state: string
          deleted_at?: string
          deletion_scope: string
          event_context_hash: string
          event_id: string
          id?: string
          latest_minutes_hash?: string | null
          latest_transcript_hash?: string | null
          minutes_version_count?: number
          org_id: string
          processing_state: string
          receipt_count?: number
          session_created_at: string
          session_id: string
          session_version: number
          transcript_segment_count?: number
          transcript_version_count?: number
        }
        Update: {
          actor_user_id?: string | null
          capture_state?: string
          deleted_at?: string
          deletion_scope?: string
          event_context_hash?: string
          event_id?: string
          id?: string
          latest_minutes_hash?: string | null
          latest_transcript_hash?: string | null
          minutes_version_count?: number
          org_id?: string
          processing_state?: string
          receipt_count?: number
          session_created_at?: string
          session_id?: string
          session_version?: number
          transcript_segment_count?: number
          transcript_version_count?: number
        }
        Relationships: []
      }
      agenda_meeting_artifacts: {
        Row: {
          byte_size: number
          created_at: string
          created_by: string | null
          event_id: string
          id: string
          kind: string
          org_id: string
          renderer_version: string
          session_id: string
          sha256: string
          source_content_hash: string
          source_version_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          created_at?: string
          created_by?: string | null
          event_id: string
          id?: string
          kind: string
          org_id: string
          renderer_version: string
          session_id: string
          sha256: string
          source_content_hash: string
          source_version_id: string
          storage_path: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          created_by?: string | null
          event_id?: string
          id?: string
          kind?: string
          org_id?: string
          renderer_version?: string
          session_id?: string
          sha256?: string
          source_content_hash?: string
          source_version_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_artifacts_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_audit_events: {
        Row: {
          action: string
          actor_kind: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          event_id: string
          id: string
          metadata: NonNullable<Json>
          mutation_id: string | null
          org_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_kind: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          event_id: string
          id?: string
          metadata?: NonNullable<Json>
          mutation_id?: string | null
          org_id: string
          session_id: string
        }
        Update: {
          action?: string
          actor_kind?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          event_id?: string
          id?: string
          metadata?: NonNullable<Json>
          mutation_id?: string | null
          org_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_audit_session_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_insights: {
        Row: {
          confidence: number | null
          created_at: string
          description: string
          event_id: string
          evidence: NonNullable<Json>
          id: string
          insight_type: string
          minutes_version_id: string
          org_id: string
          position: number
          review_state: string
          session_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          created_at?: string
          description: string
          event_id: string
          evidence?: NonNullable<Json>
          id?: string
          insight_type: string
          minutes_version_id: string
          org_id: string
          position?: number
          review_state?: string
          session_id: string
          title: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          description?: string
          event_id?: string
          evidence?: NonNullable<Json>
          id?: string
          insight_type?: string
          minutes_version_id?: string
          org_id?: string
          position?: number
          review_state?: string
          session_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_insights_minutes_version_id_fkey"
            columns: ["minutes_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_minutes_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_meeting_insights_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_minutes_versions: {
        Row: {
          analysis_model: string
          created_at: string
          event_id: string
          generation_key: string | null
          id: string
          is_partial: boolean
          minutes_markdown: string
          org_id: string
          prompt_version: string
          provider_response_id: string | null
          provider_usage: NonNullable<Json>
          reasoning_effort: string
          report: Json | null
          report_format: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          schema_version: string
          session_id: string
          status: string
          summary: string
          title: string
          transcript_coverage: string
          transcript_version_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          analysis_model?: string
          created_at?: string
          event_id: string
          generation_key?: string | null
          id?: string
          is_partial?: boolean
          minutes_markdown: string
          org_id: string
          prompt_version: string
          provider_response_id?: string | null
          provider_usage?: NonNullable<Json>
          reasoning_effort?: string
          report?: Json | null
          report_format?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          schema_version: string
          session_id: string
          status?: string
          summary: string
          title: string
          transcript_coverage: string
          transcript_version_id: string
          version: number
        }
        Update: {
          analysis_model?: string
          created_at?: string
          event_id?: string
          generation_key?: string | null
          id?: string
          is_partial?: boolean
          minutes_markdown?: string
          org_id?: string
          prompt_version?: string
          provider_response_id?: string | null
          provider_usage?: NonNullable<Json>
          reasoning_effort?: string
          report?: Json | null
          report_format?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          schema_version?: string
          session_id?: string
          status?: string
          summary?: string
          title?: string
          transcript_coverage?: string
          transcript_version_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_minutes_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
          {
            foreignKeyName: "agenda_meeting_minutes_versions_transcript_version_id_fkey"
            columns: ["transcript_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_transcript_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_meeting_mutation_receipts: {
        Row: {
          action: string
          actor_user_id: string
          created_at: string
          event_id: string
          id: string
          mutation_id: string
          org_id: string
          response: NonNullable<Json>
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          created_at?: string
          event_id: string
          id?: string
          mutation_id: string
          org_id: string
          response: NonNullable<Json>
          session_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          created_at?: string
          event_id?: string
          id?: string
          mutation_id?: string
          org_id?: string
          response?: NonNullable<Json>
          session_id?: string | null
        }
        Relationships: []
      }
      agenda_meeting_processing_jobs: {
        Row: {
          attempts: number
          available_at: string
          completed_at: string | null
          created_at: string
          dedupe_key: string
          event_id: string
          id: string
          kind: string
          last_error_code: string | null
          lease_expires_at: string | null
          lease_token: string | null
          max_attempts: number
          org_id: string
          provider_request_id: string | null
          receipt_id: string | null
          session_id: string
          status: string
          transcript_version_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          created_at?: string
          dedupe_key: string
          event_id: string
          id?: string
          kind: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          max_attempts?: number
          org_id: string
          provider_request_id?: string | null
          receipt_id?: string | null
          session_id: string
          status?: string
          transcript_version_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          created_at?: string
          dedupe_key?: string
          event_id?: string
          id?: string
          kind?: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          max_attempts?: number
          org_id?: string
          provider_request_id?: string | null
          receipt_id?: string | null
          session_id?: string
          status?: string
          transcript_version_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_jobs_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
          {
            foreignKeyName: "agenda_meeting_processing_jobs_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_segment_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_meeting_processing_jobs_transcript_version_id_fkey"
            columns: ["transcript_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_transcript_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_meeting_runtime_config: {
        Row: {
          audio_pipeline_enabled: boolean
          audio_retention_hours: number
          id: boolean
          max_active_duration_ms: number
          max_report_generations_per_session: number
          max_session_audio_bytes: number
          provider_pause_reason: string | null
          provider_paused_until: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          audio_pipeline_enabled?: boolean
          audio_retention_hours?: number
          id?: boolean
          max_active_duration_ms?: number
          max_report_generations_per_session?: number
          max_session_audio_bytes?: number
          provider_pause_reason?: string | null
          provider_paused_until?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audio_pipeline_enabled?: boolean
          audio_retention_hours?: number
          id?: boolean
          max_active_duration_ms?: number
          max_report_generations_per_session?: number
          max_session_audio_bytes?: number
          provider_pause_reason?: string | null
          provider_paused_until?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      agenda_meeting_segment_receipts: {
        Row: {
          attempt_count: number
          attempt_id: string
          audio_deleted_at: string | null
          audio_storage_path: string | null
          byte_size: number | null
          callback_digest: string | null
          callback_received_at: string | null
          callback_token_expires_at: string | null
          callback_token_hash: string | null
          capture_end_ms: number
          capture_start_ms: number
          client_audio_stats: NonNullable<Json>
          created_at: string
          error_code: string | null
          event_id: string
          id: string
          lost_at: string | null
          mime_type: string | null
          mutation_id: string
          org_id: string
          provider_accepted_at: string | null
          provider_request_id: string | null
          retry_after_ms: number | null
          segment_id: string
          sequence: number
          session_id: string
          sha256: string | null
          speech_detected: boolean | null
          status: string
          transcribed_at: string | null
          transcription_model: string | null
          transcription_usage: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          attempt_id?: string
          audio_deleted_at?: string | null
          audio_storage_path?: string | null
          byte_size?: number | null
          callback_digest?: string | null
          callback_received_at?: string | null
          callback_token_expires_at?: string | null
          callback_token_hash?: string | null
          capture_end_ms: number
          capture_start_ms: number
          client_audio_stats?: NonNullable<Json>
          created_at?: string
          error_code?: string | null
          event_id: string
          id?: string
          lost_at?: string | null
          mime_type?: string | null
          mutation_id: string
          org_id: string
          provider_accepted_at?: string | null
          provider_request_id?: string | null
          retry_after_ms?: number | null
          segment_id: string
          sequence: number
          session_id: string
          sha256?: string | null
          speech_detected?: boolean | null
          status?: string
          transcribed_at?: string | null
          transcription_model?: string | null
          transcription_usage?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          attempt_id?: string
          audio_deleted_at?: string | null
          audio_storage_path?: string | null
          byte_size?: number | null
          callback_digest?: string | null
          callback_received_at?: string | null
          callback_token_expires_at?: string | null
          callback_token_hash?: string | null
          capture_end_ms?: number
          capture_start_ms?: number
          client_audio_stats?: NonNullable<Json>
          created_at?: string
          error_code?: string | null
          event_id?: string
          id?: string
          lost_at?: string | null
          mime_type?: string | null
          mutation_id?: string
          org_id?: string
          provider_accepted_at?: string | null
          provider_request_id?: string | null
          retry_after_ms?: number | null
          segment_id?: string
          sequence?: number
          session_id?: string
          sha256?: string | null
          speech_detected?: boolean | null
          status?: string
          transcribed_at?: string | null
          transcription_model?: string | null
          transcription_usage?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_receipts_session_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_sessions: {
        Row: {
          active_duration_ms: number
          analysis_model: string
          analysis_provider: string
          analysis_reasoning_effort: string
          capture_state: string
          client_session_key: string
          closed_sequence: number | null
          completed_at: string | null
          consent_confirmed: boolean
          consent_confirmed_at: string | null
          consent_policy_version: string | null
          created_at: string
          deleted_at: string | null
          ended_at: string | null
          event_context: NonNullable<Json>
          event_id: string
          finalized_at: string | null
          heartbeat_at: string | null
          id: string
          language: string
          last_contiguous_sequence: number
          last_error_at: string | null
          last_error_code: string | null
          last_received_sequence: number
          missing_sequences: number[]
          org_id: string
          partial_analysis_confirmed: boolean
          paused_at: string | null
          pipeline: string
          processing_state: string
          started_at: string | null
          started_by: string
          stt_model: string
          stt_provider: string
          unresolved_sequences: number[]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active_duration_ms?: number
          analysis_model?: string
          analysis_provider?: string
          analysis_reasoning_effort?: string
          capture_state?: string
          client_session_key: string
          closed_sequence?: number | null
          completed_at?: string | null
          consent_confirmed?: boolean
          consent_confirmed_at?: string | null
          consent_policy_version?: string | null
          created_at?: string
          deleted_at?: string | null
          ended_at?: string | null
          event_context?: NonNullable<Json>
          event_id: string
          finalized_at?: string | null
          heartbeat_at?: string | null
          id?: string
          language?: string
          last_contiguous_sequence?: number
          last_error_at?: string | null
          last_error_code?: string | null
          last_received_sequence?: number
          missing_sequences?: number[]
          org_id: string
          partial_analysis_confirmed?: boolean
          paused_at?: string | null
          pipeline?: string
          processing_state?: string
          started_at?: string | null
          started_by: string
          stt_model?: string
          stt_provider?: string
          unresolved_sequences?: number[]
          updated_at?: string
          version?: number
        }
        Update: {
          active_duration_ms?: number
          analysis_model?: string
          analysis_provider?: string
          analysis_reasoning_effort?: string
          capture_state?: string
          client_session_key?: string
          closed_sequence?: number | null
          completed_at?: string | null
          consent_confirmed?: boolean
          consent_confirmed_at?: string | null
          consent_policy_version?: string | null
          created_at?: string
          deleted_at?: string | null
          ended_at?: string | null
          event_context?: NonNullable<Json>
          event_id?: string
          finalized_at?: string | null
          heartbeat_at?: string | null
          id?: string
          language?: string
          last_contiguous_sequence?: number
          last_error_at?: string | null
          last_error_code?: string | null
          last_received_sequence?: number
          missing_sequences?: number[]
          org_id?: string
          partial_analysis_confirmed?: boolean
          paused_at?: string | null
          pipeline?: string
          processing_state?: string
          started_at?: string | null
          started_by?: string
          stt_model?: string
          stt_provider?: string
          unresolved_sequences?: number[]
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_sessions_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "agenda_meeting_sessions_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "agenda_meeting_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_meeting_transcript_revision_segments: {
        Row: {
          created_at: string
          event_id: string
          id: string
          org_id: string
          revised_content_hash: string
          revised_text: string
          sequence: number
          session_id: string
          source_content_hash: string
          source_segment_id: string
          transcript_version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          org_id: string
          revised_content_hash: string
          revised_text: string
          sequence: number
          session_id: string
          source_content_hash: string
          source_segment_id: string
          transcript_version_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          org_id?: string
          revised_content_hash?: string
          revised_text?: string
          sequence?: number
          session_id?: string
          source_content_hash?: string
          source_segment_id?: string
          transcript_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_revision_segments_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
          {
            foreignKeyName: "agenda_meeting_transcript_revision_s_transcript_version_id_fkey"
            columns: ["transcript_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_transcript_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_meeting_transcript_revision_segme_source_segment_id_fkey"
            columns: ["source_segment_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_transcript_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_meeting_transcript_segments: {
        Row: {
          confidence: number | null
          content_hash: string
          created_at: string
          duration_ms: number | null
          event_id: string
          id: string
          org_id: string
          provider_language: string
          provider_model: string
          provider_request_id: string
          receipt_id: string
          segment_id: string
          sequence: number
          session_id: string
          transcript_text: string
          words: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          content_hash: string
          created_at?: string
          duration_ms?: number | null
          event_id: string
          id?: string
          org_id: string
          provider_language?: string
          provider_model?: string
          provider_request_id: string
          receipt_id: string
          segment_id: string
          sequence: number
          session_id: string
          transcript_text: string
          words?: NonNullable<Json>
        }
        Update: {
          confidence?: number | null
          content_hash?: string
          created_at?: string
          duration_ms?: number | null
          event_id?: string
          id?: string
          org_id?: string
          provider_language?: string
          provider_model?: string
          provider_request_id?: string
          receipt_id?: string
          segment_id?: string
          sequence?: number
          session_id?: string
          transcript_text?: string
          words?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_segments_session_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
          {
            foreignKeyName: "agenda_meeting_transcript_segments_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "agenda_meeting_segment_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_meeting_transcript_versions: {
        Row: {
          content_hash: string
          created_at: string
          created_by: string | null
          event_id: string
          id: string
          is_complete: boolean
          kind: string
          missing_sequences: number[]
          org_id: string
          parent_version_id: string | null
          revision_reason: string | null
          session_id: string
          transcript_text: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          created_at?: string
          created_by?: string | null
          event_id: string
          id?: string
          is_complete?: boolean
          kind: string
          missing_sequences?: number[]
          org_id: string
          parent_version_id?: string | null
          revision_reason?: string | null
          session_id: string
          transcript_text: string
          version: number
        }
        Update: {
          content_hash?: string
          created_at?: string
          created_by?: string | null
          event_id?: string
          id?: string
          is_complete?: boolean
          kind?: string
          missing_sequences?: number[]
          org_id?: string
          parent_version_id?: string | null
          revision_reason?: string | null
          session_id?: string
          transcript_text?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_transcript_versions_parent_version_id_fkey"
            columns: ["parent_version_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_transcript_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_meeting_transcript_versions_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      agenda_meeting_user_consents: {
        Row: {
          consent_version: number
          decision: string
          event_id: string
          id: string
          org_id: string
          policy_version: string
          recorded_at: string
          recorded_by: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_version: number
          decision: string
          event_id: string
          id?: string
          org_id: string
          policy_version: string
          recorded_at?: string
          recorded_by: string
          session_id: string
          user_id: string
        }
        Update: {
          consent_version?: number
          decision?: string
          event_id?: string
          id?: string
          org_id?: string
          policy_version?: string
          recorded_at?: string
          recorded_by?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_meeting_consents_scope_fkey"
            columns: ["session_id", "org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "agenda_meeting_sessions"
            referencedColumns: ["id", "org_id", "event_id"]
          },
        ]
      }
      ai_action_events: {
        Row: {
          action_id: string
          code: string | null
          created_at: string
          event: string
          id: string
          org_id: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          action_id: string
          code?: string | null
          created_at?: string
          event: string
          id?: string
          org_id: string
          user_id: string
          version: number
        }
        Update: {
          action_id?: string
          code?: string | null
          created_at?: string
          event?: string
          id?: string
          org_id?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_action_events_action_id_org_id_user_id_fkey"
            columns: ["action_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_actions"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_actions: {
        Row: {
          conversation_id: string
          created_at: string
          diff: NonNullable<Json>
          expires_at: string
          failure: Json | null
          id: string
          kind: string
          manual_input_state: string
          org_id: string
          receipt: Json | null
          status: string
          summary: string
          target: NonNullable<Json>
          target_id: string
          updated_at: string
          user_id: string
          version: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          diff: NonNullable<Json>
          expires_at?: string
          failure?: Json | null
          id?: string
          kind: string
          manual_input_state: string
          org_id: string
          receipt?: Json | null
          status?: string
          summary: string
          target: NonNullable<Json>
          target_id: string
          updated_at?: string
          user_id: string
          version?: number
          worker_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          diff?: NonNullable<Json>
          expires_at?: string
          failure?: Json | null
          id?: string
          kind?: string
          manual_input_state?: string
          org_id?: string
          receipt?: Json | null
          status?: string
          summary?: string
          target?: NonNullable<Json>
          target_id?: string
          updated_at?: string
          user_id?: string
          version?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_actions_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_audit_events: {
        Row: {
          conversation_id: string
          created_at: string
          event: string
          id: string
          org_id: string
          request_id: string
          tool_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          event: string
          id?: string
          org_id: string
          request_id: string
          tool_name?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          event?: string
          id?: string
          org_id?: string
          request_id?: string
          tool_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_audit_events_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          org_id: string
          title: string
          updated_at: string
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          title: string
          updated_at?: string
          user_id: string
          worker_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          title?: string
          updated_at?: string
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_inbox_items: {
        Row: {
          created_at: string
          expires_at: string
          href: string
          id: string
          kind: string
          org_id: string
          routine_id: string
          run_id: string
          seen_at: string | null
          title: string
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          href: string
          id?: string
          kind: string
          org_id: string
          routine_id: string
          run_id: string
          seen_at?: string | null
          title: string
          user_id: string
          worker_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          href?: string
          id?: string
          kind?: string
          org_id?: string
          routine_id?: string
          run_id?: string
          seen_at?: string | null
          title?: string
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_inbox_items_routine_id_org_id_user_id_fkey"
            columns: ["routine_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_routines"
            referencedColumns: ["id", "org_id", "user_id"]
          },
          {
            foreignKeyName: "ai_inbox_items_run_id_org_id_user_id_fkey"
            columns: ["run_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_routine_runs"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_memory: {
        Row: {
          content: string
          created_at: string
          enabled: boolean
          id: string
          org_id: string
          updated_at: string
          user_id: string
          version: number
          worker_id: string | null
          ai_workspace_memory_view: Json | null
        }
        ComputedFields: "ai_workspace_memory_view"
        Insert: {
          content: string
          created_at?: string
          enabled?: boolean
          id?: string
          org_id: string
          updated_at?: string
          user_id: string
          version?: number
          worker_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          enabled?: boolean
          id?: string
          org_id?: string
          updated_at?: string
          user_id?: string
          version?: number
          worker_id?: string | null
        }
        Relationships: []
      }
      ai_messages: {
        Row: {
          citations: NonNullable<Json>
          content: string
          conversation_id: string
          created_at: string
          id: string
          message_seq: number
          org_id: string
          request_id: string
          role: string
          state: string
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          citations?: NonNullable<Json>
          content?: string
          conversation_id: string
          created_at?: string
          id?: string
          message_seq?: number
          org_id: string
          request_id: string
          role: string
          state: string
          user_id: string
          worker_id: string
        }
        Update: {
          citations?: NonNullable<Json>
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          message_seq?: number
          org_id?: string
          request_id?: string
          role?: string
          state?: string
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_routine_runs: {
        Row: {
          catch_up: boolean
          conversation_id: string
          failure_code: string | null
          finished_at: string | null
          generation: number
          id: string
          lease_expires_at: string | null
          org_id: string
          reference_date: string
          request_id: string
          result_trust: string
          routine_id: string
          routine_version: number
          scheduled_for: string
          started_at: string | null
          state: string
          user_id: string
          ai_workspace_run_view: Json | null
        }
        ComputedFields: "ai_workspace_run_view"
        Insert: {
          catch_up?: boolean
          conversation_id: string
          failure_code?: string | null
          finished_at?: string | null
          generation?: number
          id?: string
          lease_expires_at?: string | null
          org_id: string
          reference_date: string
          request_id?: string
          result_trust?: string
          routine_id: string
          routine_version: number
          scheduled_for: string
          started_at?: string | null
          state: string
          user_id: string
        }
        Update: {
          catch_up?: boolean
          conversation_id?: string
          failure_code?: string | null
          finished_at?: string | null
          generation?: number
          id?: string
          lease_expires_at?: string | null
          org_id?: string
          reference_date?: string
          request_id?: string
          result_trust?: string
          routine_id?: string
          routine_version?: number
          scheduled_for?: string
          started_at?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_routine_runs_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
          {
            foreignKeyName: "ai_routine_runs_routine_id_org_id_user_id_fkey"
            columns: ["routine_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_routines"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_routines: {
        Row: {
          config: NonNullable<Json>
          confirmed_version: number | null
          conversation_id: string
          created_at: string
          expires_at: string | null
          id: string
          next_scheduled_at: string | null
          org_id: string
          request_id: string
          status: string
          updated_at: string
          user_id: string
          version: number
          ai_workspace_routine_view: Json | null
        }
        ComputedFields: "ai_workspace_routine_view"
        Insert: {
          config: NonNullable<Json>
          confirmed_version?: number | null
          conversation_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          next_scheduled_at?: string | null
          org_id: string
          request_id: string
          status?: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          config?: NonNullable<Json>
          confirmed_version?: number | null
          conversation_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          next_scheduled_at?: string | null
          org_id?: string
          request_id?: string
          status?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_routines_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_system_events: {
        Row: {
          conversation_id: string | null
          created_at: string
          entity_id: string
          id: string
          kind: string
          label: string
          org_id: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          entity_id: string
          id?: string
          kind: string
          label: string
          org_id: string
          user_id: string
          version: number
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          entity_id?: string
          id?: string
          kind?: string
          label?: string
          org_id?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_system_events_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          conversation_id: string
          cost_usd: number | null
          created_at: string
          id: string
          input_tokens: number
          model: string
          org_id: string
          outcome: string
          output_tokens: number
          provider: string
          request_id: string
          telemetry_trust: string
          usage_complete: boolean
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          cost_usd?: number | null
          created_at?: string
          id?: string
          input_tokens: number
          model: string
          org_id: string
          outcome?: string
          output_tokens: number
          provider: string
          request_id: string
          telemetry_trust?: string
          usage_complete?: boolean
          user_id: string
          worker_id: string
        }
        Update: {
          conversation_id?: string
          cost_usd?: number | null
          created_at?: string
          id?: string
          input_tokens?: number
          model?: string
          org_id?: string
          outcome?: string
          output_tokens?: number
          provider?: string
          request_id?: string
          telemetry_trust?: string
          usage_complete?: boolean
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_conversation_id_org_id_user_id_fkey"
            columns: ["conversation_id", "org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "org_id", "user_id"]
          },
        ]
      }
      ai_workspace_receipts: {
        Row: {
          created_at: string
          entity_id: string | null
          fingerprint: string
          kind: string
          org_id: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id?: string | null
          fingerprint: string
          kind: string
          org_id: string
          request_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          fingerprint?: string
          kind?: string
          org_id?: string
          request_id?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_user_id: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity: string
          entity_id: string
          id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_user_id: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity: string
          entity_id: string
          id?: string
          org_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["audit_action"]
          actor_user_id?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: string
          org_id?: string
        }
        Relationships: []
      }
      cart_history: {
        Row: {
          action: Database["public"]["Enums"]["cart_action"]
          actor_user_id: string
          after_data: Json | null
          before_data: Json | null
          cart_id: string
          created_at: string
          cycle_year: number
          id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["cart_action"]
          actor_user_id: string
          after_data?: Json | null
          before_data?: Json | null
          cart_id: string
          created_at?: string
          cycle_year?: number
          id?: string
          org_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["cart_action"]
          actor_user_id?: string
          after_data?: Json | null
          before_data?: Json | null
          cart_id?: string
          created_at?: string
          cycle_year?: number
          id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_history_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "electric_carts"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_reservations: {
        Row: {
          cart_id: string
          comissao: string | null
          created_at: string
          created_by_user_id: string
          cycle_year: number
          empresa_slug: string | null
          fim_em: string
          id: string
          inicio_em: string
          nome_externo: string | null
          observacoes: string | null
          org_id: string
          responsavel_user_id: string | null
          status: string
          telefone_externo: string | null
          tipo_responsavel: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          comissao?: string | null
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          empresa_slug?: string | null
          fim_em: string
          id?: string
          inicio_em: string
          nome_externo?: string | null
          observacoes?: string | null
          org_id: string
          responsavel_user_id?: string | null
          status?: string
          telefone_externo?: string | null
          tipo_responsavel: string
          updated_at?: string
        }
        Update: {
          cart_id?: string
          comissao?: string | null
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          empresa_slug?: string | null
          fim_em?: string
          id?: string
          inicio_em?: string
          nome_externo?: string | null
          observacoes?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          status?: string
          telefone_externo?: string | null
          tipo_responsavel?: string
          updated_at?: string
        }
        Relationships: []
      }
      cnpj_establishment_origins: {
        Row: {
          batch_id: string
          cadastral_status: string | null
          cnpj: string
          divergence_reason: string | null
          ibge_code: string | null
          nome_fantasia: string | null
          razao_social: string | null
          resolution_status: string
          rfb_municipality_code: string | null
          uf: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          cadastral_status?: string | null
          cnpj: string
          divergence_reason?: string | null
          ibge_code?: string | null
          nome_fantasia?: string | null
          razao_social?: string | null
          resolution_status?: string
          rfb_municipality_code?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          batch_id?: string
          cadastral_status?: string | null
          cnpj?: string
          divergence_reason?: string | null
          ibge_code?: string | null
          nome_fantasia?: string | null
          razao_social?: string | null
          resolution_status?: string
          rfb_municipality_code?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cnpj_establishment_origins_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "cnpj_registry_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cnpj_establishment_origins_ibge_code_fkey"
            columns: ["ibge_code"]
            isOneToOne: false
            referencedRelation: "geo_municipalities"
            referencedColumns: ["ibge_code"]
          },
        ]
      }
      cnpj_registry_batches: {
        Row: {
          batch_key: string
          competencia: string
          created_at: string
          id: string
          processed_at: string
          promoted_at: string | null
          record_count: number
          source_name: string
          source_url: string
          status: string
          validation_report: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          batch_key: string
          competencia: string
          created_at?: string
          id?: string
          processed_at?: string
          promoted_at?: string | null
          record_count?: number
          source_name?: string
          source_url?: string
          status?: string
          validation_report?: NonNullable<Json>
        }
        Update: {
          batch_key?: string
          competencia?: string
          created_at?: string
          id?: string
          processed_at?: string
          promoted_at?: string | null
          record_count?: number
          source_name?: string
          source_url?: string
          status?: string
          validation_report?: NonNullable<Json>
        }
        Relationships: []
      }
      commercial_exhibitors: {
        Row: {
          created_at: string
          created_by: string | null
          document_normalized: string
          document_number: string
          email: string | null
          id: string
          name: string
          org_id: string
          phone: string | null
          trade_name: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          document_normalized: string
          document_number: string
          email?: string | null
          id?: string
          name: string
          org_id: string
          phone?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_normalized?: string
          document_number?: string
          email?: string | null
          id?: string
          name?: string
          org_id?: string
          phone?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commercial_exhibitors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_lot_corner_audit: {
        Row: {
          adjacent_roads: NonNullable<Json>
          audited_at: string
          classification: string
          created_at: string
          db_is_corner: boolean
          id: string
          intersection_evidence: NonNullable<Json>
          lot_id: string
          method: string
          notes: string | null
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adjacent_roads?: NonNullable<Json>
          audited_at?: string
          classification: string
          created_at?: string
          db_is_corner?: boolean
          id?: string
          intersection_evidence?: NonNullable<Json>
          lot_id: string
          method?: string
          notes?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          adjacent_roads?: NonNullable<Json>
          audited_at?: string
          classification?: string
          created_at?: string
          db_is_corner?: boolean
          id?: string
          intersection_evidence?: NonNullable<Json>
          lot_id?: string
          method?: string
          notes?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_lot_corner_audit_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lot_corner_audit_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lot_corner_audit_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lot_corner_audit_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_lot_price_overrides: {
        Row: {
          created_at: string
          id: string
          lot_id: string
          previous_total: number | null
          stage: string
          total: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lot_id: string
          previous_total?: number | null
          stage: string
          total: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lot_id?: string
          previous_total?: number | null
          stage?: string
          total?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commercial_lot_price_overrides_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lot_price_overrides_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lot_price_overrides_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      commercial_lots: {
        Row: {
          accessibility_notes: string | null
          archived_at: string | null
          area_validation_status: string
          block: string | null
          calculated_area_sqm: number | null
          cession_id: string | null
          cession_original_pricing: Json | null
          cession_value: number | null
          commercial_notes: string | null
          commercial_package_principal_lot_id: string | null
          commercial_package_reconciliation_pending: boolean
          commercial_package_role: string | null
          commercial_unit: string
          created_at: string
          created_by: string | null
          depth_meters: number | null
          description: string | null
          display_name: string
          display_order: number | null
          entity_id: string
          food_type: string | null
          frontage_meters: number | null
          has_electricity: boolean
          has_internet: boolean
          has_water: boolean
          id: string
          infrastructure: NonNullable<Json>
          internal_notes: string | null
          is_corner: boolean
          is_covered: boolean
          level_label: string | null
          lot_number: string | null
          official_area_sqm: number | null
          price_source: Json | null
          project_id: string
          public_identifier: string
          status: string
          superseded_by_lot_id: string | null
          unit_quantity: number | null
          updated_at: string
          updated_by: string | null
          commercial_signed_food_point_sale: string | null
          contract_signed_space_sale: string | null
        }
        ComputedFields:
          | "commercial_signed_food_point_sale"
          | "contract_signed_space_sale"
        Insert: {
          accessibility_notes?: string | null
          archived_at?: string | null
          area_validation_status?: string
          block?: string | null
          calculated_area_sqm?: number | null
          cession_id?: string | null
          cession_original_pricing?: Json | null
          cession_value?: number | null
          commercial_notes?: string | null
          commercial_package_principal_lot_id?: string | null
          commercial_package_reconciliation_pending?: boolean
          commercial_package_role?: string | null
          commercial_unit?: string
          created_at?: string
          created_by?: string | null
          depth_meters?: number | null
          description?: string | null
          display_name: string
          display_order?: number | null
          entity_id: string
          food_type?: string | null
          frontage_meters?: number | null
          has_electricity?: boolean
          has_internet?: boolean
          has_water?: boolean
          id?: string
          infrastructure?: NonNullable<Json>
          internal_notes?: string | null
          is_corner?: boolean
          is_covered?: boolean
          level_label?: string | null
          lot_number?: string | null
          official_area_sqm?: number | null
          price_source?: Json | null
          project_id: string
          public_identifier: string
          status?: string
          superseded_by_lot_id?: string | null
          unit_quantity?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accessibility_notes?: string | null
          archived_at?: string | null
          area_validation_status?: string
          block?: string | null
          calculated_area_sqm?: number | null
          cession_id?: string | null
          cession_original_pricing?: Json | null
          cession_value?: number | null
          commercial_notes?: string | null
          commercial_package_principal_lot_id?: string | null
          commercial_package_reconciliation_pending?: boolean
          commercial_package_role?: string | null
          commercial_unit?: string
          created_at?: string
          created_by?: string | null
          depth_meters?: number | null
          description?: string | null
          display_name?: string
          display_order?: number | null
          entity_id?: string
          food_type?: string | null
          frontage_meters?: number | null
          has_electricity?: boolean
          has_internet?: boolean
          has_water?: boolean
          id?: string
          infrastructure?: NonNullable<Json>
          internal_notes?: string | null
          is_corner?: boolean
          is_covered?: boolean
          level_label?: string | null
          lot_number?: string | null
          official_area_sqm?: number | null
          price_source?: Json | null
          project_id?: string
          public_identifier?: string
          status?: string
          superseded_by_lot_id?: string | null
          unit_quantity?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commercial_lots_commercial_package_principal_lot_id_fkey"
            columns: ["commercial_package_principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lots_commercial_package_principal_lot_id_fkey"
            columns: ["commercial_package_principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lots_commercial_package_principal_lot_id_fkey"
            columns: ["commercial_package_principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lots_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: true
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lots_entity_project_fk"
            columns: ["entity_id", "project_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "commercial_lots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lots_superseded_by_lot_id_fkey"
            columns: ["superseded_by_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_lots_superseded_by_lot_id_fkey"
            columns: ["superseded_by_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lots_superseded_by_lot_id_fkey"
            columns: ["superseded_by_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_cession_project_fk"
            columns: ["cession_id", "project_id"]
            isOneToOne: false
            referencedRelation: "commercial_space_cessions"
            referencedColumns: ["id", "project_id"]
          },
        ]
      }
      commercial_map_user_preferences: {
        Row: {
          appearance: string
          hydrology_enabled: boolean
          night_enabled: boolean
          quality: string
          rain_enabled: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appearance?: string
          hydrology_enabled?: boolean
          night_enabled?: boolean
          quality?: string
          rain_enabled?: boolean
          user_id?: string
        }
        Update: {
          appearance?: string
          hydrology_enabled?: boolean
          night_enabled?: boolean
          quality?: string
          rain_enabled?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_map_user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      commercial_package_components: {
        Row: {
          component_lot_id: string
          composition_amount: number
          display_name: string
          position: number
          principal_lot_id: string
        }
        ComputedFields: never
        Insert: {
          component_lot_id: string
          composition_amount: number
          display_name: string
          position: number
          principal_lot_id: string
        }
        Update: {
          component_lot_id?: string
          composition_amount?: number
          display_name?: string
          position?: number
          principal_lot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_package_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_package_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_package_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: true
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_package_components_principal_lot_id_fkey"
            columns: ["principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_package_components_principal_lot_id_fkey"
            columns: ["principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_package_components_principal_lot_id_fkey"
            columns: ["principal_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      commercial_package_order_components: {
        Row: {
          component_lot_id: string
          composition_amount: number
          display_name: string
          order_item_id: string
          position: number
          public_identifier: string
        }
        ComputedFields: never
        Insert: {
          component_lot_id: string
          composition_amount: number
          display_name: string
          order_item_id: string
          position: number
          public_identifier: string
        }
        Update: {
          component_lot_id?: string
          composition_amount?: number
          display_name?: string
          order_item_id?: string
          position?: number
          public_identifier?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_package_order_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_package_order_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_package_order_components_component_lot_id_fkey"
            columns: ["component_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "commercial_package_order_components_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_price_rules: {
        Row: {
          block: string | null
          created_at: string
          created_by: string | null
          exercise: number
          id: string
          is_active: boolean
          is_corner: boolean | null
          label: string
          notes: string | null
          pavilion_identifier: string | null
          price_per_sqm: number | null
          priority: number
          project_id: string | null
          range_end: number | null
          range_start: number | null
          scope_type: string
          source: string
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block?: string | null
          created_at?: string
          created_by?: string | null
          exercise?: number
          id?: string
          is_active?: boolean
          is_corner?: boolean | null
          label: string
          notes?: string | null
          pavilion_identifier?: string | null
          price_per_sqm?: number | null
          priority: number
          project_id?: string | null
          range_end?: number | null
          range_start?: number | null
          scope_type: string
          source?: string
          stage: string
          updated_at?: string
        }
        Update: {
          block?: string | null
          created_at?: string
          created_by?: string | null
          exercise?: number
          id?: string
          is_active?: boolean
          is_corner?: boolean | null
          label?: string
          notes?: string | null
          pavilion_identifier?: string | null
          price_per_sqm?: number | null
          priority?: number
          project_id?: string | null
          range_end?: number | null
          range_start?: number | null
          scope_type?: string
          source?: string
          stage?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_price_rules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_signature_completions: {
        Row: {
          actor_user_id: string | null
          completed_at: string
          cycle: number
          evidence: string
          item_ids: string[]
          order_id: string
          project_id: string
          registered_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          completed_at: string
          cycle?: number
          evidence: string
          item_ids: string[]
          order_id: string
          project_id: string
          registered_at: string
        }
        Update: {
          actor_user_id?: string | null
          completed_at?: string
          cycle?: number
          evidence?: string
          item_ids?: string[]
          order_id?: string
          project_id?: string
          registered_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_signature_completions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_signature_completions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_space_cessions: {
        Row: {
          beneficiary: string
          created_at: string
          created_by: string | null
          edition: number
          exhibitor_id: string | null
          id: string
          marker: string | null
          modality: string
          project_id: string
          purpose: string
          total: number
        }
        ComputedFields: never
        Insert: {
          beneficiary: string
          created_at?: string
          created_by?: string | null
          edition: number
          exhibitor_id?: string | null
          id: string
          marker?: string | null
          modality?: string
          project_id: string
          purpose: string
          total?: number
        }
        Update: {
          beneficiary?: string
          created_at?: string
          created_by?: string | null
          edition?: number
          exhibitor_id?: string | null
          id?: string
          marker?: string | null
          modality?: string
          project_id?: string
          purpose?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_space_cessions_exhibitor_id_fkey"
            columns: ["exhibitor_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_space_cessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_people: {
        Row: {
          avatar_path: string | null
          created_at: string
          display_name: string
          id: string
          legacy_photo: boolean
          org_id: string
          updated_at: string
          user_id: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          display_name: string
          id?: string
          legacy_photo?: boolean
          org_id: string
          updated_at?: string
          user_id?: string | null
          version?: number
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          legacy_photo?: boolean
          org_id?: string
          updated_at?: string
          user_id?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "commission_people_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_responsibles: {
        Row: {
          active: boolean
          commission_id: string
          created_at: string
          display_name: string
          display_order: number
          id: string
          is_primary: boolean
          normalized_name: string | null
          org_id: string
          person_id: string
          relationship_role: string
          responsible_type: string
          updated_at: string
          user_id: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          commission_id: string
          created_at?: string
          display_name: string
          display_order?: number
          id?: string
          is_primary?: boolean
          normalized_name?: never
          org_id: string
          person_id: string
          relationship_role?: string
          responsible_type?: string
          updated_at?: string
          user_id?: string | null
          version?: number
        }
        Update: {
          active?: boolean
          commission_id?: string
          created_at?: string
          display_name?: string
          display_order?: number
          id?: string
          is_primary?: boolean
          normalized_name?: never
          org_id?: string
          person_id?: string
          relationship_role?: string
          responsible_type?: string
          updated_at?: string
          user_id?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "commission_responsibles_commission_org_fkey"
            columns: ["commission_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "commission_responsibles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_person_org_fk"
            columns: ["person_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commission_people"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      commissions: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          is_legacy: boolean
          is_official: boolean
          nome: string
          normalized_name: string | null
          org_id: string
          slug: string
          unit_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          is_legacy?: boolean
          is_official?: boolean
          nome: string
          normalized_name?: never
          org_id: string
          slug: string
          unit_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          is_legacy?: boolean
          is_official?: boolean
          nome?: string
          normalized_name?: never
          org_id?: string
          slug?: string
          unit_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      committee_mobility_forms: {
        Row: {
          committee_id: string
          committee_name_snapshot: string
          created_at: string
          id: string
          needs_electric_car: boolean
          needs_scooter: boolean
          operational_responsible_email: string | null
          operational_responsible_name: string | null
          operational_responsible_phone: string | null
          org_id: string
          president_name_snapshot: string
          submission_status: string
          submitted_at: string | null
          submitted_by_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          committee_id: string
          committee_name_snapshot: string
          created_at?: string
          id?: string
          needs_electric_car?: boolean
          needs_scooter?: boolean
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id: string
          president_name_snapshot: string
          submission_status?: string
          submitted_at?: string | null
          submitted_by_user_id?: string | null
          updated_at?: string
        }
        Update: {
          committee_id?: string
          committee_name_snapshot?: string
          created_at?: string
          id?: string
          needs_electric_car?: boolean
          needs_scooter?: boolean
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id?: string
          president_name_snapshot?: string
          submission_status?: string
          submitted_at?: string | null
          submitted_by_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_mobility_forms_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_mobility_forms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_mobility_members: {
        Row: {
          access_electric_car: boolean
          access_scooter: boolean
          access_status: string
          committee_id: string
          created_at: string
          form_id: string
          id: string
          member_identifier: string | null
          member_name: string
          member_role: string | null
          notes: string | null
          org_id: string
          qr_access_free: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_electric_car?: boolean
          access_scooter?: boolean
          access_status?: string
          committee_id: string
          created_at?: string
          form_id: string
          id?: string
          member_identifier?: string | null
          member_name: string
          member_role?: string | null
          notes?: string | null
          org_id: string
          qr_access_free?: boolean
          updated_at?: string
        }
        Update: {
          access_electric_car?: boolean
          access_scooter?: boolean
          access_status?: string
          committee_id?: string
          created_at?: string
          form_id?: string
          id?: string
          member_identifier?: string | null
          member_name?: string
          member_role?: string | null
          notes?: string | null
          org_id?: string
          qr_access_free?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_mobility_members_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_mobility_members_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "committee_mobility_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_mobility_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_evento_anexos: {
        Row: {
          caption: string | null
          created_at: string
          event_id: string
          file_name: string
          file_path: string
          id: string
          kind: string
          mime_type: string
          org_id: string
          size_bytes: number
          updated_at: string
          uploaded_by: string | null
          uploader_name: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          event_id: string
          file_name: string
          file_path: string
          id?: string
          kind?: string
          mime_type: string
          org_id: string
          size_bytes?: number
          updated_at?: string
          uploaded_by?: string | null
          uploader_name?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          event_id?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          mime_type?: string
          org_id?: string
          size_bytes?: number
          updated_at?: string
          uploaded_by?: string | null
          uploader_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_evento_anexos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronograma_evento_anexos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronograma_evento_anexos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_evento_comissoes: {
        Row: {
          commission_id: string | null
          commission_name_snapshot: string | null
          commission_slug: string | null
          created_at: string
          event_id: string
          id: string
          org_id: string
          relation_role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_id?: string | null
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          event_id: string
          id?: string
          org_id: string
          relation_role?: string
          updated_at?: string
        }
        Update: {
          commission_id?: string | null
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          event_id?: string
          id?: string
          org_id?: string
          relation_role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_evento_comissoes_commission_org_fkey"
            columns: ["commission_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_evento_comissoes_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_evento_comissoes_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      cronograma_evento_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string | null
          entity_type: string
          event_id: string
          id: string
          new_value: Json | null
          previous_value: Json | null
          request_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          event_id: string
          id?: string
          new_value?: Json | null
          previous_value?: Json | null
          request_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          event_id?: string
          id?: string
          new_value?: Json | null
          previous_value?: Json | null
          request_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_evento_logs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronograma_evento_logs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_evento_responsaveis: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_primary: boolean
          name_snapshot: string | null
          org_id: string
          org_member_user_id: string | null
          person_id: string | null
          responsible_type: string
          role: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_primary?: boolean
          name_snapshot?: string | null
          org_id: string
          org_member_user_id?: string | null
          person_id?: string | null
          responsible_type?: string
          role?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_primary?: boolean
          name_snapshot?: string | null
          org_id?: string
          org_member_user_id?: string | null
          person_id?: string | null
          responsible_type?: string
          role?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_evento_responsaveis_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_evento_responsaveis_event_org_fkey"
            columns: ["event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_evento_responsaveis_person_org_fk"
            columns: ["person_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commission_people"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      cronograma_evento_tombstones: {
        Row: {
          deleted_at: string
          deleted_by_user_id: string
          deleted_event_id: string | null
          id: string
          org_id: string
          source_key: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by_user_id: string
          deleted_event_id?: string | null
          id?: string
          org_id: string
          source_key: string
        }
        Update: {
          deleted_at?: string
          deleted_by_user_id?: string
          deleted_event_id?: string | null
          id?: string
          org_id?: string
          source_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_evento_tombstones_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_eventos: {
        Row: {
          category: string
          category_key: string | null
          commission_name: string | null
          commission_slug: string | null
          created_at: string
          created_by_user_id: string | null
          days_remaining: number | null
          decision_needed: string | null
          description: string | null
          end_date: string | null
          end_time: string | null
          event_time: string | null
          event_type: string
          has_exact_date: boolean
          id: string
          is_official_seed: boolean
          linked_commissions: NonNullable<Json>
          location: string | null
          location_code: string | null
          lock_version: number
          month_label: string | null
          notify_all_commission_members: boolean
          org_id: string
          origin_commission_id: string | null
          origin_source: string
          pending_reason: string | null
          planning_restricted: boolean
          priority: string
          responsible_name: string | null
          source_cell: string | null
          source_key: string
          source_note: string | null
          source_row: string | null
          source_sheet: string
          source_year: number
          start_date: string | null
          start_time: string | null
          status: string
          subevents: NonNullable<Json>
          title: string
          updated_at: string
          week_label: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          category_key?: string | null
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          created_by_user_id?: string | null
          days_remaining?: number | null
          decision_needed?: string | null
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          event_time?: string | null
          event_type?: string
          has_exact_date?: boolean
          id?: string
          is_official_seed?: boolean
          linked_commissions?: NonNullable<Json>
          location?: string | null
          location_code?: string | null
          lock_version?: number
          month_label?: string | null
          notify_all_commission_members?: boolean
          org_id: string
          origin_commission_id?: string | null
          origin_source?: string
          pending_reason?: string | null
          planning_restricted?: boolean
          priority?: string
          responsible_name?: string | null
          source_cell?: string | null
          source_key: string
          source_note?: string | null
          source_row?: string | null
          source_sheet?: string
          source_year?: number
          start_date?: string | null
          start_time?: string | null
          status?: string
          subevents?: NonNullable<Json>
          title: string
          updated_at?: string
          week_label?: string | null
        }
        Update: {
          category?: string
          category_key?: string | null
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          created_by_user_id?: string | null
          days_remaining?: number | null
          decision_needed?: string | null
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          event_time?: string | null
          event_type?: string
          has_exact_date?: boolean
          id?: string
          is_official_seed?: boolean
          linked_commissions?: NonNullable<Json>
          location?: string | null
          location_code?: string | null
          lock_version?: number
          month_label?: string | null
          notify_all_commission_members?: boolean
          org_id?: string
          origin_commission_id?: string | null
          origin_source?: string
          pending_reason?: string | null
          planning_restricted?: boolean
          priority?: string
          responsible_name?: string | null
          source_cell?: string | null
          source_key?: string
          source_note?: string | null
          source_row?: string | null
          source_sheet?: string
          source_year?: number
          start_date?: string | null
          start_time?: string | null
          status?: string
          subevents?: NonNullable<Json>
          title?: string
          updated_at?: string
          week_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_eventos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronograma_eventos_origin_commission_id_fkey"
            columns: ["origin_commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_location_watchers: {
        Row: {
          created_at: string
          id: string
          location_code: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_code: string
          org_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_code?: string
          org_id?: string
          user_id?: string
        }
        Relationships: []
      }
      cronograma_planning_viewers: {
        Row: {
          created_at: string
          id: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          user_id?: string
        }
        Relationships: []
      }
      cronograma_subevento_acoes: {
        Row: {
          commission_name: string | null
          commission_slug: string | null
          created_at: string
          id: string
          is_done: boolean
          notes: string | null
          org_id: string
          responsible_name: string | null
          responsible_user_id: string | null
          sort_order: number
          start_time: string | null
          subevent_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          notes?: string | null
          org_id: string
          responsible_name?: string | null
          responsible_user_id?: string | null
          sort_order?: number
          start_time?: string | null
          subevent_id: string
          title: string
          updated_at?: string
        }
        Update: {
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          notes?: string | null
          org_id?: string
          responsible_name?: string | null
          responsible_user_id?: string | null
          sort_order?: number
          start_time?: string | null
          subevent_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_acoes_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subevento_comissoes: {
        Row: {
          commission_id: string | null
          commission_name_snapshot: string | null
          commission_slug: string | null
          created_at: string
          id: string
          org_id: string
          relation_role: string
          subevent_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_id?: string | null
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          id?: string
          org_id: string
          relation_role?: string
          subevent_id: string
          updated_at?: string
        }
        Update: {
          commission_id?: string | null
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          id?: string
          org_id?: string
          relation_role?: string
          subevent_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_comissoes_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subevento_convidados: {
        Row: {
          category: string | null
          created_at: string
          id: string
          name: string
          org_id: string
          sort_order: number
          subevent_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          name: string
          org_id: string
          sort_order?: number
          subevent_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort_order?: number
          subevent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_convidados_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subevento_orcamento_itens: {
        Row: {
          amount: number
          created_at: string
          id: string
          item: string
          org_id: string
          sort_order: number
          subevent_id: string
          supplier: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          item: string
          org_id: string
          sort_order?: number
          subevent_id: string
          supplier?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          item?: string
          org_id?: string
          sort_order?: number
          subevent_id?: string
          supplier?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_orcamento_itens_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subevento_providencias: {
        Row: {
          commission_name: string | null
          commission_slug: string | null
          created_at: string
          description: string
          id: string
          is_done: boolean
          note: string | null
          org_id: string
          responsible_name: string | null
          responsible_user_id: string | null
          sort_order: number
          subevent_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          description: string
          id?: string
          is_done?: boolean
          note?: string | null
          org_id: string
          responsible_name?: string | null
          responsible_user_id?: string | null
          sort_order?: number
          subevent_id: string
          updated_at?: string
        }
        Update: {
          commission_name?: string | null
          commission_slug?: string | null
          created_at?: string
          description?: string
          id?: string
          is_done?: boolean
          note?: string | null
          org_id?: string
          responsible_name?: string | null
          responsible_user_id?: string | null
          sort_order?: number
          subevent_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_providencias_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subevento_responsaveis: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          name_snapshot: string | null
          org_id: string
          org_member_user_id: string | null
          person_id: string | null
          responsible_type: string
          role: string | null
          subevent_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          name_snapshot?: string | null
          org_id: string
          org_member_user_id?: string | null
          person_id?: string | null
          responsible_type?: string
          role?: string | null
          subevent_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          name_snapshot?: string | null
          org_id?: string
          org_member_user_id?: string | null
          person_id?: string | null
          responsible_type?: string
          role?: string | null
          subevent_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subevento_responsaveis_person_org_fk"
            columns: ["person_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commission_people"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_subevento_responsaveis_subevent_id_fkey"
            columns: ["subevent_id"]
            isOneToOne: false
            referencedRelation: "cronograma_subeventos"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_subeventos: {
        Row: {
          commission_name_snapshot: string | null
          commission_slug: string | null
          created_at: string
          description: string | null
          end_date: string | null
          end_time: string | null
          id: string
          legacy_key: string | null
          lock_version: number
          org_id: string
          parent_event_id: string
          priority: string
          responsible_name: string | null
          responsible_name_snapshot: string | null
          sort_order: number
          start_date: string | null
          start_time: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          id?: string
          legacy_key?: string | null
          lock_version?: number
          org_id: string
          parent_event_id: string
          priority?: string
          responsible_name?: string | null
          responsible_name_snapshot?: string | null
          sort_order?: number
          start_date?: string | null
          start_time?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          commission_name_snapshot?: string | null
          commission_slug?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          id?: string
          legacy_key?: string | null
          lock_version?: number
          org_id?: string
          parent_event_id?: string
          priority?: string
          responsible_name?: string | null
          responsible_name_snapshot?: string | null
          sort_order?: number
          start_date?: string | null
          start_time?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_subeventos_parent_org_fkey"
            columns: ["parent_event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "cronograma_subeventos_parent_org_fkey"
            columns: ["parent_event_id", "org_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      cronograma_unidade_anexos: {
        Row: {
          caption: string | null
          commission_id: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          kind: string
          mime_type: string | null
          org_id: string
          size_bytes: number | null
          updated_at: string
          uploaded_by: string | null
          uploader_name: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          commission_id: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          kind?: string
          mime_type?: string | null
          org_id: string
          size_bytes?: number | null
          updated_at?: string
          uploaded_by?: string | null
          uploader_name?: string | null
        }
        Update: {
          caption?: string | null
          commission_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          mime_type?: string | null
          org_id?: string
          size_bytes?: number | null
          updated_at?: string
          uploaded_by?: string | null
          uploader_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_unidade_anexos_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      electric_carts: {
        Row: {
          codigo: string
          comissao: string | null
          created_at: string
          cycle_year: number
          devolucao_em: string | null
          devolucao_prevista_em: string | null
          empresa_slug: string | null
          id: string
          nome: string | null
          nome_externo: string | null
          observacoes: string | null
          org_id: string
          responsavel_user_id: string | null
          retirada_em: string | null
          status: Database["public"]["Enums"]["cart_status"]
          tipo_responsavel: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          comissao?: string | null
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          devolucao_prevista_em?: string | null
          empresa_slug?: string | null
          id?: string
          nome?: string | null
          nome_externo?: string | null
          observacoes?: string | null
          org_id: string
          responsavel_user_id?: string | null
          retirada_em?: string | null
          status?: Database["public"]["Enums"]["cart_status"]
          tipo_responsavel?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          comissao?: string | null
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          devolucao_prevista_em?: string | null
          empresa_slug?: string | null
          id?: string
          nome?: string | null
          nome_externo?: string | null
          observacoes?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          retirada_em?: string | null
          status?: Database["public"]["Enums"]["cart_status"]
          tipo_responsavel?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "electric_carts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_assignment_notifications: {
        Row: {
          created_at: string
          error_message: string | null
          event_id: string
          id: string
          org_id: string
          sent_at: string | null
          source: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_id: string
          id?: string
          org_id: string
          sent_at?: string | null
          source: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_id?: string
          id?: string
          org_id?: string
          sent_at?: string | null
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_assignment_notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_assignment_notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reminder_deliveries: {
        Row: {
          channel: string
          created_at: string
          event_id: string
          event_version: number
          id: string
          idempotency_key: string
          last_error: string | null
          notification_date: string | null
          notification_type: string
          offset_minutes: number
          org_id: string
          scheduled_for: string
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          event_id: string
          event_version: number
          id?: string
          idempotency_key: string
          last_error?: string | null
          notification_date?: string | null
          notification_type?: string
          offset_minutes: number
          org_id: string
          scheduled_for: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          event_id?: string
          event_version?: number
          id?: string
          idempotency_key?: string
          last_error?: string | null
          notification_date?: string | null
          notification_type?: string
          offset_minutes?: number
          org_id?: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reminder_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminder_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminder_deliveries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          created_by_user_id: string
          cycle_year: number
          descricao: string | null
          external_id: string | null
          fim_em: string
          id: string
          inicio_em: string
          local: string | null
          org_id: string
          origem: string | null
          responsavel_user_id: string | null
          tipo_tag: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          descricao?: string | null
          external_id?: string | null
          fim_em: string
          id?: string
          inicio_em: string
          local?: string | null
          org_id: string
          origem?: string | null
          responsavel_user_id?: string | null
          tipo_tag?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          descricao?: string | null
          external_id?: string | null
          fim_em?: string
          id?: string
          inicio_em?: string
          local?: string | null
          org_id?: string
          origem?: string | null
          responsavel_user_id?: string | null
          tipo_tag?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_approvals: {
        Row: {
          acted_at: string
          acted_by: string
          action: string
          cycle_year: number
          expense_id: string
          id: string
          new_status: Database["public"]["Enums"]["expense_status"]
          org_id: string
          previous_status: Database["public"]["Enums"]["expense_status"] | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          acted_at?: string
          acted_by: string
          action: string
          cycle_year?: number
          expense_id: string
          id?: string
          new_status: Database["public"]["Enums"]["expense_status"]
          org_id: string
          previous_status?: Database["public"]["Enums"]["expense_status"] | null
          reason?: string | null
        }
        Update: {
          acted_at?: string
          acted_by?: string
          action?: string
          cycle_year?: number
          expense_id?: string
          id?: string
          new_status?: Database["public"]["Enums"]["expense_status"]
          org_id?: string
          previous_status?: Database["public"]["Enums"]["expense_status"] | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_approvals_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_approvals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          active: boolean
          created_at: string
          icon: string | null
          id: string
          name: string
          org_id: string
          requires_document: boolean
          requires_transport: boolean
          requires_vehicle: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          org_id: string
          requires_document?: boolean
          requires_transport?: boolean
          requires_vehicle?: boolean
        }
        Update: {
          active?: boolean
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          org_id?: string
          requires_document?: boolean
          requires_transport?: boolean
          requires_vehicle?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_documents: {
        Row: {
          access_key: string | null
          created_at: string
          cycle_year: number
          document_type: string | null
          expense_id: string
          extracted_payload_json: Json | null
          extracted_total: number | null
          extraction_status: Database["public"]["Enums"]["extraction_status"]
          file_type: string | null
          file_url: string | null
          id: string
          invoice_number: string | null
          invoice_series: string | null
          issue_datetime: string | null
          issuer_document: string | null
          issuer_name: string | null
          org_id: string
          qr_raw: string | null
          qr_url: string | null
          validation_status: string | null
        }
        ComputedFields: never
        Insert: {
          access_key?: string | null
          created_at?: string
          cycle_year?: number
          document_type?: string | null
          expense_id: string
          extracted_payload_json?: Json | null
          extracted_total?: number | null
          extraction_status?: Database["public"]["Enums"]["extraction_status"]
          file_type?: string | null
          file_url?: string | null
          id?: string
          invoice_number?: string | null
          invoice_series?: string | null
          issue_datetime?: string | null
          issuer_document?: string | null
          issuer_name?: string | null
          org_id: string
          qr_raw?: string | null
          qr_url?: string | null
          validation_status?: string | null
        }
        Update: {
          access_key?: string | null
          created_at?: string
          cycle_year?: number
          document_type?: string | null
          expense_id?: string
          extracted_payload_json?: Json | null
          extracted_total?: number | null
          extraction_status?: Database["public"]["Enums"]["extraction_status"]
          file_type?: string | null
          file_url?: string | null
          id?: string
          invoice_number?: string | null
          invoice_series?: string | null
          issue_datetime?: string | null
          issuer_document?: string | null
          issuer_name?: string | null
          org_id?: string
          qr_raw?: string | null
          qr_url?: string | null
          validation_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_documents_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category_id: string | null
          committed_cents: number | null
          committed_on: string | null
          created_at: string
          created_by_user_id: string
          cycle_year: number
          description: string | null
          event_id: string | null
          expense_date: string
          financial_budget_line_id: string | null
          financial_cancel_reason: string | null
          financial_category_id: string | null
          financial_commission_id: string | null
          financial_due_date: string | null
          financial_edition_id: string | null
          financial_notes: string | null
          financial_status: string | null
          financial_updated_at: string | null
          financial_updated_by: string | null
          financial_version: number
          id: string
          member_user_id: string | null
          org_id: string
          origem_lancamento: string
          paid_by_name: string | null
          paid_by_user_id: string | null
          payee_name: string | null
          payee_reference_id: string | null
          payment_method: string | null
          pix_key: string | null
          pix_key_type: Database["public"]["Enums"]["pix_key_type"] | null
          planned_cents: number | null
          planned_on: string | null
          status: Database["public"]["Enums"]["expense_status"]
          title: string
          transport_id: string | null
          updated_at: string
          vehicle_id: string | null
          financial_expense_json: Json | null
        }
        ComputedFields: "financial_expense_json"
        Insert: {
          amount?: number
          category_id?: string | null
          committed_cents?: number | null
          committed_on?: string | null
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          description?: string | null
          event_id?: string | null
          expense_date?: string
          financial_budget_line_id?: string | null
          financial_cancel_reason?: string | null
          financial_category_id?: string | null
          financial_commission_id?: string | null
          financial_due_date?: string | null
          financial_edition_id?: string | null
          financial_notes?: string | null
          financial_status?: string | null
          financial_updated_at?: string | null
          financial_updated_by?: string | null
          financial_version?: number
          id?: string
          member_user_id?: string | null
          org_id: string
          origem_lancamento?: string
          paid_by_name?: string | null
          paid_by_user_id?: string | null
          payee_name?: string | null
          payee_reference_id?: string | null
          payment_method?: string | null
          pix_key?: string | null
          pix_key_type?: Database["public"]["Enums"]["pix_key_type"] | null
          planned_cents?: number | null
          planned_on?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          title: string
          transport_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          amount?: number
          category_id?: string | null
          committed_cents?: number | null
          committed_on?: string | null
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          description?: string | null
          event_id?: string | null
          expense_date?: string
          financial_budget_line_id?: string | null
          financial_cancel_reason?: string | null
          financial_category_id?: string | null
          financial_commission_id?: string | null
          financial_due_date?: string | null
          financial_edition_id?: string | null
          financial_notes?: string | null
          financial_status?: string | null
          financial_updated_at?: string | null
          financial_updated_by?: string | null
          financial_version?: number
          id?: string
          member_user_id?: string | null
          org_id?: string
          origem_lancamento?: string
          paid_by_name?: string | null
          paid_by_user_id?: string | null
          payee_name?: string | null
          payee_reference_id?: string | null
          payment_method?: string | null
          pix_key?: string | null
          pix_key_type?: Database["public"]["Enums"]["pix_key_type"] | null
          planned_cents?: number | null
          planned_on?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          title?: string
          transport_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_financial_category_fk"
            columns: ["org_id", "financial_category_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "expenses_financial_commission_fk"
            columns: ["financial_commission_id", "org_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "expenses_financial_edition_fk"
            columns: ["org_id", "financial_edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "expenses_financial_line_fk"
            columns: ["financial_budget_line_id"]
            isOneToOne: false
            referencedRelation: "financial_budget_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_expense_payee_reference_fk"
            columns: ["org_id", "payee_reference_id"]
            isOneToOne: false
            referencedRelation: "financial_references"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      fenasoja_events: {
        Row: {
          commission_id: string | null
          cover_color: string | null
          created_at: string
          created_by_user_id: string | null
          descricao: string | null
          fim_em: string
          id: string
          inicio_em: string
          local: string | null
          org_id: string
          responsavel_user_id: string | null
          tipo_tag: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_id?: string | null
          cover_color?: string | null
          created_at?: string
          created_by_user_id?: string | null
          descricao?: string | null
          fim_em: string
          id?: string
          inicio_em: string
          local?: string | null
          org_id: string
          responsavel_user_id?: string | null
          tipo_tag?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          commission_id?: string | null
          cover_color?: string | null
          created_at?: string
          created_by_user_id?: string | null
          descricao?: string | null
          fim_em?: string
          id?: string
          inicio_em?: string
          local?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          tipo_tag?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fenasoja_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_access_roster: {
        Row: {
          active: boolean
          created_at: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          org_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_access_roster_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "financial_restricted_orgs"
            referencedColumns: ["org_id"]
          },
        ]
      }
      financial_audit_events: {
        Row: {
          action: string
          actor_user_id: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          edition_id: string | null
          entity: string
          entity_id: string
          id: string
          org_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          edition_id?: string | null
          entity: string
          entity_id: string
          id?: string
          org_id: string
          reason?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          edition_id?: string | null
          entity?: string
          entity_id?: string
          id?: string
          org_id?: string
          reason?: string | null
        }
        Relationships: []
      }
      financial_budget_lines: {
        Row: {
          active: boolean
          budget_id: string
          category_id: string | null
          created_at: string
          created_by: string
          description: string
          edition_id: string
          extra: NonNullable<Json>
          id: string
          kind: string
          notes: string | null
          org_id: string
          period_end: string | null
          period_start: string | null
          planned_cents: number
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          budget_id: string
          category_id?: string | null
          created_at?: string
          created_by: string
          description: string
          edition_id: string
          extra?: NonNullable<Json>
          id?: string
          kind?: string
          notes?: string | null
          org_id: string
          period_end?: string | null
          period_start?: string | null
          planned_cents: number
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          budget_id?: string
          category_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          edition_id?: string
          extra?: NonNullable<Json>
          id?: string
          kind?: string
          notes?: string | null
          org_id?: string
          period_end?: string | null
          period_start?: string | null
          planned_cents?: number
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_budget_lines_org_id_budget_id_fkey"
            columns: ["org_id", "budget_id"]
            isOneToOne: false
            referencedRelation: "financial_budgets"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_budget_lines_org_id_category_id_fkey"
            columns: ["org_id", "category_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_budgets: {
        Row: {
          budget_cap_cents: number | null
          commission_id: string
          created_at: string
          created_by: string
          edition_id: string
          id: string
          notes: string | null
          org_id: string
          period_end: string | null
          period_start: string | null
          responsible_name: string | null
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          budget_cap_cents?: number | null
          commission_id: string
          created_at?: string
          created_by: string
          edition_id: string
          id?: string
          notes?: string | null
          org_id: string
          period_end?: string | null
          period_start?: string | null
          responsible_name?: string | null
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          budget_cap_cents?: number | null
          commission_id?: string
          created_at?: string
          created_by?: string
          edition_id?: string
          id?: string
          notes?: string | null
          org_id?: string
          period_end?: string | null
          period_start?: string | null
          responsible_name?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_budgets_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_budgets_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_categories: {
        Row: {
          active: boolean
          color: string | null
          created_at: string
          created_by: string
          domain: string
          icon: string | null
          id: string
          name: string
          org_id: string
          parent_id: string | null
          sort_order: number
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          color?: string | null
          created_at?: string
          created_by: string
          domain: string
          icon?: string | null
          id?: string
          name: string
          org_id: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          color?: string | null
          created_at?: string
          created_by?: string
          domain?: string
          icon?: string | null
          id?: string
          name?: string
          org_id?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_categories_org_id_parent_id_fkey"
            columns: ["org_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_custom_fields: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          entity: string
          field_key: string
          field_type: string
          id: string
          label: string
          options: NonNullable<Json>
          org_id: string
          required: boolean
          sort_order: number
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          entity: string
          field_key: string
          field_type: string
          id?: string
          label: string
          options?: NonNullable<Json>
          org_id: string
          required?: boolean
          sort_order?: number
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          entity?: string
          field_key?: string
          field_type?: string
          id?: string
          label?: string
          options?: NonNullable<Json>
          org_id?: string
          required?: boolean
          sort_order?: number
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_custom_fields_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_editions: {
        Row: {
          code: number
          created_at: string
          id: string
          label: string
          org_id: string
          period_end: string
          period_start: string
          status: string
        }
        ComputedFields: never
        Insert: {
          code: number
          created_at?: string
          id?: string
          label: string
          org_id: string
          period_end: string
          period_start: string
          status: string
        }
        Update: {
          code?: number
          created_at?: string
          id?: string
          label?: string
          org_id?: string
          period_end?: string
          period_start?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_editions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_installment_allocations: {
        Row: {
          allocation_id: string
          amount_cents: number
          created_at: string
          id: string
          installment_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_id: string
          amount_cents: number
          created_at?: string
          id?: string
          installment_id: string
          org_id: string
        }
        Update: {
          allocation_id?: string
          amount_cents?: number
          created_at?: string
          id?: string
          installment_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_installment_allocations_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "financial_movement_allocations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_installment_allocations_org_id_installment_id_fkey"
            columns: ["org_id", "installment_id"]
            isOneToOne: false
            referencedRelation: "financial_payment_installments"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_movement_allocations: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          movement_id: string
          obligation_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          movement_id: string
          obligation_id: string
          org_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          movement_id?: string
          obligation_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_movement_allocations_org_id_movement_id_fkey"
            columns: ["org_id", "movement_id"]
            isOneToOne: false
            referencedRelation: "financial_movements"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_movement_allocations_org_id_obligation_id_fkey"
            columns: ["org_id", "obligation_id"]
            isOneToOne: false
            referencedRelation: "financial_obligations"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_movements: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string
          direction: string
          document_path: string | null
          edition_id: string
          id: string
          kind: string
          method: string | null
          notes: string | null
          occurred_on: string
          org_id: string
          reference: string | null
          responsible_name: string | null
          reverses_movement_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          created_by: string
          direction: string
          document_path?: string | null
          edition_id: string
          id?: string
          kind: string
          method?: string | null
          notes?: string | null
          occurred_on: string
          org_id: string
          reference?: string | null
          responsible_name?: string | null
          reverses_movement_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string
          direction?: string
          document_path?: string | null
          edition_id?: string
          id?: string
          kind?: string
          method?: string | null
          notes?: string | null
          occurred_on?: string
          org_id?: string
          reference?: string | null
          responsible_name?: string | null
          reverses_movement_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_movements_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_movements_org_id_reverses_movement_id_fkey"
            columns: ["org_id", "reverses_movement_id"]
            isOneToOne: false
            referencedRelation: "financial_movements"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_mutation_receipts: {
        Row: {
          actor_user_id: string
          created_at: string
          idempotency_key: string
          operation: string
          org_id: string
          request_hash: string
          result: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          idempotency_key: string
          operation: string
          org_id: string
          request_hash: string
          result?: Json | null
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          idempotency_key?: string
          operation?: string
          org_id?: string
          request_hash?: string
          result?: Json | null
        }
        Relationships: []
      }
      financial_obligations: {
        Row: {
          amount_cents: number
          cancel_reason: string | null
          created_at: string
          created_by: string
          description: string
          direction: string
          due_date: string | null
          edition_id: string
          id: string
          org_id: string
          settlement_inconsistent: boolean
          source_id: string | null
          source_type: string
          status: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          cancel_reason?: string | null
          created_at?: string
          created_by: string
          description: string
          direction: string
          due_date?: string | null
          edition_id: string
          id?: string
          org_id: string
          settlement_inconsistent?: boolean
          source_id?: string | null
          source_type: string
          status?: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          amount_cents?: number
          cancel_reason?: string | null
          created_at?: string
          created_by?: string
          description?: string
          direction?: string
          due_date?: string | null
          edition_id?: string
          id?: string
          org_id?: string
          settlement_inconsistent?: boolean
          source_id?: string | null
          source_type?: string
          status?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_obligations_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_payment_installments: {
        Row: {
          active: boolean
          amount_cents: number
          created_at: string
          due_date: string
          id: string
          method: string | null
          org_id: string
          plan_id: string
          sequence: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_cents: number
          created_at?: string
          due_date: string
          id?: string
          method?: string | null
          org_id: string
          plan_id: string
          sequence: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount_cents?: number
          created_at?: string
          due_date?: string
          id?: string
          method?: string | null
          org_id?: string
          plan_id?: string
          sequence?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_payment_installments_org_id_plan_id_fkey"
            columns: ["org_id", "plan_id"]
            isOneToOne: false
            referencedRelation: "financial_payment_plans"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_payment_plans: {
        Row: {
          active: boolean
          condition: string
          created_at: string
          created_by: string
          default_method: string | null
          edition_id: string
          id: string
          obligation_id: string | null
          org_id: string
          source_id: string
          source_type: string
          total_cents: number
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          condition: string
          created_at?: string
          created_by: string
          default_method?: string | null
          edition_id: string
          id?: string
          obligation_id?: string | null
          org_id: string
          source_id: string
          source_type: string
          total_cents: number
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          condition?: string
          created_at?: string
          created_by?: string
          default_method?: string | null
          edition_id?: string
          id?: string
          obligation_id?: string | null
          org_id?: string
          source_id?: string
          source_type?: string
          total_cents?: number
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_payment_plans_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_payment_plans_org_id_obligation_id_fkey"
            columns: ["org_id", "obligation_id"]
            isOneToOne: false
            referencedRelation: "financial_obligations"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_references: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          funding_type: string
          id: string
          kind: string
          name: string
          normalized_name: string | null
          org_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          funding_type?: string
          id?: string
          kind: string
          name: string
          normalized_name?: never
          org_id: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          funding_type?: string
          id?: string
          kind?: string
          name?: string
          normalized_name?: never
          org_id?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_references_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_restricted_orgs: {
        Row: {
          created_at: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          org_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_restricted_orgs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_revenues: {
        Row: {
          category_id: string | null
          competence_date: string | null
          confirmed_cents: number | null
          counterparty: string | null
          counterparty_reference_id: string | null
          created_at: string
          created_by: string
          description: string
          due_date: string | null
          edition_id: string
          extra: NonNullable<Json>
          funding_source_reference_id: string | null
          funding_type: string
          id: string
          notes: string | null
          org_id: string
          projected_cents: number
          responsible_name: string | null
          status: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          competence_date?: string | null
          confirmed_cents?: number | null
          counterparty?: string | null
          counterparty_reference_id?: string | null
          created_at?: string
          created_by: string
          description: string
          due_date?: string | null
          edition_id: string
          extra?: NonNullable<Json>
          funding_source_reference_id?: string | null
          funding_type?: string
          id?: string
          notes?: string | null
          org_id: string
          projected_cents: number
          responsible_name?: string | null
          status?: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          category_id?: string | null
          competence_date?: string | null
          confirmed_cents?: number | null
          counterparty?: string | null
          counterparty_reference_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          due_date?: string | null
          edition_id?: string
          extra?: NonNullable<Json>
          funding_source_reference_id?: string | null
          funding_type?: string
          id?: string
          notes?: string | null
          org_id?: string
          projected_cents?: number
          responsible_name?: string | null
          status?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_revenue_counterparty_reference_fk"
            columns: ["org_id", "counterparty_reference_id"]
            isOneToOne: false
            referencedRelation: "financial_references"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_revenue_funding_reference_fk"
            columns: ["org_id", "funding_source_reference_id"]
            isOneToOne: false
            referencedRelation: "financial_references"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_revenues_org_id_category_id_fkey"
            columns: ["org_id", "category_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_revenues_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_scenario_observations: {
        Row: {
          amounts: NonNullable<Json>
          basis: string
          bucket: string
          coverage_complete: boolean
          edition_id: string
          generation: string
          observed_on: string
        }
        ComputedFields: never
        Insert: {
          amounts: NonNullable<Json>
          basis: string
          bucket: string
          coverage_complete: boolean
          edition_id: string
          generation: string
          observed_on: string
        }
        Update: {
          amounts?: NonNullable<Json>
          basis?: string
          bucket?: string
          coverage_complete?: boolean
          edition_id?: string
          generation?: string
          observed_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_scenario_observations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "financial_scenario_sources"
            referencedColumns: ["edition_id"]
          },
        ]
      }
      financial_scenario_pavilions: {
        Row: {
          category: string
          entity_id: string
          physical_number: number
          project_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          entity_id: string
          physical_number: number
          project_id: string
        }
        Update: {
          category?: string
          entity_id?: string
          physical_number?: number
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_scenario_pavilions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: true
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_scenario_pavilions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_scenario_revenue_links: {
        Row: {
          category: string
          edition_id: string
          org_id: string
          origin_id: string | null
          origin_kind: string
          revenue_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          category: string
          edition_id: string
          org_id: string
          origin_id?: string | null
          origin_kind: string
          revenue_id: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          category?: string
          edition_id?: string
          org_id?: string
          origin_id?: string | null
          origin_kind?: string
          revenue_id?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_scenario_revenue_links_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_scenario_sources"
            referencedColumns: ["org_id", "edition_id"]
          },
          {
            foreignKeyName: "financial_scenario_revenue_links_revenue_id_fkey"
            columns: ["revenue_id"]
            isOneToOne: true
            referencedRelation: "financial_revenues"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_scenario_sources: {
        Row: {
          calculation_version: string
          edition_id: string
          forecast_window_days: number
          org_id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          calculation_version?: string
          edition_id: string
          forecast_window_days?: number
          org_id: string
          project_id: string
        }
        Update: {
          calculation_version?: string
          edition_id?: string
          forecast_window_days?: number
          org_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_scenario_sources_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: true
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "financial_scenario_sources_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_scenarios: {
        Row: {
          assumptions: NonNullable<Json>
          author_kind: string
          created_at: string
          created_by: string | null
          edition_id: string
          id: string
          money_unit: string
          notes: string | null
          org_id: string
          reference_key: string | null
          scenario_key: string
          schema_version: number
          version: number
        }
        ComputedFields: never
        Insert: {
          assumptions: NonNullable<Json>
          author_kind?: string
          created_at?: string
          created_by?: string | null
          edition_id: string
          id?: string
          money_unit?: string
          notes?: string | null
          org_id: string
          reference_key?: string | null
          scenario_key: string
          schema_version?: number
          version: number
        }
        Update: {
          assumptions?: NonNullable<Json>
          author_kind?: string
          created_at?: string
          created_by?: string | null
          edition_id?: string
          id?: string
          money_unit?: string
          notes?: string | null
          org_id?: string
          reference_key?: string | null
          scenario_key?: string
          schema_version?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_scenarios_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      financial_sponsorships: {
        Row: {
          confirmed_free_cents: number
          confirmed_rouanet_cents: number
          created_at: string
          created_by: string
          declared_cents: number | null
          due_date: string | null
          edition_id: string
          extra: NonNullable<Json>
          id: string
          in_kind_description: string | null
          in_kind_value_cents: number | null
          name: string
          negotiation_status: string
          notes: string | null
          org_id: string
          projected_free_cents: number
          projected_rouanet_cents: number
          responsible_name: string | null
          signed_on: string | null
          summit_credentials: number
          tier: string
          updated_at: string
          updated_by: string
          vehicle_credentials: number
          version: number
        }
        ComputedFields: never
        Insert: {
          confirmed_free_cents?: number
          confirmed_rouanet_cents?: number
          created_at?: string
          created_by: string
          declared_cents?: number | null
          due_date?: string | null
          edition_id: string
          extra?: NonNullable<Json>
          id?: string
          in_kind_description?: string | null
          in_kind_value_cents?: number | null
          name: string
          negotiation_status?: string
          notes?: string | null
          org_id: string
          projected_free_cents?: number
          projected_rouanet_cents?: number
          responsible_name?: string | null
          signed_on?: string | null
          summit_credentials?: number
          tier?: string
          updated_at?: string
          updated_by: string
          vehicle_credentials?: number
          version?: number
        }
        Update: {
          confirmed_free_cents?: number
          confirmed_rouanet_cents?: number
          created_at?: string
          created_by?: string
          declared_cents?: number | null
          due_date?: string | null
          edition_id?: string
          extra?: NonNullable<Json>
          id?: string
          in_kind_description?: string | null
          in_kind_value_cents?: number | null
          name?: string
          negotiation_status?: string
          notes?: string | null
          org_id?: string
          projected_free_cents?: number
          projected_rouanet_cents?: number
          responsible_name?: string | null
          signed_on?: string | null
          summit_credentials?: number
          tier?: string
          updated_at?: string
          updated_by?: string
          vehicle_credentials?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_sponsorships_org_id_edition_id_fkey"
            columns: ["org_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "financial_editions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      fuel_records: {
        Row: {
          created_at: string
          cupom_fiscal_url: string | null
          cycle_year: number
          id: string
          km_abastecimento: number | null
          litros: number | null
          observacoes: string | null
          org_id: string
          posto: string | null
          registrado_por_user_id: string | null
          updated_at: string
          valor: number | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cupom_fiscal_url?: string | null
          cycle_year?: number
          id?: string
          km_abastecimento?: number | null
          litros?: number | null
          observacoes?: string | null
          org_id: string
          posto?: string | null
          registrado_por_user_id?: string | null
          updated_at?: string
          valor?: number | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          cupom_fiscal_url?: string | null
          cycle_year?: number
          id?: string
          km_abastecimento?: number | null
          litros?: number | null
          observacoes?: string | null
          org_id?: string
          posto?: string | null
          registrado_por_user_id?: string | null
          updated_at?: string
          valor?: number | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_records_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fuel_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_beverage_destinations: {
        Row: {
          archived: boolean
          commission_id: string | null
          id: string
          name: string
          park_reference: string
          project_id: string
          responsible: string
          structure_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          commission_id?: string | null
          id: string
          name: string
          park_reference: string
          project_id: string
          responsible: string
          structure_id?: string | null
        }
        Update: {
          archived?: boolean
          commission_id?: string | null
          id?: string
          name?: string
          park_reference?: string
          project_id?: string
          responsible?: string
          structure_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_destinations_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_beverage_destinations_project_id_id_fkey"
            columns: ["project_id", "id"]
            isOneToOne: true
            referencedRelation: "gastro_beverage_operations"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_destinations_structure_id_fkey"
            columns: ["structure_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_beverage_lines: {
        Row: {
          content: number
          cost_basis: string | null
          cost_brl: number | null
          movement_id: string
          pack_id: string
          project_id: string
          quantity: number
          unit: string
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          content: number
          cost_basis?: string | null
          cost_brl?: number | null
          movement_id: string
          pack_id: string
          project_id: string
          quantity: number
          unit: string
          unit_cost?: number | null
        }
        Update: {
          content?: number
          cost_basis?: string | null
          cost_brl?: number | null
          movement_id?: string
          pack_id?: string
          project_id?: string
          quantity?: number
          unit?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_lines_project_id_movement_id_fkey"
            columns: ["project_id", "movement_id"]
            isOneToOne: false
            referencedRelation: "gastro_beverage_movements"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_lines_project_id_pack_id_fkey"
            columns: ["project_id", "pack_id"]
            isOneToOne: false
            referencedRelation: "gastro_beverage_packs"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_beverage_movements: {
        Row: {
          at_time: string
          day: string
          destination_id: string
          direction: string
          dispatcher: string
          id: string
          invoice: string | null
          origin: string | null
          original_id: string | null
          project_id: string
          recipient: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          at_time: string
          day: string
          destination_id: string
          direction: string
          dispatcher: string
          id: string
          invoice?: string | null
          origin?: string | null
          original_id?: string | null
          project_id: string
          recipient: string
          supplier_id?: string | null
        }
        Update: {
          at_time?: string
          day?: string
          destination_id?: string
          direction?: string
          dispatcher?: string
          id?: string
          invoice?: string | null
          origin?: string | null
          original_id?: string | null
          project_id?: string
          recipient?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_movements_project_id_destination_id_fkey"
            columns: ["project_id", "destination_id"]
            isOneToOne: false
            referencedRelation: "gastro_beverage_destinations"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_movements_project_id_id_fkey"
            columns: ["project_id", "id"]
            isOneToOne: true
            referencedRelation: "gastro_beverage_operations"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_movements_project_id_original_id_fkey"
            columns: ["project_id", "original_id"]
            isOneToOne: false
            referencedRelation: "gastro_beverage_movements"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_movements_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_beverage_operations: {
        Row: {
          actor_id: string
          actor_name: string
          id: string
          kind: string
          payload: NonNullable<Json>
          project_id: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_name: string
          id: string
          kind: string
          payload: NonNullable<Json>
          project_id: string
          recorded_at?: string
        }
        Update: {
          actor_id?: string
          actor_name?: string
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          project_id?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_operations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
        ]
      }
      gastro_beverage_packs: {
        Row: {
          archived: boolean
          content: number
          id: string
          label: string
          product_id: string
          project_id: string
          shipping_unit: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          content: number
          id: string
          label: string
          product_id: string
          project_id: string
          shipping_unit: string
          unit: string
        }
        Update: {
          archived?: boolean
          content?: number
          id?: string
          label?: string
          product_id?: string
          project_id?: string
          shipping_unit?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_packs_project_id_id_fkey"
            columns: ["project_id", "id"]
            isOneToOne: true
            referencedRelation: "gastro_beverage_operations"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_beverage_packs_project_id_product_id_fkey"
            columns: ["project_id", "product_id"]
            isOneToOne: false
            referencedRelation: "gastro_beverage_products"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_beverage_products: {
        Row: {
          archived: boolean
          category: string
          id: string
          name: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          category: string
          id: string
          name: string
          project_id: string
        }
        Update: {
          archived?: boolean
          category?: string
          id?: string
          name?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_beverage_products_project_id_id_fkey"
            columns: ["project_id", "id"]
            isOneToOne: true
            referencedRelation: "gastro_beverage_operations"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_catalog_history: {
        Row: {
          actor_id: string
          at: string
          id: string
          kind: string
          lot_id: string | null
          payload: NonNullable<Json>
          project_id: string
          request_id: string
          result: NonNullable<Json>
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string
          at?: string
          id?: string
          kind: string
          lot_id?: string | null
          payload: NonNullable<Json>
          project_id: string
          request_id: string
          result: NonNullable<Json>
          supplier_id?: string | null
        }
        Update: {
          actor_id?: string
          at?: string
          id?: string
          kind?: string
          lot_id?: string | null
          payload?: NonNullable<Json>
          project_id?: string
          request_id?: string
          result?: NonNullable<Json>
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastro_catalog_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_catalog_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_catalog_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_catalog_history_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "gastro_catalog_history_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_fin_energy: {
        Row: {
          amperes: number | null
          calculated_cents: number | null
          charged_cents: number | null
          connection: string | null
          ends_on: string
          event_id: string
          final_kwh: number | null
          final_reader: string | null
          initial_kwh: number | null
          initial_reader: string | null
          kwh: number | null
          meter: string | null
          mode: string
          project_id: string
          rate: number | null
          starts_on: string
          verification: string
        }
        ComputedFields: never
        Insert: {
          amperes?: number | null
          calculated_cents?: number | null
          charged_cents?: number | null
          connection?: string | null
          ends_on: string
          event_id: string
          final_kwh?: number | null
          final_reader?: string | null
          initial_kwh?: number | null
          initial_reader?: string | null
          kwh?: number | null
          meter?: string | null
          mode: string
          project_id: string
          rate?: number | null
          starts_on: string
          verification: string
        }
        Update: {
          amperes?: number | null
          calculated_cents?: number | null
          charged_cents?: number | null
          connection?: string | null
          ends_on?: string
          event_id?: string
          final_kwh?: number | null
          final_reader?: string | null
          initial_kwh?: number | null
          initial_reader?: string | null
          kwh?: number | null
          meter?: string | null
          mode?: string
          project_id?: string
          rate?: number | null
          starts_on?: string
          verification?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_energy_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_energy_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_fin_events: {
        Row: {
          actor_id: string
          actor_name: string
          commission_id: string | null
          consumption_day: string | null
          day: string
          id: string
          kind: string
          lot_id: string | null
          note: string | null
          operator_id: string | null
          operator_name: string | null
          person_id: string | null
          point_name: string | null
          project_id: string
          recorded_at: string
          request_hash: string
          request_id: string
          responsible: string | null
          revision: number
          shift: string | null
          source_id: string | null
          structure_name: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_name: string
          commission_id?: string | null
          consumption_day?: string | null
          day: string
          id?: string
          kind: string
          lot_id?: string | null
          note?: string | null
          operator_id?: string | null
          operator_name?: string | null
          person_id?: string | null
          point_name?: string | null
          project_id: string
          recorded_at?: string
          request_hash: string
          request_id: string
          responsible?: string | null
          revision?: never
          shift?: string | null
          source_id?: string | null
          structure_name?: string | null
        }
        Update: {
          actor_id?: string
          actor_name?: string
          commission_id?: string | null
          consumption_day?: string | null
          day?: string
          id?: string
          kind?: string
          lot_id?: string | null
          note?: string | null
          operator_id?: string | null
          operator_name?: string | null
          person_id?: string | null
          point_name?: string | null
          project_id?: string
          recorded_at?: string
          request_hash?: string
          request_id?: string
          responsible?: string | null
          revision?: never
          shift?: string | null
          source_id?: string | null
          structure_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_events_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "commission_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_source_id_fkey"
            columns: ["project_id", "source_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_source_id_fkey"
            columns: ["project_id", "source_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_fin_items: {
        Row: {
          category: string
          event_id: string
          fair_cents: number | null
          issue_id: string | null
          nominal: NonNullable<Json>
          participant_cents: number | null
          project_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          category: string
          event_id: string
          fair_cents?: number | null
          issue_id?: string | null
          nominal?: NonNullable<Json>
          participant_cents?: number | null
          project_id: string
          quantity: number
        }
        Update: {
          category?: string
          event_id?: string
          fair_cents?: number | null
          issue_id?: string | null
          nominal?: NonNullable<Json>
          participant_cents?: number | null
          project_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_items_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_items_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_items_project_id_issue_id_fkey"
            columns: ["project_id", "issue_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_items_project_id_issue_id_fkey"
            columns: ["project_id", "issue_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_fin_meter_exchanges: {
        Row: {
          event_id: string
          exchanged_by: string
          exchanged_on: string
          incoming_final: number
          incoming_initial: number
          incoming_meter: string
          outgoing_final: number
          outgoing_initial: number
          outgoing_meter: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          exchanged_by: string
          exchanged_on: string
          incoming_final: number
          incoming_initial: number
          incoming_meter: string
          outgoing_final: number
          outgoing_initial: number
          outgoing_meter: string
          project_id: string
        }
        Update: {
          event_id?: string
          exchanged_by?: string
          exchanged_on?: string
          incoming_final?: number
          incoming_initial?: number
          incoming_meter?: string
          outgoing_final?: number
          outgoing_initial?: number
          outgoing_meter?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_meter_exchanges_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_meter_exchanges_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_fin_statements: {
        Row: {
          day: string
          event_id: string
          lot_id: string
          operator_id: string
          paid_on: string | null
          project_id: string
          reference: string | null
          state: string
          statement: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          day: string
          event_id: string
          lot_id: string
          operator_id: string
          paid_on?: string | null
          project_id: string
          reference?: string | null
          state: string
          statement: NonNullable<Json>
          version: number
        }
        Update: {
          day?: string
          event_id?: string
          lot_id?: string
          operator_id?: string
          paid_on?: string | null
          project_id?: string
          reference?: string | null
          state?: string
          statement?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_statements_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_statements_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_fin_tariffs: {
        Row: {
          category: string
          event_id: string
          fair_rate: number
          participant_rate: number
          project_id: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          category: string
          event_id: string
          fair_rate: number
          participant_rate?: number
          project_id: string
          valid_from: string
        }
        Update: {
          category?: string
          event_id?: string
          fair_rate?: number
          participant_rate?: number
          project_id?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_fin_tariffs_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_tariffs_project_id_event_id_fkey"
            columns: ["project_id", "event_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      gastro_map_revisions: {
        Row: {
          project_id: string
          revised_at: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          project_id: string
          revised_at?: string
          revision?: number
        }
        Update: {
          project_id?: string
          revised_at?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastro_map_revisions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
        ]
      }
      gastro_operator_links: {
        Row: {
          created_at: string
          created_by: string
          ended_by: string | null
          ends_on: string | null
          id: string
          lot_id: string
          project_id: string
          starts_on: string
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          ended_by?: string | null
          ends_on?: string | null
          id?: string
          lot_id: string
          project_id: string
          starts_on: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          ended_by?: string | null
          ends_on?: string | null
          id?: string
          lot_id?: string
          project_id?: string
          starts_on?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastro_operator_links_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_operator_links_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_operator_links_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_operator_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "gastro_operator_links_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_projects: {
        Row: {
          edition: number
          ends_on: string | null
          org_id: string
          project_id: string
          starts_on: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          edition: number
          ends_on?: string | null
          org_id: string
          project_id: string
          starts_on?: string | null
          version?: number
        }
        Update: {
          edition?: number
          ends_on?: string | null
          org_id?: string
          project_id?: string
          starts_on?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastro_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_suppliers: {
        Row: {
          address: string | null
          archived_at: string | null
          created_at: string
          created_by: string
          email: string | null
          legal_name: string | null
          phone: string | null
          project_id: string
          responsible: string | null
          supplier_id: string
          supply_type: string | null
          trade_name: string | null
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived_at?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          legal_name?: string | null
          phone?: string | null
          project_id: string
          responsible?: string | null
          supplier_id: string
          supply_type?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          legal_name?: string | null
          phone?: string | null
          project_id?: string
          responsible?: string | null
          supplier_id?: string
          supply_type?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastro_suppliers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "gastro_suppliers_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_municipalities: {
        Row: {
          ibge_code: string
          ibge_source_version: string
          name: string
          seat_lat: number
          seat_lng: number
          uf: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ibge_code: string
          ibge_source_version?: string
          name: string
          seat_lat: number
          seat_lng: number
          uf: string
          updated_at?: string
        }
        Update: {
          ibge_code?: string
          ibge_source_version?: string
          name?: string
          seat_lat?: number
          seat_lng?: number
          uf?: string
          updated_at?: string
        }
        Relationships: []
      }
      geo_rfb_ibge_municipality_map: {
        Row: {
          ibge_code: string
          rfb_code: string
          rfb_name: string
          uf: string
          validated_at: string
          validated_source: string
        }
        ComputedFields: never
        Insert: {
          ibge_code: string
          rfb_code: string
          rfb_name: string
          uf: string
          validated_at?: string
          validated_source?: string
        }
        Update: {
          ibge_code?: string
          rfb_code?: string
          rfb_name?: string
          uf?: string
          validated_at?: string
          validated_source?: string
        }
        Relationships: [
          {
            foreignKeyName: "geo_rfb_ibge_municipality_map_ibge_code_fkey"
            columns: ["ibge_code"]
            isOneToOne: false
            referencedRelation: "geo_municipalities"
            referencedColumns: ["ibge_code"]
          },
        ]
      }
      google_calendar_connections: {
        Row: {
          access_token_ciphertext: string | null
          access_token_iv: string | null
          access_token_tag: string | null
          active_oauth_attempt_id: string | null
          backfill_done: number
          backfill_total: number
          connected_at: string | null
          connection_generation: string | null
          connection_key: string | null
          created_at: string
          error_code: string | null
          google_email: string | null
          google_subject: string | null
          last_error: string | null
          last_sync_at: string | null
          oauth_provider: string
          org_id: string
          refresh_token_ciphertext: string | null
          refresh_token_iv: string | null
          refresh_token_tag: string | null
          scopes_granted: string[]
          secondary_calendar_id: string | null
          status: string
          sync_agenda: boolean
          sync_scope: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext?: string | null
          access_token_iv?: string | null
          access_token_tag?: string | null
          active_oauth_attempt_id?: string | null
          backfill_done?: number
          backfill_total?: number
          connected_at?: string | null
          connection_generation?: string | null
          connection_key?: string | null
          created_at?: string
          error_code?: string | null
          google_email?: string | null
          google_subject?: string | null
          last_error?: string | null
          last_sync_at?: string | null
          oauth_provider?: string
          org_id: string
          refresh_token_ciphertext?: string | null
          refresh_token_iv?: string | null
          refresh_token_tag?: string | null
          scopes_granted?: string[]
          secondary_calendar_id?: string | null
          status?: string
          sync_agenda?: boolean
          sync_scope?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          access_token_ciphertext?: string | null
          access_token_iv?: string | null
          access_token_tag?: string | null
          active_oauth_attempt_id?: string | null
          backfill_done?: number
          backfill_total?: number
          connected_at?: string | null
          connection_generation?: string | null
          connection_key?: string | null
          created_at?: string
          error_code?: string | null
          google_email?: string | null
          google_subject?: string | null
          last_error?: string | null
          last_sync_at?: string | null
          oauth_provider?: string
          org_id?: string
          refresh_token_ciphertext?: string | null
          refresh_token_iv?: string | null
          refresh_token_tag?: string | null
          scopes_granted?: string[]
          secondary_calendar_id?: string | null
          status?: string
          sync_agenda?: boolean
          sync_scope?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_connections_active_oauth_attempt_id_fkey"
            columns: ["active_oauth_attempt_id"]
            isOneToOne: false
            referencedRelation: "google_calendar_oauth_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_calendar_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_event_map: {
        Row: {
          content_hash: string | null
          created_at: string
          deleted_at: string | null
          event_id: string | null
          google_calendar_id: string | null
          google_event_id: string | null
          id: string
          last_synced_at: string | null
          subevent_id: string | null
          updated_at: string
          user_id: string
          venue_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          last_synced_at?: string | null
          subevent_id?: string | null
          updated_at?: string
          user_id: string
          venue_event_id?: string | null
        }
        Update: {
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          last_synced_at?: string | null
          subevent_id?: string | null
          updated_at?: string
          user_id?: string
          venue_event_id?: string | null
        }
        Relationships: []
      }
      google_calendar_oauth_attempts: {
        Row: {
          callback_observation: Json | null
          callback_path: string
          consumed_at: string | null
          created_at: string
          error_code: string | null
          exchange_code_hash: string | null
          expires_at: string
          id: string
          next_path: string
          oauth_session_id_hash: string | null
          org_id: string
          prior_connection_status: string | null
          prior_error_code: string | null
          provider_state_hash: string | null
          return_origin: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          callback_observation?: Json | null
          callback_path: string
          consumed_at?: string | null
          created_at?: string
          error_code?: string | null
          exchange_code_hash?: string | null
          expires_at: string
          id?: string
          next_path: string
          oauth_session_id_hash?: string | null
          org_id: string
          prior_connection_status?: string | null
          prior_error_code?: string | null
          provider_state_hash?: string | null
          return_origin: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          callback_observation?: Json | null
          callback_path?: string
          consumed_at?: string | null
          created_at?: string
          error_code?: string | null
          exchange_code_hash?: string | null
          expires_at?: string
          id?: string
          next_path?: string
          oauth_session_id_hash?: string | null
          org_id?: string
          prior_connection_status?: string | null
          prior_error_code?: string | null
          provider_state_hash?: string | null
          return_origin?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_oauth_attempts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_sync_preferences: {
        Row: {
          created_at: string
          id: string
          org_id: string
          sync_agenda: boolean
          sync_scope: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          sync_agenda?: boolean
          sync_scope?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          sync_agenda?: boolean
          sync_scope?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_sync_preferences_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      google_sync_outbox: {
        Row: {
          attempts: number
          connection_generation: string | null
          created_at: string
          dedupe_key: string
          event_id: string | null
          id: string
          is_initial_backfill: boolean
          last_error: string | null
          next_attempt_at: string
          operation: string
          org_id: string
          payload_hash: string | null
          status: string
          subevent_id: string | null
          updated_at: string
          user_id: string
          venue_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          connection_generation?: string | null
          created_at?: string
          dedupe_key: string
          event_id?: string | null
          id?: string
          is_initial_backfill?: boolean
          last_error?: string | null
          next_attempt_at?: string
          operation: string
          org_id: string
          payload_hash?: string | null
          status?: string
          subevent_id?: string | null
          updated_at?: string
          user_id: string
          venue_event_id?: string | null
        }
        Update: {
          attempts?: number
          connection_generation?: string | null
          created_at?: string
          dedupe_key?: string
          event_id?: string | null
          id?: string
          is_initial_backfill?: boolean
          last_error?: string | null
          next_attempt_at?: string
          operation?: string
          org_id?: string
          payload_hash?: string | null
          status?: string
          subevent_id?: string | null
          updated_at?: string
          user_id?: string
          venue_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_sync_outbox_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          checkin_em: string | null
          checkout_em: string | null
          created_at: string
          cycle_year: number
          email: string | null
          hotel_nome: string | null
          id: string
          nome: string
          observacoes: string | null
          org_id: string
          prioridade: Database["public"]["Enums"]["priority_level"] | null
          telefone: string | null
          tipo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkin_em?: string | null
          checkout_em?: string | null
          created_at?: string
          cycle_year?: number
          email?: string | null
          hotel_nome?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          org_id: string
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          telefone?: string | null
          tipo?: string | null
          updated_at?: string
        }
        Update: {
          checkin_em?: string | null
          checkout_em?: string | null
          created_at?: string
          cycle_year?: number
          email?: string | null
          hotel_nome?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          org_id?: string
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          telefone?: string | null
          tipo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_worker_tokens: {
        Row: {
          created_at: string
          name: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          token: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          name?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      kb_answer_events: {
        Row: {
          created_at: string
          entry_id: string | null
          id: string
          kb: string | null
          kb_version: string | null
          org_id: string
          outcome: string
          request_id: string
          score: number | null
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id?: string | null
          id?: string
          kb?: string | null
          kb_version?: string | null
          org_id: string
          outcome: string
          request_id: string
          score?: number | null
          status?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string | null
          id?: string
          kb?: string | null
          kb_version?: string | null
          org_id?: string
          outcome?: string
          request_id?: string
          score?: number | null
          status?: string | null
          user_id?: string
        }
        Relationships: []
      }
      kb_entries: {
        Row: {
          answer: string
          area: string
          area_name: string
          as_of: string | null
          canonical_question: string
          citation_template: string | null
          context: NonNullable<Json>
          created_at: string
          dynamic_instructions: string | null
          edition_number: number | null
          edition_year: number | null
          editorial_metadata: NonNullable<Json>
          fenasoja_links: NonNullable<Json>
          fts: unknown
          gaps: NonNullable<Json>
          id: string
          kb: string
          kb_version: string
          kind: string
          managed_by: string
          priority: number
          provenance: NonNullable<Json>
          public_notes: NonNullable<Json>
          query_policy: NonNullable<Json>
          related_ids: NonNullable<Json>
          relevance: string | null
          sources: NonNullable<Json>
          status: string
          subcategory: string | null
          tags: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          area: string
          area_name: string
          as_of?: string | null
          canonical_question: string
          citation_template?: string | null
          context: NonNullable<Json>
          created_at?: string
          dynamic_instructions?: string | null
          edition_number?: number | null
          edition_year?: number | null
          editorial_metadata?: NonNullable<Json>
          fenasoja_links?: NonNullable<Json>
          fts?: never
          gaps?: NonNullable<Json>
          id: string
          kb: string
          kb_version: string
          kind: string
          managed_by?: string
          priority: number
          provenance?: NonNullable<Json>
          public_notes?: NonNullable<Json>
          query_policy?: NonNullable<Json>
          related_ids?: NonNullable<Json>
          relevance?: string | null
          sources?: NonNullable<Json>
          status: string
          subcategory?: string | null
          tags?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          answer?: string
          area?: string
          area_name?: string
          as_of?: string | null
          canonical_question?: string
          citation_template?: string | null
          context?: NonNullable<Json>
          created_at?: string
          dynamic_instructions?: string | null
          edition_number?: number | null
          edition_year?: number | null
          editorial_metadata?: NonNullable<Json>
          fenasoja_links?: NonNullable<Json>
          fts?: never
          gaps?: NonNullable<Json>
          id?: string
          kb?: string
          kb_version?: string
          kind?: string
          managed_by?: string
          priority?: number
          provenance?: NonNullable<Json>
          public_notes?: NonNullable<Json>
          query_policy?: NonNullable<Json>
          related_ids?: NonNullable<Json>
          relevance?: string | null
          sources?: NonNullable<Json>
          status?: string
          subcategory?: string | null
          tags?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      kb_questions: {
        Row: {
          entry_id: string
          id: string
          is_canonical: boolean
          kb: string
          kb_version: string
          question: string
          question_norm: string | null
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          id: string
          is_canonical: boolean
          kb: string
          kb_version: string
          question: string
          question_norm?: never
        }
        Update: {
          entry_id?: string
          id?: string
          is_canonical?: boolean
          kb?: string
          kb_version?: string
          question?: string
          question_norm?: never
        }
        Relationships: [
          {
            foreignKeyName: "kb_questions_entry_id_kb_fkey"
            columns: ["entry_id", "kb"]
            isOneToOne: false
            referencedRelation: "kb_entries"
            referencedColumns: ["id", "kb"]
          },
        ]
      }
      lot_contract_lots: {
        Row: {
          contract_id: string
          created_at: string
          created_by: string | null
          lot_id: string
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          created_by?: string | null
          lot_id: string
          removed_at?: string | null
        }
        Update: {
          contract_id?: string
          created_at?: string
          created_by?: string | null
          lot_id?: string
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_contract_lots_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "lot_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_contract_versions: {
        Row: {
          cession_signed_at: string | null
          cession_signed_by: string | null
          contract_id: string
          covered_lot_ids: string[] | null
          file_size: number
          id: string
          mime_type: string
          original_name: string
          storage_path: string
          superseded_at: string | null
          uploaded_at: string
          uploaded_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          cession_signed_at?: string | null
          cession_signed_by?: string | null
          contract_id: string
          covered_lot_ids?: string[] | null
          file_size: number
          id?: string
          mime_type: string
          original_name: string
          storage_path: string
          superseded_at?: string | null
          uploaded_at?: string
          uploaded_by: string
          version: number
        }
        Update: {
          cession_signed_at?: string | null
          cession_signed_by?: string | null
          contract_id?: string
          covered_lot_ids?: string[] | null
          file_size?: number
          id?: string
          mime_type?: string
          original_name?: string
          storage_path?: string
          superseded_at?: string | null
          uploaded_at?: string
          uploaded_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "lot_contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "lot_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_contracts: {
        Row: {
          active_version: number
          cession_id: string | null
          contract_number: string | null
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          lot_id: string | null
          order_id: string | null
          sale_id: string | null
          scope: string
          updated_at: string
          contract_sale_at_upload: string | null
        }
        ComputedFields: "contract_sale_at_upload"
        Insert: {
          active_version?: number
          cession_id?: string | null
          contract_number?: string | null
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          lot_id?: string | null
          order_id?: string | null
          sale_id?: string | null
          scope?: string
          updated_at?: string
        }
        Update: {
          active_version?: number
          cession_id?: string | null
          contract_number?: string | null
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          lot_id?: string | null
          order_id?: string | null
          sale_id?: string | null
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_contracts_cession_id_fkey"
            columns: ["cession_id"]
            isOneToOne: false
            referencedRelation: "commercial_space_cessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_contracts_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_contracts_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_contracts_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_contracts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_contracts_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "lot_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_negotiations: {
        Row: {
          company_name: string
          contact_name: string | null
          created_at: string
          document_number: string | null
          id: string
          lot_id: string
          notes: string | null
          proposed_value: number | null
          responsible_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          contact_name?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          lot_id: string
          notes?: string | null
          proposed_value?: number | null
          responsible_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          company_name?: string
          contact_name?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          lot_id?: string
          notes?: string | null
          proposed_value?: number | null
          responsible_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_negotiations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_negotiations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_negotiations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      lot_prices: {
        Row: {
          area_used_sqm: number | null
          asking_price: number | null
          base_price: number | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          lot_id: string
          minimum_price: number | null
          notes: string | null
          price_per_sqm: number | null
          pricing_mode: string
          rule_id: string | null
          source: string
          stage: string | null
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          area_used_sqm?: number | null
          asking_price?: number | null
          base_price?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          lot_id: string
          minimum_price?: number | null
          notes?: string | null
          price_per_sqm?: number | null
          pricing_mode: string
          rule_id?: string | null
          source?: string
          stage?: string | null
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          area_used_sqm?: number | null
          asking_price?: number | null
          base_price?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          lot_id?: string
          minimum_price?: number | null
          notes?: string | null
          price_per_sqm?: number | null
          pricing_mode?: string
          rule_id?: string | null
          source?: string
          stage?: string | null
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_prices_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["renovacao_rule_id"]
          },
          {
            foreignKeyName: "lot_prices_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["segunda_rule_id"]
          },
          {
            foreignKeyName: "lot_prices_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commercial_price_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_reservations: {
        Row: {
          cancelled_at: string | null
          company_name: string
          contact_name: string
          created_at: string
          document_number: string | null
          email: string | null
          expires_at: string
          id: string
          lot_id: string
          notes: string | null
          phone: string | null
          reserved_at: string
          responsible_name: string | null
          responsible_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          company_name: string
          contact_name: string
          created_at?: string
          document_number?: string | null
          email?: string | null
          expires_at: string
          id?: string
          lot_id: string
          notes?: string | null
          phone?: string | null
          reserved_at?: string
          responsible_name?: string | null
          responsible_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          company_name?: string
          contact_name?: string
          created_at?: string
          document_number?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          lot_id?: string
          notes?: string | null
          phone?: string | null
          reserved_at?: string
          responsible_name?: string | null
          responsible_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_reservations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_reservations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_reservations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      lot_sale_installments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          installment_number: number
          notes: string | null
          order_id: string
          paid_at: string | null
          payment_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          installment_number: number
          notes?: string | null
          order_id: string
          paid_at?: string | null
          payment_status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          installment_number?: number
          notes?: string | null
          order_id?: string
          paid_at?: string | null
          payment_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_sale_installments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_sale_order_items: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          commercial_unit: string
          contract_state: string
          created_at: string
          display_name_snapshot: string | null
          id: string
          item_total: number
          lot_id: string
          official_area_snapshot: number | null
          order_id: string
          original_status: string
          price_per_sqm_snapshot: number | null
          pricing_rule_id: string | null
          pricing_rule_label: string | null
          pricing_stage: string
          public_identifier: string
          sale_id: string | null
          signed_at: string | null
          signed_by: string | null
          structure_id_snapshot: string | null
          structure_identifier_snapshot: string | null
          structure_name_snapshot: string | null
          unit_quantity_snapshot: number | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          commercial_unit?: string
          contract_state?: string
          created_at?: string
          display_name_snapshot?: string | null
          id?: string
          item_total: number
          lot_id: string
          official_area_snapshot?: number | null
          order_id: string
          original_status: string
          price_per_sqm_snapshot?: number | null
          pricing_rule_id?: string | null
          pricing_rule_label?: string | null
          pricing_stage: string
          public_identifier: string
          sale_id?: string | null
          signed_at?: string | null
          signed_by?: string | null
          structure_id_snapshot?: string | null
          structure_identifier_snapshot?: string | null
          structure_name_snapshot?: string | null
          unit_quantity_snapshot?: number | null
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          commercial_unit?: string
          contract_state?: string
          created_at?: string
          display_name_snapshot?: string | null
          id?: string
          item_total?: number
          lot_id?: string
          official_area_snapshot?: number | null
          order_id?: string
          original_status?: string
          price_per_sqm_snapshot?: number | null
          pricing_rule_id?: string | null
          pricing_rule_label?: string | null
          pricing_stage?: string
          public_identifier?: string
          sale_id?: string | null
          signed_at?: string | null
          signed_by?: string | null
          structure_id_snapshot?: string | null
          structure_identifier_snapshot?: string | null
          structure_name_snapshot?: string | null
          unit_quantity_snapshot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_sale_order_items_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_sale_order_items_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_sale_order_items_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_sale_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_sale_order_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "lot_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_sale_order_revisions: {
        Row: {
          actor_user_id: string | null
          added_lot_ids: string[]
          after_state: NonNullable<Json>
          before_state: NonNullable<Json>
          created_at: string
          id: string
          order_id: string
          reason: string
          removed_lot_ids: string[]
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          added_lot_ids?: string[]
          after_state: NonNullable<Json>
          before_state: NonNullable<Json>
          created_at?: string
          id?: string
          order_id: string
          reason: string
          removed_lot_ids?: string[]
        }
        Update: {
          actor_user_id?: string | null
          added_lot_ids?: string[]
          after_state?: NonNullable<Json>
          before_state?: NonNullable<Json>
          created_at?: string
          id?: string
          order_id?: string
          reason?: string
          removed_lot_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "lot_sale_order_revisions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lot_sale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_sale_orders: {
        Row: {
          buyer_name: string
          buyer_trade_name: string | null
          created_at: string
          document_number: string | null
          email: string | null
          exhibitor_id: string | null
          fee_admin: number
          fee_cleaning_license: number
          fee_ppci: number
          fees_total: number
          first_due_date: string | null
          id: string
          idempotency_key: string
          installment_count: number
          logo_path: string | null
          negotiated_total: number
          notes: string | null
          official_area_total: number
          payment_method: string
          payment_type: string
          phone: string | null
          pix_discount_amount: number
          pix_discount_rate: number
          project_id: string
          reverted_at: string | null
          reverted_by: string | null
          salesperson_user_id: string
          spaces_subtotal: number | null
          stage: string
          status: string
          submission_digest: string | null
          submitted_lot_ids: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_name: string
          buyer_trade_name?: string | null
          created_at?: string
          document_number?: string | null
          email?: string | null
          exhibitor_id?: string | null
          fee_admin?: number
          fee_cleaning_license?: number
          fee_ppci?: number
          fees_total?: number
          first_due_date?: string | null
          id?: string
          idempotency_key: string
          installment_count?: number
          logo_path?: string | null
          negotiated_total?: number
          notes?: string | null
          official_area_total?: number
          payment_method: string
          payment_type: string
          phone?: string | null
          pix_discount_amount?: number
          pix_discount_rate?: number
          project_id: string
          reverted_at?: string | null
          reverted_by?: string | null
          salesperson_user_id: string
          spaces_subtotal?: number | null
          stage: string
          status?: string
          submission_digest?: string | null
          submitted_lot_ids?: string[] | null
          updated_at?: string
        }
        Update: {
          buyer_name?: string
          buyer_trade_name?: string | null
          created_at?: string
          document_number?: string | null
          email?: string | null
          exhibitor_id?: string | null
          fee_admin?: number
          fee_cleaning_license?: number
          fee_ppci?: number
          fees_total?: number
          first_due_date?: string | null
          id?: string
          idempotency_key?: string
          installment_count?: number
          logo_path?: string | null
          negotiated_total?: number
          notes?: string | null
          official_area_total?: number
          payment_method?: string
          payment_type?: string
          phone?: string | null
          pix_discount_amount?: number
          pix_discount_rate?: number
          project_id?: string
          reverted_at?: string | null
          reverted_by?: string | null
          salesperson_user_id?: string
          spaces_subtotal?: number | null
          stage?: string
          status?: string
          submission_digest?: string | null
          submitted_lot_ids?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_sale_orders_exhibitor_id_fkey"
            columns: ["exhibitor_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_sale_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_sales: {
        Row: {
          buyer_name: string
          buyer_trade_name: string | null
          contract_number: string | null
          created_at: string
          document_number: string | null
          id: string
          internal_notes: string | null
          lot_id: string
          negotiated_value: number
          payment_status: string
          pix_net_amount: number | null
          pix_net_fee: number | null
          reverted_at: string | null
          reverted_by: string | null
          sale_date: string
          salesperson_name: string
          salesperson_user_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          buyer_name: string
          buyer_trade_name?: string | null
          contract_number?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          internal_notes?: string | null
          lot_id: string
          negotiated_value: number
          payment_status?: string
          pix_net_amount?: number | null
          pix_net_fee?: number | null
          reverted_at?: string | null
          reverted_by?: string | null
          sale_date: string
          salesperson_name: string
          salesperson_user_id: string
          status?: string
        }
        Update: {
          buyer_name?: string
          buyer_trade_name?: string | null
          contract_number?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          internal_notes?: string | null
          lot_id?: string
          negotiated_value?: number
          payment_status?: string
          pix_net_amount?: number | null
          pix_net_fee?: number | null
          reverted_at?: string | null
          reverted_by?: string | null
          sale_date?: string
          salesperson_name?: string
          salesperson_user_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_sales_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_sales_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_sales_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      lot_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          lot_id: string
          migration_version: string | null
          new_status: string
          previous_status: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          lot_id: string
          migration_version?: string | null
          new_status: string
          previous_status?: string | null
          reason?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          lot_id?: string
          migration_version?: string | null
          new_status?: string
          previous_status?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_status_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_status_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_status_history_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      map_activity_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after_state: Json | null
          before_state: Json | null
          created_at: string
          entity_id: string | null
          id: string
          lot_id: string | null
          org_id: string
          project_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity_id?: string | null
          id?: string
          lot_id?: string | null
          org_id: string
          project_id: string
          reason?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity_id?: string | null
          id?: string
          lot_id?: string | null
          org_id?: string
          project_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "map_activity_logs_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_activity_logs_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "map_activity_logs_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_activity_logs_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "map_activity_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_activity_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      map_calibrations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          image_offset_x: number
          image_offset_y: number
          image_rotation_degrees: number
          image_scale_x: number
          image_scale_y: number
          invalidated_reason: string | null
          is_locked: boolean
          known_distance_meters: number | null
          map_units_per_meter: number | null
          opacity: number
          point_a: Json | null
          point_b: Json | null
          project_id: string
          reference_image_path: string | null
          status: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_offset_x?: number
          image_offset_y?: number
          image_rotation_degrees?: number
          image_scale_x?: number
          image_scale_y?: number
          invalidated_reason?: string | null
          is_locked?: boolean
          known_distance_meters?: number | null
          map_units_per_meter?: number | null
          opacity?: number
          point_a?: Json | null
          point_b?: Json | null
          project_id: string
          reference_image_path?: string | null
          status?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_offset_x?: number
          image_offset_y?: number
          image_rotation_degrees?: number
          image_scale_x?: number
          image_scale_y?: number
          invalidated_reason?: string | null
          is_locked?: boolean
          known_distance_meters?: number | null
          map_units_per_meter?: number | null
          opacity?: number
          point_a?: Json | null
          point_b?: Json | null
          project_id?: string
          reference_image_path?: string | null
          status?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_calibrations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      map_entities: {
        Row: {
          classification: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_archived: boolean
          is_sellable: boolean
          layer_id: string
          metadata: NonNullable<Json>
          name: string
          parent_entity_id: string | null
          project_id: string
          public_identifier: string
          segment_id: string | null
          updated_at: string
          updated_by: string | null
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          classification: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_sellable?: boolean
          layer_id: string
          metadata?: NonNullable<Json>
          name: string
          parent_entity_id?: string | null
          project_id: string
          public_identifier: string
          segment_id?: string | null
          updated_at?: string
          updated_by?: string | null
          verification_status?: string
        }
        Update: {
          classification?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_sellable?: boolean
          layer_id?: string
          metadata?: NonNullable<Json>
          name?: string
          parent_entity_id?: string | null
          project_id?: string
          public_identifier?: string
          segment_id?: string | null
          updated_at?: string
          updated_by?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_entities_layer_id_fkey"
            columns: ["layer_id"]
            isOneToOne: false
            referencedRelation: "map_layers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_entities_layer_project_fk"
            columns: ["layer_id", "project_id"]
            isOneToOne: false
            referencedRelation: "map_layers"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "map_entities_parent_entity_id_fkey"
            columns: ["parent_entity_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_entities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_entities_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "map_segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_entities_segment_project_fk"
            columns: ["segment_id", "project_id"]
            isOneToOne: false
            referencedRelation: "map_segments"
            referencedColumns: ["id", "project_id"]
          },
        ]
      }
      map_entity_geometries: {
        Row: {
          calibration_version: number | null
          change_reason: string
          created_at: string
          created_by: string | null
          elevation: number
          entity_id: string
          extrusion_height: number
          geometry: NonNullable<Json>
          id: string
          is_current: boolean
          native_geometry: unknown
          project_id: string
          rotation: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          calibration_version?: number | null
          change_reason: string
          created_at?: string
          created_by?: string | null
          elevation?: number
          entity_id: string
          extrusion_height?: number
          geometry: NonNullable<Json>
          id?: string
          is_current?: boolean
          native_geometry?: never
          project_id: string
          rotation?: number
          updated_at?: string
          version?: number
        }
        Update: {
          calibration_version?: number | null
          change_reason?: string
          created_at?: string
          created_by?: string | null
          elevation?: number
          entity_id?: string
          extrusion_height?: number
          geometry?: NonNullable<Json>
          id?: string
          is_current?: boolean
          native_geometry?: never
          project_id?: string
          rotation?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_entity_geometries_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_entity_geometries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_geometries_entity_project_fk"
            columns: ["entity_id", "project_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id", "project_id"]
          },
        ]
      }
      map_geometry_versions: {
        Row: {
          calibration_version: number | null
          change_reason: string
          created_at: string
          created_by: string | null
          elevation: number
          entity_id: string
          extrusion_height: number
          geometry: NonNullable<Json>
          geometry_id: string
          id: string
          project_id: string
          rotation: number
          superseded_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          calibration_version?: number | null
          change_reason: string
          created_at: string
          created_by?: string | null
          elevation: number
          entity_id: string
          extrusion_height: number
          geometry: NonNullable<Json>
          geometry_id: string
          id?: string
          project_id: string
          rotation: number
          superseded_at?: string
          version: number
        }
        Update: {
          calibration_version?: number | null
          change_reason?: string
          created_at?: string
          created_by?: string | null
          elevation?: number
          entity_id?: string
          extrusion_height?: number
          geometry?: NonNullable<Json>
          geometry_id?: string
          id?: string
          project_id?: string
          rotation?: number
          superseded_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_geometry_versions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_geometry_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      map_layers: {
        Row: {
          color: string
          created_at: string
          description: string | null
          id: string
          is_locked: boolean
          is_visible: boolean
          layer_key: string
          name: string
          opacity: number
          project_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          id?: string
          is_locked?: boolean
          is_visible?: boolean
          layer_key: string
          name: string
          opacity?: number
          project_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          id?: string
          is_locked?: boolean
          is_visible?: boolean
          layer_key?: string
          name?: string
          opacity?: number
          project_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_layers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      map_lot_lineage: {
        Row: {
          created_at: string
          created_by: string
          id: string
          relationship: string
          source_lot_id: string
          target_lot_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          relationship: string
          source_lot_id: string
          target_lot_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          relationship?: string
          source_lot_id?: string
          target_lot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_lot_lineage_source_lot_id_fkey"
            columns: ["source_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "map_lot_lineage_source_lot_id_fkey"
            columns: ["source_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_lot_lineage_source_lot_id_fkey"
            columns: ["source_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "map_lot_lineage_target_lot_id_fkey"
            columns: ["target_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "map_lot_lineage_target_lot_id_fkey"
            columns: ["target_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_lot_lineage_target_lot_id_fkey"
            columns: ["target_lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      map_projects: {
        Row: {
          active_version: number
          coordinate_system: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_archived: boolean
          is_published: boolean
          name: string
          org_id: string
          reference_height: number
          reference_revision: string | null
          reference_width: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_version?: number
          coordinate_system?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_published?: boolean
          name: string
          org_id: string
          reference_height?: number
          reference_revision?: string | null
          reference_width?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_version?: number
          coordinate_system?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_published?: boolean
          name?: string
          org_id?: string
          reference_height?: number
          reference_revision?: string | null
          reference_width?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "map_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      map_reference_migration_snapshots: {
        Row: {
          applied_at: string | null
          apply_result: NonNullable<Json>
          area_code: string
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          payload_hash: string
          project_id: string
          rollback_reason: string | null
          rolled_back_at: string | null
          rolled_back_by: string | null
          snapshot: NonNullable<Json>
          source_revision: string
          status: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          apply_result?: NonNullable<Json>
          area_code: string
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          payload_hash: string
          project_id: string
          rollback_reason?: string | null
          rolled_back_at?: string | null
          rolled_back_by?: string | null
          snapshot: NonNullable<Json>
          source_revision: string
          status?: string
        }
        Update: {
          applied_at?: string | null
          apply_result?: NonNullable<Json>
          area_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          payload_hash?: string
          project_id?: string
          rollback_reason?: string | null
          rolled_back_at?: string | null
          rolled_back_by?: string | null
          snapshot?: NonNullable<Json>
          source_revision?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_reference_migration_snapshots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      map_rls_policy_snapshots: {
        Row: {
          created_at: string
          id: number
          migration_tag: string
          new_qual: string
          original_qual: string
          policy_name: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          migration_tag: string
          new_qual: string
          original_qual: string
          policy_name: string
          table_name: string
        }
        Update: {
          created_at?: string
          id?: number
          migration_tag?: string
          new_qual?: string
          original_qual?: string
          policy_name?: string
          table_name?: string
        }
        Relationships: []
      }
      map_segments: {
        Row: {
          boundary_data: NonNullable<Json>
          camera_config: NonNullable<Json>
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          name: string
          project_id: string
          required_capability: string
          slug: string
          source_reference: string
          updated_at: string
          visual_config: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          boundary_data?: NonNullable<Json>
          camera_config?: NonNullable<Json>
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          name: string
          project_id: string
          required_capability: string
          slug: string
          source_reference: string
          updated_at?: string
          visual_config?: NonNullable<Json>
        }
        Update: {
          boundary_data?: NonNullable<Json>
          camera_config?: NonNullable<Json>
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          name?: string
          project_id?: string
          required_capability?: string
          slug?: string
          source_reference?: string
          updated_at?: string
          visual_config?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "map_segments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mobility_authorizations: {
        Row: {
          access_status: string
          authorization_type: Database["public"]["Enums"]["mobility_authorization_type"]
          committee_id: string
          committee_name_snapshot: string
          created_at: string
          id: string
          internal_form_id: string | null
          internal_member_id: string | null
          member_identifier: string | null
          member_name: string
          member_role: string | null
          notes: string | null
          operational_responsible_email: string | null
          operational_responsible_name: string | null
          operational_responsible_phone: string | null
          org_id: string
          president_name_snapshot: string
          qr_access_free: boolean
          source_form_id: string | null
          source_link_id: string | null
          source_member_id: string | null
          source_origin: string
          submitted_at: string | null
          synced_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_status?: string
          authorization_type: Database["public"]["Enums"]["mobility_authorization_type"]
          committee_id: string
          committee_name_snapshot: string
          created_at?: string
          id?: string
          internal_form_id?: string | null
          internal_member_id?: string | null
          member_identifier?: string | null
          member_name: string
          member_role?: string | null
          notes?: string | null
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id: string
          president_name_snapshot: string
          qr_access_free?: boolean
          source_form_id?: string | null
          source_link_id?: string | null
          source_member_id?: string | null
          source_origin?: string
          submitted_at?: string | null
          synced_at?: string
          updated_at?: string
        }
        Update: {
          access_status?: string
          authorization_type?: Database["public"]["Enums"]["mobility_authorization_type"]
          committee_id?: string
          committee_name_snapshot?: string
          created_at?: string
          id?: string
          internal_form_id?: string | null
          internal_member_id?: string | null
          member_identifier?: string | null
          member_name?: string
          member_role?: string | null
          notes?: string | null
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id?: string
          president_name_snapshot?: string
          qr_access_free?: boolean
          source_form_id?: string | null
          source_link_id?: string | null
          source_member_id?: string | null
          source_origin?: string
          submitted_at?: string | null
          synced_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mobility_authorizations_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_internal_form_id_fkey"
            columns: ["internal_form_id"]
            isOneToOne: false
            referencedRelation: "committee_mobility_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_internal_member_id_fkey"
            columns: ["internal_member_id"]
            isOneToOne: false
            referencedRelation: "committee_mobility_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_source_form_id_fkey"
            columns: ["source_form_id"]
            isOneToOne: false
            referencedRelation: "public_mobility_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_source_link_id_fkey"
            columns: ["source_link_id"]
            isOneToOne: false
            referencedRelation: "public_form_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobility_authorizations_source_member_id_fkey"
            columns: ["source_member_id"]
            isOneToOne: false
            referencedRelation: "public_mobility_members"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_recipients: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          message_template: string
          nome: string
          notify_on_start: boolean
          org_id: string
          telefone: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          message_template: string
          nome: string
          notify_on_start?: boolean
          org_id: string
          telefone: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          message_template?: string
          nome?: string
          notify_on_start?: boolean
          org_id?: string
          telefone?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      notification_session_seen: {
        Row: {
          id: string
          session_id: string
          shown_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          session_id: string
          shown_at?: string
          user_id: string
        }
        Update: {
          id?: string
          session_id?: string
          shown_at?: string
          user_id?: string
        }
        Relationships: []
      }
      official_committees: {
        Row: {
          committee_name: string
          created_at: string
          id: string
          is_active: boolean
          org_id: string
          president_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          committee_name: string
          created_at?: string
          id?: string
          is_active?: boolean
          org_id: string
          president_name: string
          updated_at?: string
        }
        Update: {
          committee_name?: string
          created_at?: string
          id?: string
          is_active?: boolean
          org_id?: string
          president_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "official_committees_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          avatar_color: string | null
          cargo: string | null
          commission_id: string | null
          created_at: string
          data_nascimento: string | null
          id: string
          is_active: boolean
          is_core_team: boolean
          nome_exibicao: string | null
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: Database["public"]["Enums"]["member_status"]
          telefone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_color?: string | null
          cargo?: string | null
          commission_id?: string | null
          created_at?: string
          data_nascimento?: string | null
          id?: string
          is_active?: boolean
          is_core_team?: boolean
          nome_exibicao?: string | null
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_status"]
          telefone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_color?: string | null
          cargo?: string | null
          commission_id?: string | null
          created_at?: string
          data_nascimento?: string | null
          id?: string
          is_active?: boolean
          is_core_team?: boolean
          nome_exibicao?: string | null
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_status"]
          telefone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      origin_road_routes: {
        Row: {
          attribution: string
          computed_at: string
          dataset_version: string
          destination_key: string
          distance_meters: number
          duration_seconds: number | null
          geometry_geojson: NonNullable<Json>
          origin_ibge_code: string
          profile: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          attribution: string
          computed_at?: string
          dataset_version: string
          destination_key?: string
          distance_meters: number
          duration_seconds?: number | null
          geometry_geojson: NonNullable<Json>
          origin_ibge_code: string
          profile?: string
          provider: string
        }
        Update: {
          attribution?: string
          computed_at?: string
          dataset_version?: string
          destination_key?: string
          distance_meters?: number
          duration_seconds?: number | null
          geometry_geojson?: NonNullable<Json>
          origin_ibge_code?: string
          profile?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "origin_road_routes_origin_ibge_code_fkey"
            columns: ["origin_ibge_code"]
            isOneToOne: false
            referencedRelation: "geo_municipalities"
            referencedColumns: ["ibge_code"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      public_form_audit: {
        Row: {
          actor_scope: string
          created_at: string
          event_type: string
          form_id: string | null
          id: string
          link_id: string
          org_id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_scope?: string
          created_at?: string
          event_type: string
          form_id?: string | null
          id?: string
          link_id: string
          org_id: string
          payload?: NonNullable<Json>
        }
        Update: {
          actor_scope?: string
          created_at?: string
          event_type?: string
          form_id?: string | null
          id?: string
          link_id?: string
          org_id?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "public_form_audit_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "public_mobility_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_form_audit_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "public_form_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_form_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_form_links: {
        Row: {
          committee_id: string
          committee_name_snapshot: string
          created_at: string
          current_token: string | null
          id: string
          is_active: boolean
          org_id: string
          president_name_snapshot: string
          token_hash: string
          token_hint: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          committee_id: string
          committee_name_snapshot: string
          created_at?: string
          current_token?: string | null
          id?: string
          is_active?: boolean
          org_id: string
          president_name_snapshot: string
          token_hash: string
          token_hint: string
          updated_at?: string
        }
        Update: {
          committee_id?: string
          committee_name_snapshot?: string
          created_at?: string
          current_token?: string | null
          id?: string
          is_active?: boolean
          org_id?: string
          president_name_snapshot?: string
          token_hash?: string
          token_hint?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_form_links_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_form_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_map_events: {
        Row: {
          created_at: string
          duration_seconds: number | null
          event_id: string
          event_type: string
          id: string
          link_id: string
          lot_id: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          page_view_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          event_id: string
          event_type: string
          id?: string
          link_id: string
          lot_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          page_view_id: string
          session_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          event_id?: string
          event_type?: string
          id?: string
          link_id?: string
          lot_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          page_view_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_map_events_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "public_map_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_map_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "public_map_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_map_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      public_map_links: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string
          expires_at: string | null
          id: string
          is_active: boolean
          org_id: string
          project_id: string
          revoked_at: string | null
          scope_entity_ids: string[]
          scope_key: string | null
          scope_kind: string
          slug: string
          sort_order: number
          token: string | null
          token_hash: string | null
          token_version: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          org_id: string
          project_id: string
          revoked_at?: string | null
          scope_entity_ids?: string[]
          scope_key?: string | null
          scope_kind: string
          slug: string
          sort_order?: number
          token?: string | null
          token_hash?: string | null
          token_version?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          org_id?: string
          project_id?: string
          revoked_at?: string | null
          scope_entity_ids?: string[]
          scope_key?: string | null
          scope_kind?: string
          slug?: string
          sort_order?: number
          token?: string | null
          token_hash?: string | null
          token_version?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_map_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      public_mobility_forms: {
        Row: {
          committee_id: string
          committee_name_snapshot: string
          created_at: string
          id: string
          last_public_access_at: string | null
          last_synced_at: string | null
          link_id: string
          needs_electric_car: boolean
          needs_scooter: boolean
          operational_responsible_email: string | null
          operational_responsible_name: string | null
          operational_responsible_phone: string | null
          org_id: string
          president_name_snapshot: string
          submission_status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          committee_id: string
          committee_name_snapshot: string
          created_at?: string
          id?: string
          last_public_access_at?: string | null
          last_synced_at?: string | null
          link_id: string
          needs_electric_car?: boolean
          needs_scooter?: boolean
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id: string
          president_name_snapshot: string
          submission_status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          committee_id?: string
          committee_name_snapshot?: string
          created_at?: string
          id?: string
          last_public_access_at?: string | null
          last_synced_at?: string | null
          link_id?: string
          needs_electric_car?: boolean
          needs_scooter?: boolean
          operational_responsible_email?: string | null
          operational_responsible_name?: string | null
          operational_responsible_phone?: string | null
          org_id?: string
          president_name_snapshot?: string
          submission_status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_mobility_forms_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_mobility_forms_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: true
            referencedRelation: "public_form_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_mobility_forms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_mobility_members: {
        Row: {
          access_electric_car: boolean
          access_scooter: boolean
          committee_id: string
          created_at: string
          form_id: string
          id: string
          member_identifier: string | null
          member_name: string
          member_role: string | null
          notes: string | null
          org_id: string
          qr_access_free: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_electric_car?: boolean
          access_scooter?: boolean
          committee_id: string
          created_at?: string
          form_id: string
          id?: string
          member_identifier?: string | null
          member_name: string
          member_role?: string | null
          notes?: string | null
          org_id: string
          qr_access_free?: boolean
          updated_at?: string
        }
        Update: {
          access_electric_car?: boolean
          access_scooter?: boolean
          committee_id?: string
          created_at?: string
          form_id?: string
          id?: string
          member_identifier?: string | null
          member_name?: string
          member_role?: string | null
          notes?: string | null
          org_id?: string
          qr_access_free?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_mobility_members_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "official_committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_mobility_members_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "public_mobility_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_mobility_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_devices: {
        Row: {
          created_at: string
          fcm_token: string
          id: string
          last_seen_at: string
          org_id: string
          platform: string
          revoked_at: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fcm_token: string
          id?: string
          last_seen_at?: string
          org_id: string
          platform?: string
          revoked_at?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          fcm_token?: string
          id?: string
          last_seen_at?: string
          org_id?: string
          platform?: string
          revoked_at?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_send_log: {
        Row: {
          created_at: string
          device_id: string | null
          error_message: string | null
          event_id: string | null
          id: string
          metadata: NonNullable<Json>
          status: string
          template_name: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          error_message?: string | null
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          template_name?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          error_message?: string | null
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          template_name?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_send_log_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "push_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_send_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_send_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cronograma_eventos_full"
            referencedColumns: ["id"]
          },
        ]
      }
      reimbursements: {
        Row: {
          approved_amount: number | null
          approved_at: string | null
          approved_by: string | null
          beneficiary_name: string
          beneficiary_user_id: string | null
          created_at: string
          expense_id: string
          id: string
          notes: string | null
          org_id: string
          paid_amount: number | null
          paid_at: string | null
          paid_by: string | null
          payment_receipt_url: string | null
          pix_key: string
          pix_key_type: Database["public"]["Enums"]["pix_key_type"]
          requested_amount: number
          requested_at: string
          status: Database["public"]["Enums"]["reimbursement_status"]
        }
        ComputedFields: never
        Insert: {
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_name: string
          beneficiary_user_id?: string | null
          created_at?: string
          expense_id: string
          id?: string
          notes?: string | null
          org_id: string
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          payment_receipt_url?: string | null
          pix_key: string
          pix_key_type?: Database["public"]["Enums"]["pix_key_type"]
          requested_amount?: number
          requested_at?: string
          status?: Database["public"]["Enums"]["reimbursement_status"]
        }
        Update: {
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_name?: string
          beneficiary_user_id?: string | null
          created_at?: string
          expense_id?: string
          id?: string
          notes?: string | null
          org_id?: string
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          payment_receipt_url?: string | null
          pix_key?: string
          pix_key_type?: Database["public"]["Enums"]["pix_key_type"]
          requested_amount?: number
          requested_at?: string
          status?: Database["public"]["Enums"]["reimbursement_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reimbursements_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_shifts: {
        Row: {
          created_at: string
          cycle_year: number
          fim_em: string
          id: string
          inicio_em: string
          local: string | null
          observacoes: string | null
          org_id: string
          schedule_id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_year?: number
          fim_em: string
          id?: string
          inicio_em: string
          local?: string | null
          observacoes?: string | null
          org_id: string
          schedule_id: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cycle_year?: number
          fim_em?: string
          id?: string
          inicio_em?: string
          local?: string | null
          observacoes?: string | null
          org_id?: string
          schedule_id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_shifts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_shifts_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      schedules: {
        Row: {
          created_at: string
          created_by_user_id: string
          cycle_year: number
          data_fim: string
          data_inicio: string
          id: string
          nome: string
          org_id: string
          status: Database["public"]["Enums"]["schedule_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          data_fim: string
          data_inicio: string
          id?: string
          nome: string
          org_id: string
          status?: Database["public"]["Enums"]["schedule_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          data_fim?: string
          data_inicio?: string
          id?: string
          nome?: string
          org_id?: string
          status?: Database["public"]["Enums"]["schedule_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scooter_history: {
        Row: {
          action: Database["public"]["Enums"]["cart_action"]
          actor_user_id: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          cycle_year: number
          id: string
          org_id: string
          scooter_id: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["cart_action"]
          actor_user_id: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          cycle_year?: number
          id?: string
          org_id: string
          scooter_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["cart_action"]
          actor_user_id?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          cycle_year?: number
          id?: string
          org_id?: string
          scooter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scooter_history_scooter_id_fkey"
            columns: ["scooter_id"]
            isOneToOne: false
            referencedRelation: "scooters"
            referencedColumns: ["id"]
          },
        ]
      }
      scooter_reservations: {
        Row: {
          comissao: string | null
          created_at: string
          created_by_user_id: string
          cycle_year: number
          empresa_slug: string | null
          fim_em: string
          id: string
          inicio_em: string
          nome_externo: string | null
          observacoes: string | null
          org_id: string
          responsavel_user_id: string | null
          scooter_id: string
          status: string
          telefone_externo: string | null
          tipo_responsavel: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comissao?: string | null
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          empresa_slug?: string | null
          fim_em: string
          id?: string
          inicio_em: string
          nome_externo?: string | null
          observacoes?: string | null
          org_id: string
          responsavel_user_id?: string | null
          scooter_id: string
          status?: string
          telefone_externo?: string | null
          tipo_responsavel: string
          updated_at?: string
        }
        Update: {
          comissao?: string | null
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          empresa_slug?: string | null
          fim_em?: string
          id?: string
          inicio_em?: string
          nome_externo?: string | null
          observacoes?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          scooter_id?: string
          status?: string
          telefone_externo?: string | null
          tipo_responsavel?: string
          updated_at?: string
        }
        Relationships: []
      }
      scooters: {
        Row: {
          codigo: string
          comissao: string | null
          created_at: string
          cycle_year: number
          devolucao_em: string | null
          devolucao_prevista_em: string | null
          empresa_slug: string | null
          id: string
          nome: string | null
          nome_externo: string | null
          observacoes: string | null
          org_id: string
          responsavel_user_id: string | null
          retirada_em: string | null
          status: Database["public"]["Enums"]["cart_status"]
          telefone_externo: string | null
          tipo_responsavel: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          comissao?: string | null
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          devolucao_prevista_em?: string | null
          empresa_slug?: string | null
          id?: string
          nome?: string | null
          nome_externo?: string | null
          observacoes?: string | null
          org_id: string
          responsavel_user_id?: string | null
          retirada_em?: string | null
          status?: Database["public"]["Enums"]["cart_status"]
          telefone_externo?: string | null
          tipo_responsavel?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          comissao?: string | null
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          devolucao_prevista_em?: string | null
          empresa_slug?: string | null
          id?: string
          nome?: string | null
          nome_externo?: string | null
          observacoes?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          retirada_em?: string | null
          status?: Database["public"]["Enums"]["cart_status"]
          telefone_externo?: string | null
          tipo_responsavel?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scooters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_reports: {
        Row: {
          created_at: string
          findings: NonNullable<Json>
          id: string
          metadata: NonNullable<Json>
          org_id: string
          run_by_user_id: string
          scope: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          findings: NonNullable<Json>
          id?: string
          metadata: NonNullable<Json>
          org_id: string
          run_by_user_id: string
          scope?: string
          summary: NonNullable<Json>
        }
        Update: {
          created_at?: string
          findings?: NonNullable<Json>
          id?: string
          metadata?: NonNullable<Json>
          org_id?: string
          run_by_user_id?: string
          scope?: string
          summary?: NonNullable<Json>
        }
        Relationships: []
      }
      shift_assignments: {
        Row: {
          created_at: string
          created_by_user_id: string
          cycle_year: number
          funcao: string | null
          id: string
          member_user_id: string
          org_id: string
          schedule_shift_id: string
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          funcao?: string | null
          id?: string
          member_user_id: string
          org_id: string
          schedule_shift_id: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          funcao?: string | null
          id?: string
          member_user_id?: string
          org_id?: string
          schedule_shift_id?: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_assignments_schedule_shift_id_fkey"
            columns: ["schedule_shift_id"]
            isOneToOne: false
            referencedRelation: "schedule_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assignee_user_id: string | null
          completed_at: string | null
          created_at: string
          created_by_user_id: string
          cycle_year: number
          descricao: string | null
          due_em: string | null
          id: string
          org_id: string
          prioridade: Database["public"]["Enums"]["priority_level"] | null
          recorrencia: Database["public"]["Enums"]["task_recurrence"] | null
          recorrencia_regra: Json | null
          status: Database["public"]["Enums"]["task_status_enum"]
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_user_id: string
          cycle_year?: number
          descricao?: string | null
          due_em?: string | null
          id?: string
          org_id: string
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          recorrencia?: Database["public"]["Enums"]["task_recurrence"] | null
          recorrencia_regra?: Json | null
          status?: Database["public"]["Enums"]["task_status_enum"]
          titulo: string
          updated_at?: string
        }
        Update: {
          assignee_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_user_id?: string
          cycle_year?: number
          descricao?: string | null
          due_em?: string | null
          id?: string
          org_id?: string
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          recorrencia?: Database["public"]["Enums"]["task_recurrence"] | null
          recorrencia_regra?: Json | null
          status?: Database["public"]["Enums"]["task_status_enum"]
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_guests: {
        Row: {
          created_at: string
          cycle_year: number
          guest_id: string
          id: string
          org_id: string
          transport_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_year?: number
          guest_id: string
          id?: string
          org_id: string
          transport_id: string
        }
        Update: {
          created_at?: string
          cycle_year?: number
          guest_id?: string
          id?: string
          org_id?: string
          transport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_guests_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_guests_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_guests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_guests_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_locations: {
        Row: {
          accuracy: number | null
          created_at: string
          driver_user_id: string
          heading: number | null
          id: string
          latitude: number
          longitude: number
          org_id: string
          speed: number | null
          transport_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          created_at?: string
          driver_user_id: string
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          org_id: string
          speed?: number | null
          transport_id: string
          updated_at?: string
        }
        Update: {
          accuracy?: number | null
          created_at?: string
          driver_user_id?: string
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          org_id?: string
          speed?: number | null
          transport_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_locations_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: true
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_weather_alerts: {
        Row: {
          alert_type: string | null
          created_at: string
          description: string | null
          ends_at: string | null
          id: string
          org_id: string
          severity: string | null
          snapshot_id: string
          source_uri: string | null
          starts_at: string | null
          title: string
          transport_id: string
        }
        ComputedFields: never
        Insert: {
          alert_type?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          org_id: string
          severity?: string | null
          snapshot_id: string
          source_uri?: string | null
          starts_at?: string | null
          title: string
          transport_id: string
        }
        Update: {
          alert_type?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          org_id?: string
          severity?: string | null
          snapshot_id?: string
          source_uri?: string | null
          starts_at?: string | null
          title?: string
          transport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_weather_alerts_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "transport_weather_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_weather_snapshots: {
        Row: {
          alert_count: number
          alerts_summary_jsonb: NonNullable<Json>
          city_key: string
          city_name: string | null
          cloud_cover_pct: number | null
          created_at: string
          current_condition_code: string | null
          current_condition_label: string | null
          current_icon_uri: string | null
          feels_like_c: number | null
          fetched_at: string
          forecast_period_label: string | null
          humidity_pct: number | null
          id: string
          is_latest: boolean
          latitude: number
          longitude: number
          operational_risk_level: Database["public"]["Enums"]["weather_risk_level"]
          operational_risk_reason: string | null
          org_id: string
          place_id: string | null
          precipitation_probability_pct: number | null
          precipitation_type: string | null
          raw_payload_jsonb: Json | null
          temperature_c: number | null
          thunderstorm_probability_pct: number | null
          transport_id: string
          updated_at: string
          uv_index: number | null
          valid_until: string
          visibility_km: number | null
          weather_source: Database["public"]["Enums"]["weather_source"]
          wind_gust_kph: number | null
          wind_speed_kph: number | null
        }
        ComputedFields: never
        Insert: {
          alert_count?: number
          alerts_summary_jsonb?: NonNullable<Json>
          city_key: string
          city_name?: string | null
          cloud_cover_pct?: number | null
          created_at?: string
          current_condition_code?: string | null
          current_condition_label?: string | null
          current_icon_uri?: string | null
          feels_like_c?: number | null
          fetched_at?: string
          forecast_period_label?: string | null
          humidity_pct?: number | null
          id?: string
          is_latest?: boolean
          latitude: number
          longitude: number
          operational_risk_level?: Database["public"]["Enums"]["weather_risk_level"]
          operational_risk_reason?: string | null
          org_id: string
          place_id?: string | null
          precipitation_probability_pct?: number | null
          precipitation_type?: string | null
          raw_payload_jsonb?: Json | null
          temperature_c?: number | null
          thunderstorm_probability_pct?: number | null
          transport_id: string
          updated_at?: string
          uv_index?: number | null
          valid_until?: string
          visibility_km?: number | null
          weather_source?: Database["public"]["Enums"]["weather_source"]
          wind_gust_kph?: number | null
          wind_speed_kph?: number | null
        }
        Update: {
          alert_count?: number
          alerts_summary_jsonb?: NonNullable<Json>
          city_key?: string
          city_name?: string | null
          cloud_cover_pct?: number | null
          created_at?: string
          current_condition_code?: string | null
          current_condition_label?: string | null
          current_icon_uri?: string | null
          feels_like_c?: number | null
          fetched_at?: string
          forecast_period_label?: string | null
          humidity_pct?: number | null
          id?: string
          is_latest?: boolean
          latitude?: number
          longitude?: number
          operational_risk_level?: Database["public"]["Enums"]["weather_risk_level"]
          operational_risk_reason?: string | null
          org_id?: string
          place_id?: string | null
          precipitation_probability_pct?: number | null
          precipitation_type?: string | null
          raw_payload_jsonb?: Json | null
          temperature_c?: number | null
          thunderstorm_probability_pct?: number | null
          transport_id?: string
          updated_at?: string
          uv_index?: number | null
          valid_until?: string
          visibility_km?: number | null
          weather_source?: Database["public"]["Enums"]["weather_source"]
          wind_gust_kph?: number | null
          wind_speed_kph?: number | null
        }
        Relationships: []
      }
      transports: {
        Row: {
          chegada_destino_em: string | null
          created_at: string
          cycle_year: number
          destino: string
          destino_lat: number | null
          destino_lat_chegada: number | null
          destino_lng: number | null
          destino_lng_chegada: number | null
          distancia_estimada_km: number | null
          duracao_estimada_min: number | null
          fase_atual: string
          fim_em: string | null
          fim_real_em: string | null
          fim_retorno_em: string | null
          guest_id: string | null
          horario_saida: string | null
          id: string
          inicio_em: string
          inicio_real_em: string | null
          inicio_retorno_em: string | null
          km_devolucao: number | null
          km_retirada: number | null
          motorista_user_id: string | null
          observacoes: string | null
          org_id: string
          origem: string
          origem_lat: number | null
          origem_lng: number | null
          passageiros_qtd: number | null
          prioridade: Database["public"]["Enums"]["priority_level"] | null
          rota_polyline: string | null
          rota_polyline_volta: string | null
          somente_ida: boolean
          status: Database["public"]["Enums"]["transport_status"]
          tipo: string | null
          titulo: string | null
          tracking_device_id: string | null
          tracking_started_at: string | null
          tracking_started_by_user_id: string | null
          tracking_user_agent: string | null
          updated_at: string
          vehicle_id: string | null
          voo_checkin: string | null
          voo_chegada: string | null
          voo_cidade: string | null
          voo_numero: string | null
        }
        ComputedFields: never
        Insert: {
          chegada_destino_em?: string | null
          created_at?: string
          cycle_year?: number
          destino: string
          destino_lat?: number | null
          destino_lat_chegada?: number | null
          destino_lng?: number | null
          destino_lng_chegada?: number | null
          distancia_estimada_km?: number | null
          duracao_estimada_min?: number | null
          fase_atual?: string
          fim_em?: string | null
          fim_real_em?: string | null
          fim_retorno_em?: string | null
          guest_id?: string | null
          horario_saida?: string | null
          id?: string
          inicio_em: string
          inicio_real_em?: string | null
          inicio_retorno_em?: string | null
          km_devolucao?: number | null
          km_retirada?: number | null
          motorista_user_id?: string | null
          observacoes?: string | null
          org_id: string
          origem: string
          origem_lat?: number | null
          origem_lng?: number | null
          passageiros_qtd?: number | null
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          rota_polyline?: string | null
          rota_polyline_volta?: string | null
          somente_ida?: boolean
          status?: Database["public"]["Enums"]["transport_status"]
          tipo?: string | null
          titulo?: string | null
          tracking_device_id?: string | null
          tracking_started_at?: string | null
          tracking_started_by_user_id?: string | null
          tracking_user_agent?: string | null
          updated_at?: string
          vehicle_id?: string | null
          voo_checkin?: string | null
          voo_chegada?: string | null
          voo_cidade?: string | null
          voo_numero?: string | null
        }
        Update: {
          chegada_destino_em?: string | null
          created_at?: string
          cycle_year?: number
          destino?: string
          destino_lat?: number | null
          destino_lat_chegada?: number | null
          destino_lng?: number | null
          destino_lng_chegada?: number | null
          distancia_estimada_km?: number | null
          duracao_estimada_min?: number | null
          fase_atual?: string
          fim_em?: string | null
          fim_real_em?: string | null
          fim_retorno_em?: string | null
          guest_id?: string | null
          horario_saida?: string | null
          id?: string
          inicio_em?: string
          inicio_real_em?: string | null
          inicio_retorno_em?: string | null
          km_devolucao?: number | null
          km_retirada?: number | null
          motorista_user_id?: string | null
          observacoes?: string | null
          org_id?: string
          origem?: string
          origem_lat?: number | null
          origem_lng?: number | null
          passageiros_qtd?: number | null
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          rota_polyline?: string | null
          rota_polyline_volta?: string | null
          somente_ida?: boolean
          status?: Database["public"]["Enums"]["transport_status"]
          tipo?: string | null
          titulo?: string | null
          tracking_device_id?: string | null
          tracking_started_at?: string | null
          tracking_started_by_user_id?: string | null
          tracking_user_agent?: string | null
          updated_at?: string
          vehicle_id?: string | null
          voo_checkin?: string | null
          voo_chegada?: string | null
          voo_cidade?: string | null
          voo_numero?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transports_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transports_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transports_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_capabilities: {
        Row: {
          capability: string
          created_at: string
          id: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          created_at?: string
          id?: string
          org_id: string
          user_id: string
        }
        Update: {
          capability?: string
          created_at?: string
          id?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_capabilities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicle_usage: {
        Row: {
          created_at: string
          cycle_year: number
          devolucao_em: string | null
          id: string
          km_chegada: number | null
          km_rodados: number | null
          km_saida: number
          observacoes: string | null
          org_id: string
          responsavel_user_id: string | null
          retirada_em: string
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          id?: string
          km_chegada?: number | null
          km_rodados?: never
          km_saida: number
          observacoes?: string | null
          org_id: string
          responsavel_user_id?: string | null
          retirada_em?: string
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          cycle_year?: number
          devolucao_em?: string | null
          id?: string
          km_chegada?: number | null
          km_rodados?: never
          km_saida?: number
          observacoes?: string | null
          org_id?: string
          responsavel_user_id?: string | null
          retirada_em?: string
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_usage_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_usage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          ano: number | null
          categoria: string | null
          cor: string | null
          created_at: string
          cycle_year: number
          documento_url: string | null
          id: string
          km_atual: number | null
          km_final_evento: number | null
          km_inicial_evento: number | null
          marca: string | null
          modelo: string | null
          org_id: string
          placa: string | null
          renavam: string | null
          responsavel_user_id: string | null
          status: Database["public"]["Enums"]["vehicle_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano?: number | null
          categoria?: string | null
          cor?: string | null
          created_at?: string
          cycle_year?: number
          documento_url?: string | null
          id?: string
          km_atual?: number | null
          km_final_evento?: number | null
          km_inicial_evento?: number | null
          marca?: string | null
          modelo?: string | null
          org_id: string
          placa?: string | null
          renavam?: string | null
          responsavel_user_id?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          updated_at?: string
        }
        Update: {
          ano?: number | null
          categoria?: string | null
          cor?: string | null
          created_at?: string
          cycle_year?: number
          documento_url?: string | null
          id?: string
          km_atual?: number | null
          km_final_evento?: number | null
          km_inicial_evento?: number | null
          marca?: string | null
          modelo?: string | null
          org_id?: string
          placa?: string | null
          renavam?: string | null
          responsavel_user_id?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_booking_units: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          org_id: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          org_id: string
          slug: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_booking_units_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_checklist_templates: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          deadline_offset_hours: number | null
          event_type: string | null
          id: string
          org_id: string
          phase: string
          required: boolean
          sort_order: number
          space_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          deadline_offset_hours?: number | null
          event_type?: string | null
          id?: string
          org_id: string
          phase?: string
          required?: boolean
          sort_order?: number
          space_id?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          deadline_offset_hours?: number | null
          event_type?: string | null
          id?: string
          org_id?: string
          phase?: string
          required?: boolean
          sort_order?: number
          space_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_checklist_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_checklist_templates_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_counterpart_agreements: {
        Row: {
          allowed_event_types: string[]
          benefit_type: string
          contract_reference: string
          created_at: string
          created_by: string
          document_path: string | null
          granted_quantity: number
          id: string
          no_show_consumes_allowance: boolean
          notes: string | null
          org_id: string
          requires_approval: boolean
          responsible_approver_id: string | null
          restrictions: string[]
          space_id: string | null
          stakeholder_id: string
          status: string
          unit_type: string
          updated_at: string
          updated_by: string
          valid_from: string
          valid_until: string
          value_per_excess_unit: number | null
          version: number
        }
        ComputedFields: never
        Insert: {
          allowed_event_types?: string[]
          benefit_type: string
          contract_reference: string
          created_at?: string
          created_by: string
          document_path?: string | null
          granted_quantity: number
          id?: string
          no_show_consumes_allowance?: boolean
          notes?: string | null
          org_id: string
          requires_approval?: boolean
          responsible_approver_id?: string | null
          restrictions?: string[]
          space_id?: string | null
          stakeholder_id: string
          status?: string
          unit_type: string
          updated_at?: string
          updated_by: string
          valid_from: string
          valid_until: string
          value_per_excess_unit?: number | null
          version?: number
        }
        Update: {
          allowed_event_types?: string[]
          benefit_type?: string
          contract_reference?: string
          created_at?: string
          created_by?: string
          document_path?: string | null
          granted_quantity?: number
          id?: string
          no_show_consumes_allowance?: boolean
          notes?: string | null
          org_id?: string
          requires_approval?: boolean
          responsible_approver_id?: string | null
          restrictions?: string[]
          space_id?: string | null
          stakeholder_id?: string
          status?: string
          unit_type?: string
          updated_at?: string
          updated_by?: string
          valid_from?: string
          valid_until?: string
          value_per_excess_unit?: number | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_counterpart_agreements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_counterpart_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholder_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholders"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_counterpart_ledger: {
        Row: {
          actor_user_id: string
          agreement_id: string
          consumed_delta: number
          created_at: string
          event_id: string
          excess_delta: number
          id: string
          movement_type: string
          org_id: string
          reason: string
          request_id: string
          reserved_delta: number
          usage_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          agreement_id: string
          consumed_delta?: number
          created_at?: string
          event_id: string
          excess_delta?: number
          id?: string
          movement_type: string
          org_id: string
          reason: string
          request_id: string
          reserved_delta?: number
          usage_id: string
        }
        Update: {
          actor_user_id?: string
          agreement_id?: string
          consumed_delta?: number
          created_at?: string
          event_id?: string
          excess_delta?: number
          id?: string
          movement_type?: string
          org_id?: string
          reason?: string
          request_id?: string
          reserved_delta?: number
          usage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_counterpart_ledger_agreement_fk"
            columns: ["org_id", "agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_agreements"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_ledger_agreement_fk"
            columns: ["org_id", "agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_balances"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_ledger_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_ledger_integrity_fk"
            columns: ["org_id", "usage_id", "agreement_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_usage"
            referencedColumns: ["org_id", "id", "agreement_id", "event_id"]
          },
          {
            foreignKeyName: "venue_counterpart_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_counterpart_ledger_usage_fk"
            columns: ["org_id", "usage_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_usage"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_counterpart_usage: {
        Row: {
          agreement_id: string
          approved_at: string | null
          approved_by: string | null
          approved_excess_quantity: number
          created_at: string
          event_id: string
          excess_approval_status: string
          excess_quantity: number
          id: string
          observation: string | null
          org_id: string
          requested_quantity: number
          superseded_at: string | null
          updated_at: string
          usage_state: string
        }
        ComputedFields: never
        Insert: {
          agreement_id: string
          approved_at?: string | null
          approved_by?: string | null
          approved_excess_quantity?: number
          created_at?: string
          event_id: string
          excess_approval_status?: string
          excess_quantity?: number
          id?: string
          observation?: string | null
          org_id: string
          requested_quantity?: number
          superseded_at?: string | null
          updated_at?: string
          usage_state?: string
        }
        Update: {
          agreement_id?: string
          approved_at?: string | null
          approved_by?: string | null
          approved_excess_quantity?: number
          created_at?: string
          event_id?: string
          excess_approval_status?: string
          excess_quantity?: number
          id?: string
          observation?: string | null
          org_id?: string
          requested_quantity?: number
          superseded_at?: string | null
          updated_at?: string
          usage_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_counterpart_usage_agreement_fk"
            columns: ["org_id", "agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_agreements"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_usage_agreement_fk"
            columns: ["org_id", "agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_balances"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_usage_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_usage_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_approvals: {
        Row: {
          approver_id: string
          created_at: string
          decision: string
          event_id: string
          id: string
          new_status: string
          observation: string | null
          org_id: string
          previous_status: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          approver_id: string
          created_at?: string
          decision: string
          event_id: string
          id?: string
          new_status: string
          observation?: string | null
          org_id: string
          previous_status: string
          reason?: string | null
        }
        Update: {
          approver_id?: string
          created_at?: string
          decision?: string
          event_id?: string
          id?: string
          new_status?: string
          observation?: string | null
          org_id?: string
          previous_status?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_approvals_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_approvals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_checklist_items: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          deadline: string | null
          event_id: string
          id: string
          note: string | null
          org_id: string
          phase: string
          required: boolean
          responsible_user_id: string | null
          sort_order: number
          status: string
          template_id: string | null
          title: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          deadline?: string | null
          event_id: string
          id?: string
          note?: string | null
          org_id: string
          phase?: string
          required?: boolean
          responsible_user_id?: string | null
          sort_order?: number
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          deadline?: string | null
          event_id?: string
          id?: string
          note?: string | null
          org_id?: string
          phase?: string
          required?: boolean
          responsible_user_id?: string | null
          sort_order?: number
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_checklist_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_checklist_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_event_checklist_template_fk"
            columns: ["org_id", "template_id"]
            isOneToOne: false
            referencedRelation: "venue_checklist_templates"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_event_documents: {
        Row: {
          created_at: string
          document_type: string
          event_id: string
          file_name: string
          id: string
          mime_type: string
          org_id: string
          sensitive: boolean
          size_bytes: number
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type: string
          event_id: string
          file_name: string
          id?: string
          mime_type: string
          org_id: string
          sensitive?: boolean
          size_bytes: number
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          document_type?: string
          event_id?: string
          file_name?: string
          id?: string
          mime_type?: string
          org_id?: string
          sensitive?: boolean
          size_bytes?: number
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_documents_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_notes: {
        Row: {
          author_user_id: string
          body: string
          created_at: string
          deleted_at: string | null
          event_id: string
          id: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          body: string
          created_at?: string
          deleted_at?: string | null
          event_id: string
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          author_user_id?: string
          body?: string
          created_at?: string
          deleted_at?: string | null
          event_id?: string
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_notes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_resources: {
        Row: {
          completion_status: string
          confirmation_status: string
          created_at: string
          created_by: string
          event_id: string
          id: string
          notes: string | null
          org_id: string
          quantity: number
          required_at: string | null
          resource_type: string
          responsible_team: string | null
          responsible_user_id: string | null
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          completion_status?: string
          confirmation_status?: string
          created_at?: string
          created_by: string
          event_id: string
          id?: string
          notes?: string | null
          org_id: string
          quantity?: number
          required_at?: string | null
          resource_type: string
          responsible_team?: string | null
          responsible_user_id?: string | null
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          completion_status?: string
          confirmation_status?: string
          created_at?: string
          created_by?: string
          event_id?: string
          id?: string
          notes?: string | null
          org_id?: string
          quantity?: number
          required_at?: string | null
          resource_type?: string
          responsible_team?: string | null
          responsible_user_id?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_resources_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_resources_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_responsibles: {
        Row: {
          created_at: string
          event_id: string
          id: string
          org_id: string
          responsibility_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          org_id: string
          responsibility_role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          org_id?: string
          responsibility_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_responsibles_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_responsibles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_spaces: {
        Row: {
          blocks_availability: boolean
          conflict_override: boolean
          created_at: string
          end_at: string | null
          event_id: string
          id: string
          org_id: string
          requested_area: string | null
          setup_start_at: string | null
          space_id: string
          start_at: string | null
          teardown_end_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocks_availability?: boolean
          conflict_override?: boolean
          created_at?: string
          end_at?: string | null
          event_id: string
          id?: string
          org_id: string
          requested_area?: string | null
          setup_start_at?: string | null
          space_id: string
          start_at?: string | null
          teardown_end_at?: string | null
          updated_at?: string
        }
        Update: {
          blocks_availability?: boolean
          conflict_override?: boolean
          created_at?: string
          end_at?: string | null
          event_id?: string
          id?: string
          org_id?: string
          requested_area?: string | null
          setup_start_at?: string | null
          space_id?: string
          start_at?: string | null
          teardown_end_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_spaces_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_event_spaces_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_event_spaces_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_events: {
        Row: {
          approval_status: string
          cancellation_reason: string | null
          cleaning_fee: number | null
          cleaning_responsibility: string | null
          completed_at: string | null
          confirmation_status: string
          confirmed_audience: number | null
          conflict_override_fingerprint: string | null
          conflict_override_reason: string | null
          conflict_status: string
          contact_name: string | null
          contact_phone: string | null
          contract_status: string
          counterpart_agreement_id: string | null
          counterpart_requested_quantity: number | null
          created_at: string
          created_by: string
          cronograma_source_event_id: string | null
          cronograma_source_revision: number | null
          cronograma_source_snapshot: Json | null
          electricity_fee: string | null
          end_at: string | null
          estimated_audience: number | null
          event_result: string | null
          event_type: string
          executive_description: string | null
          fee_amount: number | null
          fee_quantity: number | null
          fee_type: string | null
          id: string
          import_batch_id: string | null
          internal_notes: string | null
          observations: string | null
          operational_notes: string | null
          org_id: string
          payment_status: string
          pending_date: boolean
          preparation_end_date: string | null
          preparation_notes: string | null
          preparation_start_date: string | null
          priority: string
          requested_area: string | null
          requester_name: string
          requester_user_id: string | null
          requires_review: boolean
          reservation_end_date: string | null
          reservation_start_date: string | null
          responsible_organization_id: string | null
          responsible_user_id: string | null
          review_reasons: string[]
          setup_start_at: string | null
          shift: string | null
          source_document: string | null
          source_fingerprint: string | null
          source_row: number | null
          sponsor_id: string | null
          start_at: string | null
          status: string
          target_audience: string | null
          teardown_deadline_note: string | null
          teardown_end_at: string | null
          title: string
          updated_at: string
          updated_by: string
          version: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          cancellation_reason?: string | null
          cleaning_fee?: number | null
          cleaning_responsibility?: string | null
          completed_at?: string | null
          confirmation_status?: string
          confirmed_audience?: number | null
          conflict_override_fingerprint?: string | null
          conflict_override_reason?: string | null
          conflict_status?: string
          contact_name?: string | null
          contact_phone?: string | null
          contract_status?: string
          counterpart_agreement_id?: string | null
          counterpart_requested_quantity?: number | null
          created_at?: string
          created_by: string
          cronograma_source_event_id?: string | null
          cronograma_source_revision?: number | null
          cronograma_source_snapshot?: Json | null
          electricity_fee?: string | null
          end_at?: string | null
          estimated_audience?: number | null
          event_result?: string | null
          event_type: string
          executive_description?: string | null
          fee_amount?: number | null
          fee_quantity?: number | null
          fee_type?: string | null
          id?: string
          import_batch_id?: string | null
          internal_notes?: string | null
          observations?: string | null
          operational_notes?: string | null
          org_id: string
          payment_status?: string
          pending_date?: boolean
          preparation_end_date?: string | null
          preparation_notes?: string | null
          preparation_start_date?: string | null
          priority?: string
          requested_area?: string | null
          requester_name: string
          requester_user_id?: string | null
          requires_review?: boolean
          reservation_end_date?: string | null
          reservation_start_date?: string | null
          responsible_organization_id?: string | null
          responsible_user_id?: string | null
          review_reasons?: string[]
          setup_start_at?: string | null
          shift?: string | null
          source_document?: string | null
          source_fingerprint?: string | null
          source_row?: number | null
          sponsor_id?: string | null
          start_at?: string | null
          status?: string
          target_audience?: string | null
          teardown_deadline_note?: string | null
          teardown_end_at?: string | null
          title: string
          updated_at?: string
          updated_by: string
          version?: number
          visibility?: string
        }
        Update: {
          approval_status?: string
          cancellation_reason?: string | null
          cleaning_fee?: number | null
          cleaning_responsibility?: string | null
          completed_at?: string | null
          confirmation_status?: string
          confirmed_audience?: number | null
          conflict_override_fingerprint?: string | null
          conflict_override_reason?: string | null
          conflict_status?: string
          contact_name?: string | null
          contact_phone?: string | null
          contract_status?: string
          counterpart_agreement_id?: string | null
          counterpart_requested_quantity?: number | null
          created_at?: string
          created_by?: string
          cronograma_source_event_id?: string | null
          cronograma_source_revision?: number | null
          cronograma_source_snapshot?: Json | null
          electricity_fee?: string | null
          end_at?: string | null
          estimated_audience?: number | null
          event_result?: string | null
          event_type?: string
          executive_description?: string | null
          fee_amount?: number | null
          fee_quantity?: number | null
          fee_type?: string | null
          id?: string
          import_batch_id?: string | null
          internal_notes?: string | null
          observations?: string | null
          operational_notes?: string | null
          org_id?: string
          payment_status?: string
          pending_date?: boolean
          preparation_end_date?: string | null
          preparation_notes?: string | null
          preparation_start_date?: string | null
          priority?: string
          requested_area?: string | null
          requester_name?: string
          requester_user_id?: string | null
          requires_review?: boolean
          reservation_end_date?: string | null
          reservation_start_date?: string | null
          responsible_organization_id?: string | null
          responsible_user_id?: string | null
          review_reasons?: string[]
          setup_start_at?: string | null
          shift?: string | null
          source_document?: string | null
          source_fingerprint?: string | null
          source_row?: number | null
          sponsor_id?: string | null
          start_at?: string | null
          status?: string
          target_audience?: string | null
          teardown_deadline_note?: string | null
          teardown_end_at?: string | null
          title?: string
          updated_at?: string
          updated_by?: string
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_events_counterpart_fk"
            columns: ["org_id", "counterpart_agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_agreements"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_events_counterpart_fk"
            columns: ["org_id", "counterpart_agreement_id"]
            isOneToOne: false
            referencedRelation: "venue_counterpart_balances"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_events_responsible_org_fk"
            columns: ["org_id", "responsible_organization_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholder_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_events_responsible_org_fk"
            columns: ["org_id", "responsible_organization_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholders"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_events_sponsor_fk"
            columns: ["org_id", "sponsor_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholder_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_events_sponsor_fk"
            columns: ["org_id", "sponsor_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholders"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_import_batches: {
        Row: {
          created_at: string
          created_count: number
          error_message: string | null
          executed_by: string | null
          id: string
          matched_count: number
          merged_count: number
          not_event_count: number
          org_id: string
          review_count: number
          skipped_count: number
          source_document: string
          status: string
          total_rows: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_count?: number
          error_message?: string | null
          executed_by?: string | null
          id?: string
          matched_count?: number
          merged_count?: number
          not_event_count?: number
          org_id: string
          review_count?: number
          skipped_count?: number
          source_document: string
          status?: string
          total_rows?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_count?: number
          error_message?: string | null
          executed_by?: string | null
          id?: string
          matched_count?: number
          merged_count?: number
          not_event_count?: number
          org_id?: string
          review_count?: number
          skipped_count?: number
          source_document?: string
          status?: string
          total_rows?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_import_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_import_rows: {
        Row: {
          batch_id: string
          created_at: string
          disposition: string
          event_id: string | null
          fingerprint: string | null
          id: string
          org_id: string
          raw_text: string
          reason: string | null
          source_document: string
          source_row: number
          source_year: number | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          disposition: string
          event_id?: string | null
          fingerprint?: string | null
          id?: string
          org_id: string
          raw_text: string
          reason?: string | null
          source_document: string
          source_row: number
          source_year?: number | null
        }
        Update: {
          batch_id?: string
          created_at?: string
          disposition?: string
          event_id?: string | null
          fingerprint?: string | null
          id?: string
          org_id?: string
          raw_text?: string
          reason?: string | null
          source_document?: string
          source_row?: number
          source_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_import_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "venue_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_import_rows_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_mutation_receipts: {
        Row: {
          actor_user_id: string
          created_at: string
          id: string
          idempotency_key: string
          operation: string
          org_id: string
          request_hash: string
          result: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          id?: string
          idempotency_key: string
          operation: string
          org_id: string
          request_hash: string
          result?: Json | null
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          id?: string
          idempotency_key?: string
          operation?: string
          org_id?: string
          request_hash?: string
          result?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_mutation_receipts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_notification_deliveries: {
        Row: {
          created_at: string
          error_message: string | null
          event_version: number
          id: string
          idempotency_key: string
          kind: string
          org_id: string
          scheduled_for: string
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
          venue_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_version?: number
          id?: string
          idempotency_key: string
          kind: string
          org_id: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          venue_event_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_version?: number
          id?: string
          idempotency_key?: string
          kind?: string
          org_id?: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          venue_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_notification_deliveries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_notification_subscriptions: {
        Row: {
          created_at: string
          created_by: string | null
          google_enabled: boolean
          id: string
          org_id: string
          push_enabled: boolean
          scope: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          google_enabled?: boolean
          id?: string
          org_id: string
          push_enabled?: boolean
          scope: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          google_enabled?: boolean
          id?: string
          org_id?: string
          push_enabled?: boolean
          scope?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_notification_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_occupancies: {
        Row: {
          active: boolean
          booking_unit_id: string
          conflict_override: boolean
          created_at: string
          event_id: string
          event_space_id: string
          id: string
          occupied_during: unknown
          org_id: string
          override_reason: string | null
          setup_start_at: string
          teardown_end_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          booking_unit_id: string
          conflict_override?: boolean
          created_at?: string
          event_id: string
          event_space_id: string
          id?: string
          occupied_during?: never
          org_id: string
          override_reason?: string | null
          setup_start_at: string
          teardown_end_at: string
        }
        Update: {
          active?: boolean
          booking_unit_id?: string
          conflict_override?: boolean
          created_at?: string
          event_id?: string
          event_space_id?: string
          id?: string
          occupied_during?: never
          org_id?: string
          override_reason?: string | null
          setup_start_at?: string
          teardown_end_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_occupancies_event_fk"
            columns: ["org_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_occupancies_event_space_fk"
            columns: ["org_id", "event_space_id", "event_id"]
            isOneToOne: false
            referencedRelation: "venue_event_spaces"
            referencedColumns: ["org_id", "id", "event_id"]
          },
          {
            foreignKeyName: "venue_occupancies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_occupancies_unit_fk"
            columns: ["org_id", "booking_unit_id"]
            isOneToOne: false
            referencedRelation: "venue_booking_units"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_space_blocks: {
        Row: {
          active: boolean
          block_type: string
          created_at: string
          created_by: string
          ends_at: string
          id: string
          org_id: string
          reason: string
          space_id: string
          stakeholder_id: string | null
          starts_at: string
          title: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          block_type: string
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          org_id: string
          reason: string
          space_id: string
          stakeholder_id?: string | null
          starts_at: string
          title: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          block_type?: string
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          org_id?: string
          reason?: string
          space_id?: string
          stakeholder_id?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_space_blocks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_space_blocks_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_space_blocks_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholder_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_space_blocks_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholders"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_space_booking_units: {
        Row: {
          booking_unit_id: string
          created_at: string
          org_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          booking_unit_id: string
          created_at?: string
          org_id: string
          space_id: string
        }
        Update: {
          booking_unit_id?: string
          created_at?: string
          org_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_space_booking_units_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_space_booking_units_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_space_booking_units_unit_fk"
            columns: ["org_id", "booking_unit_id"]
            isOneToOne: false
            referencedRelation: "venue_booking_units"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_spaces: {
        Row: {
          active: boolean
          allowed_event_types: string[]
          available_areas: string[]
          available_resources: string[]
          capacity: number | null
          created_at: string
          created_by: string | null
          default_responsible_team: string | null
          description: string | null
          id: string
          internal_notes: string | null
          location: string | null
          name: string
          org_id: string
          parent_space_id: string | null
          required_setup_minutes: number
          required_teardown_minutes: number
          restrictions: string[]
          slug: string
          standard_opening_hours: NonNullable<Json>
          type: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allowed_event_types?: string[]
          available_areas?: string[]
          available_resources?: string[]
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          default_responsible_team?: string | null
          description?: string | null
          id?: string
          internal_notes?: string | null
          location?: string | null
          name: string
          org_id: string
          parent_space_id?: string | null
          required_setup_minutes?: number
          required_teardown_minutes?: number
          restrictions?: string[]
          slug: string
          standard_opening_hours?: NonNullable<Json>
          type?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          active?: boolean
          allowed_event_types?: string[]
          available_areas?: string[]
          available_resources?: string[]
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          default_responsible_team?: string | null
          description?: string | null
          id?: string
          internal_notes?: string | null
          location?: string | null
          name?: string
          org_id?: string
          parent_space_id?: string | null
          required_setup_minutes?: number
          required_teardown_minutes?: number
          restrictions?: string[]
          slug?: string
          standard_opening_hours?: NonNullable<Json>
          type?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_spaces_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_spaces_parent_fk"
            columns: ["org_id", "parent_space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_stakeholders: {
        Row: {
          active: boolean
          active_from: string | null
          active_until: string | null
          contact_name: string | null
          contract_reference: string | null
          created_at: string
          created_by: string
          document_identifier: string | null
          email: string | null
          id: string
          legal_name: string
          normalized_name: string | null
          notes: string | null
          org_id: string
          phone: string | null
          relationship_type: string
          sponsor_category: string | null
          trade_name: string | null
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          active_from?: string | null
          active_until?: string | null
          contact_name?: string | null
          contract_reference?: string | null
          created_at?: string
          created_by: string
          document_identifier?: string | null
          email?: string | null
          id?: string
          legal_name: string
          normalized_name?: never
          notes?: string | null
          org_id: string
          phone?: string | null
          relationship_type: string
          sponsor_category?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          active?: boolean
          active_from?: string | null
          active_until?: string | null
          contact_name?: string | null
          contract_reference?: string | null
          created_at?: string
          created_by?: string
          document_identifier?: string | null
          email?: string | null
          id?: string
          legal_name?: string
          normalized_name?: never
          notes?: string | null
          org_id?: string
          phone?: string | null
          relationship_type?: string
          sponsor_category?: string | null
          trade_name?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_stakeholders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_city_cache: {
        Row: {
          city_key: string
          city_name: string | null
          expires_at: string
          fetched_at: string
          id: string
          latitude: number
          longitude: number
          payload_jsonb: NonNullable<Json>
          time_bucket: string
        }
        ComputedFields: never
        Insert: {
          city_key: string
          city_name?: string | null
          expires_at?: string
          fetched_at?: string
          id?: string
          latitude: number
          longitude: number
          payload_jsonb: NonNullable<Json>
          time_bucket: string
        }
        Update: {
          city_key?: string
          city_name?: string | null
          expires_at?: string
          fetched_at?: string
          id?: string
          latitude?: number
          longitude?: number
          payload_jsonb?: NonNullable<Json>
          time_bucket?: string
        }
        Relationships: []
      }
      weather_sync_jobs: {
        Row: {
          created_at: string
          error_message: string | null
          finished_at: string | null
          id: string
          meta_jsonb: NonNullable<Json>
          org_id: string | null
          requested_at: string
          scope_reference: string | null
          scope_type: string
          started_at: string | null
          status: Database["public"]["Enums"]["weather_sync_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          meta_jsonb?: NonNullable<Json>
          org_id?: string | null
          requested_at?: string
          scope_reference?: string | null
          scope_type: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["weather_sync_status"]
        }
        Update: {
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          meta_jsonb?: NonNullable<Json>
          org_id?: string | null
          requested_at?: string
          scope_reference?: string | null
          scope_type?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["weather_sync_status"]
        }
        Relationships: []
      }
    }
    Views: {
      commercial_lot_pricing_2028: {
        Row: {
          area_validation_status: string | null
          block: string | null
          commercial_unit: string | null
          corner_confirmed: boolean | null
          corner_status: string | null
          entity_id: string | null
          lot_id: string | null
          lot_num: number | null
          official_area_sqm: number | null
          pavilion: string | null
          project_id: string | null
          public_identifier: string | null
          renovacao_default_total: number | null
          renovacao_is_manual: boolean | null
          renovacao_price_per_sqm: number | null
          renovacao_rule_id: string | null
          renovacao_rule_label: string | null
          renovacao_table_total: number | null
          renovacao_total: number | null
          resolution_status: string | null
          segunda_default_total: number | null
          segunda_is_manual: boolean | null
          segunda_price_per_sqm: number | null
          segunda_rule_id: string | null
          segunda_rule_label: string | null
          segunda_table_total: number | null
          segunda_total: number | null
          status: string | null
          unit_quantity: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "commercial_lots_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: true
            referencedRelation: "map_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_lots_entity_project_fk"
            columns: ["entity_id", "project_id"]
            isOneToOne: false
            referencedRelation: "map_entities"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "commercial_lots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_sale_eligibility: {
        Row: {
          block: string | null
          commercial_unit: string | null
          has_active_contract: boolean | null
          has_active_negotiation: boolean | null
          has_active_reservation: boolean | null
          has_active_sale: boolean | null
          ineligible_reason: string | null
          is_sellable: boolean | null
          is_unpriced_pavilion: boolean | null
          lot_id: string | null
          official_area_sqm: number | null
          project_id: string | null
          public_identifier: string | null
          resolution_status: string | null
          status: string | null
          status_origin: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "commercial_lots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "map_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cronograma_eventos_full: {
        Row: {
          category: string | null
          category_key: string | null
          commission_name: string | null
          commission_slug: string | null
          commissions_rel: Json | null
          created_at: string | null
          created_by_user_id: string | null
          days_remaining: number | null
          decision_needed: string | null
          description: string | null
          end_date: string | null
          end_time: string | null
          event_time: string | null
          event_type: string | null
          has_exact_date: boolean | null
          id: string | null
          is_official_seed: boolean | null
          linked_commissions: Json | null
          location: string | null
          location_code: string | null
          lock_version: number | null
          month_label: string | null
          org_id: string | null
          origin_commission_id: string | null
          origin_source: string | null
          pending_reason: string | null
          priority: string | null
          responsible_name: string | null
          responsibles_rel: Json | null
          source_cell: string | null
          source_key: string | null
          source_note: string | null
          source_row: string | null
          source_sheet: string | null
          source_year: number | null
          start_date: string | null
          start_time: string | null
          status: string | null
          subevents: Json | null
          subevents_rel: Json | null
          title: string | null
          updated_at: string | null
          week_label: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          category_key?: string | null
          commission_name?: string | null
          commission_slug?: string | null
          commissions_rel?: never
          created_at?: string | null
          created_by_user_id?: string | null
          days_remaining?: number | null
          decision_needed?: string | null
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          event_time?: string | null
          event_type?: string | null
          has_exact_date?: boolean | null
          id?: string | null
          is_official_seed?: boolean | null
          linked_commissions?: Json | null
          location?: string | null
          location_code?: string | null
          lock_version?: number | null
          month_label?: string | null
          org_id?: string | null
          origin_commission_id?: string | null
          origin_source?: string | null
          pending_reason?: string | null
          priority?: string | null
          responsible_name?: string | null
          responsibles_rel?: never
          source_cell?: string | null
          source_key?: string | null
          source_note?: string | null
          source_row?: string | null
          source_sheet?: string | null
          source_year?: number | null
          start_date?: string | null
          start_time?: string | null
          status?: string | null
          subevents?: Json | null
          subevents_rel?: never
          title?: string | null
          updated_at?: string | null
          week_label?: string | null
        }
        Update: {
          category?: string | null
          category_key?: string | null
          commission_name?: string | null
          commission_slug?: string | null
          commissions_rel?: never
          created_at?: string | null
          created_by_user_id?: string | null
          days_remaining?: number | null
          decision_needed?: string | null
          description?: string | null
          end_date?: string | null
          end_time?: string | null
          event_time?: string | null
          event_type?: string | null
          has_exact_date?: boolean | null
          id?: string | null
          is_official_seed?: boolean | null
          linked_commissions?: Json | null
          location?: string | null
          location_code?: string | null
          lock_version?: number | null
          month_label?: string | null
          org_id?: string | null
          origin_commission_id?: string | null
          origin_source?: string | null
          pending_reason?: string | null
          priority?: string | null
          responsible_name?: string | null
          responsibles_rel?: never
          source_cell?: string | null
          source_key?: string | null
          source_note?: string | null
          source_row?: string | null
          source_sheet?: string | null
          source_year?: number | null
          start_date?: string | null
          start_time?: string | null
          status?: string | null
          subevents?: Json | null
          subevents_rel?: never
          title?: string | null
          updated_at?: string | null
          week_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cronograma_eventos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cronograma_eventos_origin_commission_id_fkey"
            columns: ["origin_commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      gastro_fin_journal: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          commission_id: string | null
          consumption_day: string | null
          day: string | null
          energy: Json | null
          id: string | null
          items: Json | null
          kind: string | null
          lot_id: string | null
          note: string | null
          operator_id: string | null
          operator_name: string | null
          person_id: string | null
          point_name: string | null
          project_id: string | null
          recorded_at: string | null
          responsible: string | null
          shift: string | null
          source_id: string | null
          structure_name: string | null
          superseded: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "gastro_fin_events_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_pricing_2028"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_eligibility"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "commercial_exhibitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "commission_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gastro_projects"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_source_id_fkey"
            columns: ["project_id", "source_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_events"
            referencedColumns: ["project_id", "id"]
          },
          {
            foreignKeyName: "gastro_fin_events_project_id_source_id_fkey"
            columns: ["project_id", "source_id"]
            isOneToOne: false
            referencedRelation: "gastro_fin_journal"
            referencedColumns: ["project_id", "id"]
          },
        ]
      }
      google_calendar_connections_public: {
        Row: {
          backfill_done: number | null
          backfill_total: number | null
          connected_at: string | null
          connection_generation: string | null
          error_code: string | null
          google_email: string | null
          last_sync_at: string | null
          oauth_provider: string | null
          org_id: string | null
          secondary_calendar_id: string | null
          status: string | null
          user_id: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          backfill_done?: number | null
          backfill_total?: number | null
          connected_at?: string | null
          connection_generation?: string | null
          error_code?: string | null
          google_email?: string | null
          last_sync_at?: string | null
          oauth_provider?: string | null
          org_id?: string | null
          secondary_calendar_id?: string | null
          status?: string | null
          user_id?: string | null
          verified_at?: string | null
        }
        Update: {
          backfill_done?: number | null
          backfill_total?: number | null
          connected_at?: string | null
          connection_generation?: string | null
          error_code?: string | null
          google_email?: string | null
          last_sync_at?: string | null
          oauth_provider?: string | null
          org_id?: string | null
          secondary_calendar_id?: string | null
          status?: string | null
          user_id?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      guests_safe: {
        Row: {
          checkin_em: string | null
          checkout_em: string | null
          created_at: string | null
          cycle_year: number | null
          email: string | null
          hotel_nome: string | null
          id: string | null
          nome: string | null
          observacoes: string | null
          org_id: string | null
          prioridade: Database["public"]["Enums"]["priority_level"] | null
          telefone: string | null
          tipo: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          checkin_em?: string | null
          checkout_em?: string | null
          created_at?: string | null
          cycle_year?: number | null
          email?: never
          hotel_nome?: string | null
          id?: string | null
          nome?: string | null
          observacoes?: string | null
          org_id?: string | null
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          telefone?: never
          tipo?: string | null
          updated_at?: string | null
        }
        Update: {
          checkin_em?: string | null
          checkout_em?: string | null
          created_at?: string | null
          cycle_year?: number | null
          email?: never
          hotel_nome?: string | null
          id?: string | null
          nome?: string | null
          observacoes?: string | null
          org_id?: string | null
          prioridade?: Database["public"]["Enums"]["priority_level"] | null
          telefone?: never
          tipo?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members_safe: {
        Row: {
          avatar_color: string | null
          cargo: string | null
          commission_id: string | null
          created_at: string | null
          id: string | null
          is_active: boolean | null
          nome_exibicao: string | null
          org_id: string | null
          role: Database["public"]["Enums"]["org_role"] | null
          status: Database["public"]["Enums"]["member_status"] | null
          telefone: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_color?: string | null
          cargo?: string | null
          commission_id?: string | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          nome_exibicao?: string | null
          org_id?: string | null
          role?: Database["public"]["Enums"]["org_role"] | null
          status?: Database["public"]["Enums"]["member_status"] | null
          telefone?: never
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          avatar_color?: string | null
          cargo?: string | null
          commission_id?: string | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          nome_exibicao?: string | null
          org_id?: string | null
          role?: Database["public"]["Enums"]["org_role"] | null
          status?: Database["public"]["Enums"]["member_status"] | null
          telefone?: never
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_counterpart_balances: {
        Row: {
          confirmed_excess_quantity: number | null
          consumed_quantity: number | null
          contract_reference: string | null
          granted_quantity: number | null
          id: string | null
          org_id: string | null
          pending_quantity: number | null
          projected_excess_quantity: number | null
          remaining_quantity: number | null
          reserved_quantity: number | null
          space_id: string | null
          stakeholder_id: string | null
          unit_type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "venue_counterpart_agreements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_counterpart_space_fk"
            columns: ["org_id", "space_id"]
            isOneToOne: false
            referencedRelation: "venue_spaces"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholder_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "venue_counterpart_stakeholder_fk"
            columns: ["org_id", "stakeholder_id"]
            isOneToOne: false
            referencedRelation: "venue_stakeholders"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      venue_stakeholder_directory: {
        Row: {
          active: boolean | null
          active_from: string | null
          active_until: string | null
          contact_name: string | null
          contract_reference: string | null
          created_at: string | null
          document_identifier: string | null
          email: string | null
          id: string | null
          legal_name: string | null
          normalized_name: string | null
          notes: string | null
          org_id: string | null
          phone: string | null
          relationship_type: string | null
          sponsor_category: string | null
          trade_name: string | null
          updated_at: string | null
          version: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          active_from?: string | null
          active_until?: string | null
          contact_name?: string | null
          contract_reference?: never
          created_at?: string | null
          document_identifier?: never
          email?: never
          id?: string | null
          legal_name?: string | null
          normalized_name?: string | null
          notes?: never
          org_id?: string | null
          phone?: never
          relationship_type?: string | null
          sponsor_category?: string | null
          trade_name?: string | null
          updated_at?: string | null
          version?: number | null
        }
        Update: {
          active?: boolean | null
          active_from?: string | null
          active_until?: string | null
          contact_name?: string | null
          contract_reference?: never
          created_at?: string | null
          document_identifier?: never
          email?: never
          id?: string | null
          legal_name?: string | null
          normalized_name?: string | null
          notes?: never
          org_id?: string | null
          phone?: never
          relationship_type?: string | null
          sponsor_category?: string | null
          trade_name?: string | null
          updated_at?: string | null
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_stakeholders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _cancel_sale_order_items_core: {
        Args: {
          p_actor: string
          p_item_ids: string[]
          p_order_id: string
          p_reason: string
        }
        Returns: Json
      }
      _commercial_analytics_access: {
        Args: { p_project: string }
        Returns: undefined
      }
      _commercial_cent_matrix: {
        Args: { p_components: number[]; p_rows: number[] }
        Returns: {
          cents: number
          component_n: number
          row_n: number
        }[]
      }
      _commercial_sales_projection: {
        Args: { p_project: string }
        Returns: Json
      }
      _commercial_signature_rows: {
        Args: { p_project: string }
        Returns: {
          completed_at: string
          exclusion: string
          order_id: string
          reference: string
          registered_at: string
          seconds: number
        }[]
      }
      _cronograma_apply_event_commissions: {
        Args: { _event_id: string; _items: Json; _org_id: string }
        Returns: undefined
      }
      _cronograma_apply_event_responsibles: {
        Args: { _event_id: string; _items: Json; _org_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_actions: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_budget: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_commissions: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_guests: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_provisions: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_apply_subevent_responsibles: {
        Args: { _items: Json; _org_id: string; _subevent_id: string }
        Returns: undefined
      }
      _cronograma_log: {
        Args: {
          _action: string
          _entity_id: string
          _entity_type: string
          _event_id: string
          _next: Json
          _prev: Json
          _request_id: string
        }
        Returns: undefined
      }
      _cronograma_require_deleter: {
        Args: { _org_id: string }
        Returns: undefined
      }
      _cronograma_require_writer: {
        Args: { _org_id: string }
        Returns: undefined
      }
      _financial_collect_scenarios: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      _financial_scenario_build: {
        Args: { _basis: string; _edition_id: string; _org_id: string }
        Returns: Json
      }
      _financial_scenario_commercial: {
        Args: { project: string }
        Returns: {
          category: string
          changed_at: string
          fees: number
          issue: string
          origin_id: string
          principal: number
          source: string
          stage: string
        }[]
      }
      _financial_scenario_food_inventory: {
        Args: { project: string }
        Returns: Json
      }
      _financial_scenario_lots: {
        Args: { project: string }
        Returns: {
          category: string
          issue: string
          lot_id: string
        }[]
      }
      _financial_scenario_validate: { Args: { a: Json }; Returns: undefined }
      _relocate_signed_sale_modules: {
        Args: {
          p_expected_updated_at: string
          p_migration_version: string
          p_order_id: string
          p_reason: string
          p_replacements: Json
        }
        Returns: string
      }
      _revise_sale_order_items_core: {
        Args: {
          p_actor: string
          p_add_lot_ids: string[]
          p_expected_updated_at: string
          p_fee_admin: number
          p_fee_cleaning: number
          p_fee_ppci: number
          p_installment_count: number
          p_order_id: string
          p_reason: string
          p_remove_item_ids: string[]
        }
        Returns: Json
      }
      agenda_meeting_accept_segment: {
        Args: { p_provider_request_id: string; p_receipt_id: string }
        Returns: Json
      }
      agenda_meeting_actor_allowed: {
        Args: {
          p_action: string
          p_event_id: string
          p_org_id: string
          p_session_id?: string
          p_user_id: string
        }
        Returns: boolean
      }
      agenda_meeting_analysis_evidence: {
        Args: { p_segment_ids: Json; p_session_id: string }
        Returns: Json
      }
      agenda_meeting_audio_cleanup_candidates: {
        Args: { p_limit?: number }
        Returns: {
          receipt_id: string
          storage_path: string
        }[]
      }
      agenda_meeting_authorize: {
        Args: {
          p_action: string
          p_event_id: string
          p_org_id: string
          p_session_id?: string
        }
        Returns: boolean
      }
      agenda_meeting_capture_tombstone: {
        Args: {
          p_actor_user_id?: string
          p_deletion_scope: string
          p_session_id: string
        }
        Returns: undefined
      }
      agenda_meeting_claim_jobs: {
        Args: { p_batch_size?: number; p_lease_seconds?: number }
        Returns: {
          attempts: number
          available_at: string
          completed_at: string | null
          created_at: string
          dedupe_key: string
          event_id: string
          id: string
          kind: string
          last_error_code: string | null
          lease_expires_at: string | null
          lease_token: string | null
          max_attempts: number
          org_id: string
          provider_request_id: string | null
          receipt_id: string | null
          session_id: string
          status: string
          transcript_version_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agenda_meeting_processing_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      agenda_meeting_claim_jobs_v2: {
        Args: {
          p_batch_size?: number
          p_kinds?: string[]
          p_lease_seconds?: number
        }
        Returns: {
          attempts: number
          available_at: string
          completed_at: string | null
          created_at: string
          dedupe_key: string
          event_id: string
          id: string
          kind: string
          last_error_code: string | null
          lease_expires_at: string | null
          lease_token: string | null
          max_attempts: number
          org_id: string
          provider_request_id: string | null
          receipt_id: string | null
          session_id: string
          status: string
          transcript_version_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agenda_meeting_processing_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      agenda_meeting_complete_analysis_job: {
        Args: {
          p_job_id: string
          p_lease_token: string
          p_provider_response_id: string
          p_result: Json
          p_transcript_version_id: string
          p_usage?: Json
        }
        Returns: Json
      }
      agenda_meeting_complete_assemble_job: {
        Args: { p_job_id: string; p_lease_token: string }
        Returns: Json
      }
      agenda_meeting_complete_report_job: {
        Args: {
          p_job_id: string
          p_lease_token: string
          p_provider_response_id: string
          p_result: Json
          p_transcript_version_id: string
          p_usage?: Json
        }
        Returns: Json
      }
      agenda_meeting_complete_segment: {
        Args: {
          p_attempt_id: string
          p_callback_digest: string
          p_callback_token_hash: string
          p_confidence?: number
          p_duration_ms?: number
          p_provider_request_id: string
          p_transcript: string
          p_words?: Json
        }
        Returns: Json
      }
      agenda_meeting_complete_transcription_job: {
        Args: {
          p_job_id: string
          p_lease_token: string
          p_provider_model: string
          p_provider_request_id: string
          p_transcript: string
          p_usage?: Json
        }
        Returns: Json
      }
      agenda_meeting_control: {
        Args: {
          p_action: string
          p_actor_user_id: string
          p_event_id: string
          p_expected_version?: number
          p_mutation_id?: string
          p_org_id: string
          p_payload?: Json
          p_session_id?: string
        }
        Returns: Json
      }
      agenda_meeting_control_v3: {
        Args: {
          p_action: string
          p_actor_user_id: string
          p_event_id: string
          p_expected_version?: number
          p_mutation_id: string
          p_org_id: string
          p_payload?: Json
          p_session_id: string
        }
        Returns: Json
      }
      agenda_meeting_detail_json: {
        Args: { p_session_id: string }
        Returns: Json
      }
      agenda_meeting_detail_json_base: {
        Args: { p_session_id: string }
        Returns: Json
      }
      agenda_meeting_enqueue_job: {
        Args: {
          p_dedupe_key: string
          p_kind: string
          p_session_id: string
          p_transcript_version_id?: string
        }
        Returns: string
      }
      agenda_meeting_event_accessible: {
        Args: { p_event_id: string; p_org_id: string; p_user_id: string }
        Returns: boolean
      }
      agenda_meeting_event_permissions: {
        Args: { p_event_id: string; p_org_id: string }
        Returns: {
          can_delete: boolean
          can_edit_links: boolean
          can_operate: boolean
          can_read: boolean
        }[]
      }
      agenda_meeting_expire_stale_captures: {
        Args: { p_stale_seconds?: number }
        Returns: number
      }
      agenda_meeting_fail_job: {
        Args: {
          p_error_code: string
          p_job_id: string
          p_lease_token: string
          p_retry_after_seconds?: number
        }
        Returns: Json
      }
      agenda_meeting_fail_segment: {
        Args: {
          p_error_code: string
          p_receipt_id: string
          p_retry_after_ms?: number
          p_terminal: boolean
        }
        Returns: Json
      }
      agenda_meeting_fail_transcription_job: {
        Args: {
          p_error_code: string
          p_job_id: string
          p_lease_token: string
          p_pause_provider?: boolean
          p_provider_request_id?: string
          p_retry_after_seconds?: number
        }
        Returns: Json
      }
      agenda_meeting_has_explicit_capability: {
        Args: { p_capability: string; p_org_id: string; p_user_id: string }
        Returns: boolean
      }
      agenda_meeting_ingest_text_segment: {
        Args: {
          p_actor_user_id: string
          p_capture_end_ms: number
          p_capture_start_ms: number
          p_confidence?: number
          p_mutation_id: string
          p_segment_id: string
          p_sequence: number
          p_session_id: string
          p_transcript: string
        }
        Returns: Json
      }
      agenda_meeting_mark_audio_deleted: {
        Args: { p_receipt_ids: string[] }
        Returns: number
      }
      agenda_meeting_pause_provider: {
        Args: { p_minutes?: number; p_reason: string }
        Returns: undefined
      }
      agenda_meeting_prepare_segment: {
        Args: {
          p_actor_user_id: string
          p_byte_size: number
          p_callback_token_expires_at: string
          p_callback_token_hash: string
          p_capture_end_ms: number
          p_capture_start_ms: number
          p_mime_type: string
          p_mutation_id: string
          p_segment_id: string
          p_sequence: number
          p_session_id: string
          p_sha256: string
        }
        Returns: Json
      }
      agenda_meeting_recent_deleted_sessions: {
        Args: { p_since: string }
        Returns: {
          event_id: string
          org_id: string
          session_id: string
        }[]
      }
      agenda_meeting_refresh_sequence_state: {
        Args: { p_session_id: string }
        Returns: {
          active_duration_ms: number
          analysis_model: string
          analysis_provider: string
          analysis_reasoning_effort: string
          capture_state: string
          client_session_key: string
          closed_sequence: number | null
          completed_at: string | null
          consent_confirmed: boolean
          consent_confirmed_at: string | null
          consent_policy_version: string | null
          created_at: string
          deleted_at: string | null
          ended_at: string | null
          event_context: NonNullable<Json>
          event_id: string
          finalized_at: string | null
          heartbeat_at: string | null
          id: string
          language: string
          last_contiguous_sequence: number
          last_error_at: string | null
          last_error_code: string | null
          last_received_sequence: number
          missing_sequences: number[]
          org_id: string
          partial_analysis_confirmed: boolean
          paused_at: string | null
          pipeline: string
          processing_state: string
          started_at: string | null
          started_by: string
          stt_model: string
          stt_provider: string
          unresolved_sequences: number[]
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "agenda_meeting_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenda_meeting_register_artifact: {
        Args: {
          p_actor_user_id: string
          p_byte_size: number
          p_kind: string
          p_renderer_version: string
          p_session_id: string
          p_sha256: string
          p_source_hash: string
          p_source_version_id: string
          p_storage_path: string
        }
        Returns: Json
      }
      agenda_meeting_register_audio_segment: {
        Args: {
          p_actor_user_id: string
          p_byte_size: number
          p_capture_end_ms: number
          p_capture_start_ms: number
          p_client_stats?: Json
          p_mime_type: string
          p_mutation_id: string
          p_segment_id: string
          p_sequence: number
          p_session_id: string
          p_sha256: string
          p_storage_path: string
        }
        Returns: Json
      }
      agenda_meeting_runtime_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          audio_pipeline_enabled: boolean
          audio_retention_hours: number
          id: boolean
          max_active_duration_ms: number
          max_report_generations_per_session: number
          max_session_audio_bytes: number
          provider_pause_reason: string | null
          provider_paused_until: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "agenda_meeting_runtime_config"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenda_meeting_session_readable: {
        Args: {
          p_event_id: string
          p_org_id: string
          p_session_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      agenda_meeting_session_summary_json: {
        Args: { p_session_id: string }
        Returns: Json
      }
      agenda_meeting_session_summary_json_base: {
        Args: { p_session_id: string }
        Returns: Json
      }
      agenda_meeting_strip_text_overlap: {
        Args: { p_current: string; p_previous: string }
        Returns: string
      }
      agenda_meeting_visible_session_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      agenda_meeting_write_audit: {
        Args: {
          p_action: string
          p_actor_kind: string
          p_actor_user_id: string
          p_entity_id?: string
          p_entity_type: string
          p_metadata?: Json
          p_mutation_id?: string
          p_session_id: string
        }
        Returns: undefined
      }
      ai_workers_begin_turn: {
        Args: {
          _conversation_id?: string
          _message: string
          _org_id: string
          _request_id: string
          _worker_id: string
        }
        Returns: Json
      }
      ai_workers_can_access: { Args: { _org_id: string }; Returns: boolean }
      ai_workers_cancel_action: {
        Args: {
          _action_id: string
          _expected_revision: number
          _org_id: string
        }
        Returns: Json
      }
      ai_workers_confirm_action: {
        Args: {
          _action_id: string
          _expected_revision: number
          _org_id: string
        }
        Returns: Json
      }
      ai_workers_edit_action: {
        Args: {
          _action_id: string
          _expected_revision: number
          _input: Json
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      ai_workers_fail_turn: {
        Args: {
          _input_tokens?: number
          _model?: string
          _org_id: string
          _output_tokens?: number
          _request_id: string
        }
        Returns: undefined
      }
      ai_workers_finish_turn: {
        Args: {
          _citations: Json
          _content: string
          _input_tokens: number
          _model: string
          _org_id: string
          _output_tokens: number
          _request_id: string
          _tool_names?: string[]
          _usage_complete?: boolean
        }
        Returns: undefined
      }
      ai_workers_get_action: {
        Args: { _action_id: string; _org_id: string }
        Returns: Json
      }
      ai_workers_list_actions: {
        Args: { _conversation_id?: string; _org_id: string }
        Returns: Json
      }
      ai_workers_manual_action: {
        Args: {
          _action_id: string
          _expected_revision: number
          _manual_input: Json
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      ai_workers_member_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      ai_workers_propose_action: {
        Args: {
          _conversation_id: string
          _input: Json
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      ai_workers_read_history: {
        Args: {
          _before_sequence?: number
          _conversation_id: string
          _org_id: string
          _turn_limit?: number
        }
        Returns: {
          citations: NonNullable<Json>
          content: string
          conversation_id: string
          created_at: string
          id: string
          message_seq: number
          org_id: string
          request_id: string
          role: string
          state: string
          user_id: string
          worker_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ai_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ai_workers_redact_text: { Args: { _text: string }; Returns: string }
      ai_workers_visible_action_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      ai_workspace_assert_member: { Args: { _org_id: string }; Returns: string }
      ai_workspace_claim_due: {
        Args: { _org_id: string; _request_id: string }
        Returns: Json
      }
      ai_workspace_complete_run: {
        Args: {
          _alert_kind?: string
          _citations: Json
          _content: string
          _generation: number
          _org_id: string
          _run_id: string
          _tool_names: string[]
        }
        Returns: Json
      }
      ai_workspace_config_valid: { Args: { _config: Json }; Returns: boolean }
      ai_workspace_confirm_routine: {
        Args: {
          _expected_version: number
          _org_id: string
          _routine_id: string
        }
        Returns: Json
      }
      ai_workspace_finish_run: {
        Args: {
          _alert_kind?: string
          _failure_code?: string
          _generation: number
          _org_id: string
          _run_id: string
          _success: boolean
        }
        Returns: Json
      }
      ai_workspace_mark_alert_seen: {
        Args: { _alert_id: string; _org_id: string }
        Returns: Json
      }
      ai_workspace_memory_view: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["ai_memory"]["Row"],
            Database["public"]["Tables"]["ai_memory"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      ai_workspace_metadata_budget: {
        Args: { _actor: string }
        Returns: undefined
      }
      ai_workspace_next_schedule: {
        Args: { _after: string; _config: Json }
        Returns: string
      }
      ai_workspace_propose_routine: {
        Args: {
          _config: Json
          _conversation_id: string
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      ai_workspace_recipe_allowed: {
        Args: { _config: Json; _org_id: string }
        Returns: boolean
      }
      ai_workspace_routine_view: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["ai_routines"]["Row"],
            Database["public"]["Tables"]["ai_routines"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      ai_workspace_run_view: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["ai_routine_runs"]["Row"],
            Database["public"]["Tables"]["ai_routine_runs"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      ai_workspace_save_memory: {
        Args: {
          _content: string
          _enabled: boolean
          _expected_version: number
          _memory_id: string
          _org_id: string
          _request_id: string
          _worker_id: string
        }
        Returns: Json
      }
      ai_workspace_set_routine_state: {
        Args: {
          _expected_version: number
          _org_id: string
          _routine_id: string
          _state: string
        }
        Returns: Json
      }
      ai_workspace_snapshot: {
        Args: { _conversation_id?: string; _org_id: string }
        Returns: Json
      }
      ai_workspace_undo_routine: {
        Args: {
          _expected_version: number
          _org_id: string
          _routine_id: string
        }
        Returns: Json
      }
      ai_workspace_usage: {
        Args: { _from: string; _org_id: string; _to: string }
        Returns: Json
      }
      ai_workspace_validate_run: {
        Args: { _generation: number; _org_id: string; _run_id: string }
        Returns: Json
      }
      apply_exporural_reference_2026: {
        Args: {
          p_entities: Json
          p_lots: Json
          p_org_id: string
          p_source_revision: string
        }
        Returns: Json
      }
      apply_lot_price_rules_2028: {
        Args: { p_dry_run?: boolean; p_stage: string }
        Returns: Json
      }
      archive_sale_contract: {
        Args: {
          p_contract_id: string
          p_expected_version: number
          p_order_id: string
        }
        Returns: undefined
      }
      attach_cession_contract: {
        Args: {
          p_expected_version: number
          p_file_size: number
          p_id: string
          p_mime_type: string
          p_original_name: string
          p_storage_path: string
        }
        Returns: Json
      }
      attach_commercial_sale_logo: {
        Args: { p_order_id: string; p_path: string }
        Returns: boolean
      }
      attach_order_contract: {
        Args: {
          p_contract_id?: string
          p_contract_number?: string
          p_file_size: number
          p_lot_ids: string[]
          p_mime_type: string
          p_order_id: string
          p_original_name: string
          p_storage_path: string
        }
        Returns: Json
      }
      audit_check_rls_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          rls_enabled: boolean
          table_name: string
        }[]
      }
      audit_count_policies: {
        Args: Record<PropertyKey, never>
        Returns: {
          policy_count: number
          table_name: string
        }[]
      }
      bootstrap_commercial_map: {
        Args: {
          p_calibration: Json
          p_entities: Json
          p_layers: Json
          p_org_id: string
          p_project: Json
        }
        Returns: string
      }
      can_view_commercial_map: { Args: { _org_id: string }; Returns: boolean }
      cancel_sale_order_items:
        | {
            Args: {
              p_item_ids: string[]
              p_order_id: string
              p_reason?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_expected_updated_at: string
              p_item_ids: string[]
              p_order_id: string
              p_reason: string
            }
            Returns: Json
          }
      claim_google_sync_batch: {
        Args: { batch_size?: number }
        Returns: {
          attempts: number
          connection_generation: string | null
          created_at: string
          dedupe_key: string
          event_id: string | null
          id: string
          is_initial_backfill: boolean
          last_error: string | null
          next_attempt_at: string
          operation: string
          org_id: string
          payload_hash: string | null
          status: string
          subevent_id: string | null
          updated_at: string
          user_id: string
          venue_event_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "google_sync_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clear_lot_price_override: {
        Args: { p_lot_id: string; p_stage: string }
        Returns: Json
      }
      commercial_buyer_display_name: {
        Args: { p_legal: string; p_trade: string }
        Returns: string
      }
      commercial_contract_audit_action: {
        Args: { p_action: string }
        Returns: boolean
      }
      commercial_contract_versions_json: {
        Args: {
          p_contract: Omit<
            Database["public"]["Tables"]["lot_contracts"]["Row"],
            Database["public"]["Tables"]["lot_contracts"]["ComputedFields"]
          >
          p_lot_id?: string
        }
        Returns: Json
      }
      commercial_history_state: {
        Args: { p_contract_event: boolean; p_state: Json }
        Returns: Json
      }
      commercial_map_lot_buyers: {
        Args: { _project_id: string }
        Returns: {
          buyer_display_name: string
          is_conflict: boolean
          lot_id: string
          sale_status: string
        }[]
      }
      commercial_map_revision: {
        Args: { p_project_id: string }
        Returns: string
      }
      commercial_map_timeline: { Args: { p_project_id: string }; Returns: Json }
      commercial_package_is_component_order: {
        Args: { p_order_id: string }
        Returns: boolean
      }
      commercial_package_revision_in_progress: {
        Args: { p_id: string }
        Returns: boolean
      }
      commercial_pavilion_occupancy: {
        Args: { p_pavilion_id: string; p_project_id: string }
        Returns: Json
      }
      commercial_registered_contract_paths: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      commercial_renewal_history: {
        Args: { p_project_id: string }
        Returns: Json
      }
      commercial_sale_has_active_contract_coverage: {
        Args: {
          p_contract: Omit<
            Database["public"]["Tables"]["lot_contracts"]["Row"],
            Database["public"]["Tables"]["lot_contracts"]["ComputedFields"]
          >
          p_lot_ids: string[]
          p_order_id: string
          p_sale_id: string
        }
        Returns: boolean
      }
      commercial_sale_logos: { Args: { p_project_id: string }; Returns: Json }
      commercial_sale_revision_scope: {
        Args: { p_lot_id: string }
        Returns: string
      }
      commercial_sales_analytics_summary: {
        Args: { p_project_id: string; p_reference_date?: string }
        Returns: Json
      }
      commercial_sales_cashflow_month: {
        Args: {
          p_generation: string
          p_limit?: number
          p_month: string
          p_offset?: number
          p_project_id: string
        }
        Returns: Json
      }
      commercial_sales_signature_details: {
        Args: {
          p_generation: string
          p_limit?: number
          p_offset?: number
          p_project_id: string
        }
        Returns: Json
      }
      commercial_signed_food_point_sale: {
        Args: {
          p_lot: Omit<
            Database["public"]["Tables"]["commercial_lots"]["Row"],
            Database["public"]["Tables"]["commercial_lots"]["ComputedFields"]
          >
        }
        Returns: string
      }
      commission_leadership_user_ids: {
        Args: { _commission_id: string }
        Returns: {
          user_id: string
        }[]
      }
      commission_map_park_context: {
        Args: { p_segment_id: string }
        Returns: Json
      }
      complete_google_sync_task: {
        Args: {
          target_is_initial_backfill: boolean
          target_task_id: string
          target_user_id: string
        }
        Returns: boolean
      }
      confirm_sale_order_items:
        | { Args: { p_item_ids: string[]; p_order_id: string }; Returns: Json }
        | {
            Args: {
              p_expect_all_pending: boolean
              p_item_ids: string[]
              p_order_id: string
            }
            Returns: Json
          }
      contract_sale_at_upload: {
        Args: {
          p_document: Omit<
            Database["public"]["Tables"]["lot_contracts"]["Row"],
            Database["public"]["Tables"]["lot_contracts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      contract_signed_space_sale: {
        Args: {
          p_lot: Omit<
            Database["public"]["Tables"]["commercial_lots"]["Row"],
            Database["public"]["Tables"]["commercial_lots"]["ComputedFields"]
          >
        }
        Returns: string
      }
      create_commercial_lot: {
        Args: {
          p_area_validation_status: string
          p_asking_price: number
          p_block: string
          p_calibration_version: number
          p_classification: string
          p_depth_meters: number
          p_description: string
          p_display_name: string
          p_elevation: number
          p_extrusion_height: number
          p_fixed_total: number
          p_frontage_meters: number
          p_geometry: Json
          p_layer_id: string
          p_level_label: string
          p_lot_number: string
          p_minimum_price: number
          p_official_area_sqm: number
          p_parent_entity_id: string
          p_price_per_sqm: number
          p_pricing_mode: string
          p_project_id: string
          p_public_identifier: string
          p_reason: string
        }
        Returns: string
      }
      create_org_with_member: { Args: { org_nome: string }; Returns: string }
      cronograma_agenda_permissions: {
        Args: { _org_id: string }
        Returns: Json
      }
      cronograma_can_view_planning: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      cronograma_delete_event: {
        Args: {
          event_id: string
          event_org_id: string
          event_source_key: string
          expected_lock_version?: number
        }
        Returns: Json
      }
      cronograma_delete_subevent: {
        Args: { expected_lock_version?: number; subevent_id: string }
        Returns: Json
      }
      cronograma_event_planning_allowed: {
        Args: { _event_id: string }
        Returns: boolean
      }
      cronograma_event_related: {
        Args: { _event_id: string; _org_id: string; _user_id: string }
        Returns: boolean
      }
      cronograma_is_planning_sheet: {
        Args: { _sheet: string }
        Returns: boolean
      }
      cronograma_location_watcher: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      cronograma_managed_commission_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_member_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_planning_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_reorder_subevents: {
        Args: { event_id: string; ordered_ids: string[] }
        Returns: Json
      }
      cronograma_restaurant_alert: {
        Args: {
          _end_date: string
          _org_id: string
          _source_event_id?: string
          _start_date: string
        }
        Returns: {
          end_time: string
          event_date: string
          event_end_date: string
          start_time: string
          title: string
        }[]
      }
      cronograma_save_event: {
        Args: { expected_lock_version?: number; payload: Json }
        Returns: Json
      }
      cronograma_save_subevent: {
        Args: { expected_lock_version?: number; payload: Json }
        Returns: Json
      }
      cronograma_save_subevent_plan: { Args: { payload: Json }; Returns: Json }
      cronograma_scoped_event_visible: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      cronograma_set_event_origin: {
        Args: { _commission_id: string; _event_id: string }
        Returns: undefined
      }
      cronograma_unit_agenda: {
        Args: { _commission_id: string }
        Returns: {
          commission_slug: string
          description: string
          document_count: number
          end_date: string
          end_time: string
          event_time: string
          id: string
          location: string
          location_code: string
          lock_version: number
          origin_commission_id: string
          origin_source: string
          people: Json
          responsible_name: string
          source_key: string
          start_date: string
          start_time: string
          status: string
          title: string
          units: Json
        }[]
      }
      cronograma_unit_can_manage: {
        Args: { _commission_id: string; _user_id: string }
        Returns: boolean
      }
      cronograma_unit_event_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_unit_metrics: {
        Args: { _commission_id: string }
        Returns: {
          completed: number
          documents: number
          in_month: number
          total: number
          upcoming: number
        }[]
      }
      cronograma_visible_event_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_writable_event_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      cronograma_writer_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enqueue_event_assignment_notifications: {
        Args: {
          _event_id: string
          _org_id: string
          _source: string
          _user_ids: string[]
        }
        Returns: undefined
      }
      enqueue_google_sync: {
        Args: { _event_id: string; _operation: string }
        Returns: undefined
      }
      ensure_commission_map_segments: {
        Args: { _project_id: string }
        Returns: undefined
      }
      expire_commercial_reservations: {
        Args: { p_org_id: string }
        Returns: number
      }
      expire_commission_segment_reservations: {
        Args: { p_segment_id: string }
        Returns: number
      }
      export_commercial_sale_orders: {
        Args: {
          p_from?: string
          p_has_document?: boolean
          p_payment_method?: string
          p_project_id: string
          p_search?: string
          p_segment_slug?: string
          p_signature_selection?: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      fenasoja_ai_agenda: {
        Args: {
          _event?: string
          _filter: string
          _from: string
          _org: string
          _period?: string
          _until: string
        }
        Returns: Json
      }
      fenasoja_ai_audit: {
        Args: {
          _operation: string
          _org: string
          _outcome: string
          _resource?: string
          _turn: string
        }
        Returns: boolean
      }
      fenasoja_ai_commercial: {
        Args: { _day: string; _kind: string; _org: string }
        Returns: Json
      }
      fenasoja_ai_daily: {
        Args: {
          _attempt?: string
          _lease?: string
          _mode: string
          _org: string
          _theme?: string
          _variant?: number
        }
        Returns: Json
      }
      fenasoja_ai_daily_agenda: {
        Args: { _org: string; _since: string }
        Returns: Json
      }
      fenasoja_ai_daily_month: { Args: { _org: string }; Returns: Json }
      fenasoja_ai_daily_sales: { Args: { _org: string }; Returns: Json }
      fenasoja_ai_daily_tasks: {
        Args: { _commission: string; _org: string }
        Returns: Json
      }
      fenasoja_ai_event: {
        Args: {
          _input: Json
          _mode: string
          _org: string
          _request: string
          _revision: number
        }
        Returns: Json
      }
      fenasoja_ai_finance: {
        Args: { _day: string; _org: string; _year: number }
        Returns: Json
      }
      fenasoja_ai_gastro: {
        Args: { _commission: string; _day: string; _kind: string; _org: string }
        Returns: Json
      }
      fenasoja_ai_history: {
        Args: { _context?: Json; _query: string; _year?: number }
        Returns: Json
      }
      fenasoja_ai_map: {
        Args: {
          _filters: Json
          _lot: string
          _mode: string
          _org: string
          _segment: string
        }
        Returns: Json
      }
      fenasoja_ai_operations: {
        Args: {
          _commission: string
          _day: string
          _kind: string
          _org: string
          _year: number
        }
        Returns: Json
      }
      fenasoja_ai_people: {
        Args: { _org: string; _origin: string }
        Returns: Json
      }
      fenasoja_ai_scope: { Args: { _org: string }; Returns: Json }
      fenasoja_ai_store: {
        Args: { _commission: string; _org: string }
        Returns: Json
      }
      fenasoja_ai_unit_agenda: {
        Args: {
          _commission: string
          _event: string
          _from: string
          _org: string
          _period: string
          _until: string
        }
        Returns: Json
      }
      fenasoja_ai_venue: {
        Args: {
          _day: string
          _end: string
          _kind: string
          _org: string
          _space: string
          _start: string
        }
        Returns: Json
      }
      fenasoja_session_gate: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fenasoja_session_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      financial_accessible_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      financial_assert_plan_settlement: {
        Args: { _obligation: string }
        Returns: undefined
      }
      financial_assign_installments: {
        Args: {
          _allocation_id: string
          _details: Json
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      financial_audit: {
        Args: {
          _action: string
          _after: Json
          _before: Json
          _edition: string
          _entity: string
          _id: string
          _org: string
          _reason: string
        }
        Returns: undefined
      }
      financial_begin: {
        Args: {
          _key: string
          _operation: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      financial_budget_execution: {
        Args: { _edition_id: string; _org_id: string }
        Returns: Json
      }
      financial_can: {
        Args: { _capability: string; _org_id: string }
        Returns: boolean
      }
      financial_cents: { Args: { _field: string; _v: Json }; Returns: number }
      financial_create_reference: {
        Args: {
          _funding_type: string
          _kind: string
          _name: string
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      financial_date: { Args: { _field: string; _v: Json }; Returns: string }
      financial_edition_summary: {
        Args: { _edition_id: string; _org_id: string }
        Returns: Json
      }
      financial_expense_comparison: {
        Args: { _edition_id: string; _filters?: Json; _org_id: string }
        Returns: Json
      }
      financial_expense_detail: {
        Args: { _expense_id: string; _org_id: string }
        Returns: Json
      }
      financial_expense_filtered: {
        Args: { _edition_id: string; _f: Json; _org_id: string }
        Returns: {
          amount: number
          category_id: string | null
          committed_cents: number | null
          committed_on: string | null
          created_at: string
          created_by_user_id: string
          cycle_year: number
          description: string | null
          event_id: string | null
          expense_date: string
          financial_budget_line_id: string | null
          financial_cancel_reason: string | null
          financial_category_id: string | null
          financial_commission_id: string | null
          financial_due_date: string | null
          financial_edition_id: string | null
          financial_notes: string | null
          financial_status: string | null
          financial_updated_at: string | null
          financial_updated_by: string | null
          financial_version: number
          id: string
          member_user_id: string | null
          org_id: string
          origem_lancamento: string
          paid_by_name: string | null
          paid_by_user_id: string | null
          payee_name: string | null
          payee_reference_id: string | null
          payment_method: string | null
          pix_key: string | null
          pix_key_type: Database["public"]["Enums"]["pix_key_type"] | null
          planned_cents: number | null
          planned_on: string | null
          status: Database["public"]["Enums"]["expense_status"]
          title: string
          transport_id: string | null
          updated_at: string
          vehicle_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "expenses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      financial_expense_json: {
        Args: {
          _e: Omit<
            Database["public"]["Tables"]["expenses"]["Row"],
            Database["public"]["Tables"]["expenses"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      financial_expense_settled: {
        Args: { _expense_id: string }
        Returns: number
      }
      financial_export_entries: {
        Args: { _edition_id: string; _kind: string; _org_id: string }
        Returns: Json
      }
      financial_finish: {
        Args: {
          _key: string
          _operation: string
          _org_id: string
          _result: Json
        }
        Returns: Json
      }
      financial_link_scenario_revenue: {
        Args: {
          _category: string
          _edition_id: string
          _expected_version: number
          _org_id: string
          _origin_id: string
          _origin_kind: string
          _request_id: string
          _revenue_id: string
        }
        Returns: Json
      }
      financial_list_categories: {
        Args: { _domain?: string; _include_archived?: boolean; _org_id: string }
        Returns: Json
      }
      financial_list_expenses: {
        Args: {
          _edition_id: string
          _filters?: Json
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      financial_list_references: {
        Args: {
          _include_archived?: boolean
          _kind: string
          _org_id: string
          _query?: string
        }
        Returns: Json
      }
      financial_list_revenues: {
        Args: { _edition_id: string; _limit?: number; _offset?: number }
        Returns: Json
      }
      financial_normalize_name: { Args: { _name: string }; Returns: string }
      financial_payment_plan: {
        Args: {
          _edition_id: string
          _org_id: string
          _source_id: string
          _source_type: string
        }
        Returns: Json
      }
      financial_reconcile_obligation: {
        Args: { _actor: string; _obligation_id: string }
        Returns: undefined
      }
      financial_record_movement: {
        Args: {
          _allocations: Json
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      financial_record_movement_core_20261021: {
        Args: {
          _allocations: Json
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      financial_reference: {
        Args: { _id: string; _kind: string; _org: string; _previous: string }
        Returns: {
          active: boolean
          created_at: string
          created_by: string
          funding_type: string
          id: string
          kind: string
          name: string
          normalized_name: string | null
          org_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "financial_references"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      financial_reorder_categories: {
        Args: { _ordered_ids: string[]; _org_id: string; _request_id: string }
        Returns: Json
      }
      financial_require: {
        Args: { _capability: string; _org_id: string }
        Returns: string
      }
      financial_require_operational: {
        Args: { _edition_id: string; _org_id: string }
        Returns: undefined
      }
      financial_resolve_source: {
        Args: {
          _edition_id: string
          _org_id: string
          _source_id: string
          _source_type: string
        }
        Returns: Json
      }
      financial_reverse_movement: {
        Args: {
          _movement_id: string
          _occurred_on: string
          _org_id: string
          _reason: string
          _request_id: string
        }
        Returns: Json
      }
      financial_reverse_movement_core_20261021: {
        Args: {
          _movement_id: string
          _occurred_on: string
          _org_id: string
          _reason: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save: {
        Args: {
          _entity: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _reason?: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save_batch: {
        Args: {
          _edition_id: string
          _items: Json
          _kind: string
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save_category: {
        Args: {
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      financial_save_core_20261021: {
        Args: {
          _entity: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _reason?: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save_expense: {
        Args: {
          _expected_version: number
          _org_id: string
          _payload: Json
          _reason?: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save_expense_core_20261021: {
        Args: {
          _expected_version: number
          _org_id: string
          _payload: Json
          _reason?: string
          _request_id: string
        }
        Returns: Json
      }
      financial_save_payment_plan: {
        Args: {
          _edition: string
          _org: string
          _payload: Json
          _source: string
          _type: string
        }
        Returns: Json
      }
      financial_save_scenario:
        | {
            Args: {
              _assumptions: Json
              _edition_id: string
              _key: string
              _notes: string
              _org_id: string
              _request_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              _assumptions: Json
              _edition_id: string
              _expected_version: number
              _key: string
              _notes: string
              _org_id: string
              _request_id: string
            }
            Returns: Json
          }
      financial_scenario_overview: {
        Args: { _basis?: string; _edition_id: string; _org_id: string }
        Returns: Json
      }
      financial_scenario_revenue_sources: {
        Args: {
          _edition_id: string
          _offset?: number
          _org_id: string
          _unmapped_only?: boolean
        }
        Returns: Json
      }
      financial_schedule_summary: {
        Args: { _edition_id: string; _org_id: string }
        Returns: Json
      }
      financial_seed_expense_categories: {
        Args: { _org_id: string; _request_id: string }
        Returns: Json
      }
      financial_sync_source_obligation: {
        Args: {
          _active: boolean
          _actor: string
          _amount_cents: number
          _description: string
          _direction: string
          _due_date: string
          _edition_id: string
          _org_id: string
          _source_id: string
          _source_type: string
        }
        Returns: undefined
      }
      financial_transition_expense: {
        Args: {
          _expected_version: number
          _expense_id: string
          _org_id: string
          _payload: Json
          _reason: string
          _request_id: string
          _to: string
        }
        Returns: Json
      }
      financial_transition_expense_core_20261021: {
        Args: {
          _expected_version: number
          _expense_id: string
          _org_id: string
          _payload: Json
          _reason: string
          _request_id: string
          _to: string
        }
        Returns: Json
      }
      financial_update_reference: {
        Args: {
          _active: boolean
          _expected_version: number
          _id: string
          _name: string
          _org_id: string
          _request_id: string
        }
        Returns: Json
      }
      financial_validate_expense_links: {
        Args: {
          _category: string
          _commission: string
          _edition: string
          _line: string
          _old_category: string
          _org_id: string
        }
        Returns: undefined
      }
      financial_validate_extra: {
        Args: { _entity: string; _extra: Json; _org: string }
        Returns: Json
      }
      financial_write_installment_allocation: {
        Args: { _allocation: string; _details: Json; _org: string }
        Returns: undefined
      }
      format_cnpj_br: { Args: { p_cnpj14: string }; Returns: string }
      gastro_accessible_projects: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      gastro_assert_project: { Args: { p_project: string }; Returns: string }
      gastro_beverage_catalog: {
        Args: { p_limit?: number; p_offset?: number; p_project: string }
        Returns: Json
      }
      gastro_beverage_history: {
        Args: {
          p_destination: string
          p_from: string
          p_limit?: number
          p_offset?: number
          p_project: string
          p_to: string
        }
        Returns: Json
      }
      gastro_beverage_rollup: {
        Args: {
          p_as_of?: string
          p_from: string
          p_limit?: number
          p_offset?: number
          p_project: string
          p_to: string
        }
        Returns: Json
      }
      gastro_beverage_save: {
        Args: {
          p_input: Json
          p_kind: string
          p_project: string
          p_request: string
        }
        Returns: string
      }
      gastro_catalog: {
        Args: {
          p_day: string
          p_limit?: number
          p_offset?: number
          p_project: string
        }
        Returns: Json
      }
      gastro_catalog_activity: {
        Args: {
          p_from: string
          p_limit?: number
          p_lot?: string
          p_offset?: number
          p_project: string
          p_supplier?: string
          p_to: string
        }
        Returns: Json
      }
      gastro_catalog_changes: {
        Args: {
          p_from: string
          p_limit?: number
          p_offset?: number
          p_project: string
          p_to: string
        }
        Returns: Json
      }
      gastro_context: { Args: { p_org: string }; Returns: Json }
      gastro_fin_detail: {
        Args: {
          p_from: string
          p_lot: string
          p_operator: string
          p_project: string
          p_to: string
        }
        Returns: Json
      }
      gastro_fin_exchange_meter: {
        Args: { p_body: Json; p_project: string; p_request: string }
        Returns: string
      }
      gastro_fin_positions: {
        Args: {
          p_from: string
          p_lot?: string
          p_operator?: string
          p_project: string
          p_to: string
        }
        Returns: {
          point_total: Json
        }[]
      }
      gastro_fin_save: {
        Args: { p_body: Json; p_project: string; p_request: string }
        Returns: string
      }
      gastro_finance_page: {
        Args: {
          p_after?: number
          p_cut?: number
          p_from: string
          p_limit?: number
          p_project: string
          p_to: string
        }
        Returns: Json
      }
      gastro_finance_report: {
        Args: { p_from: string; p_project: string; p_to: string }
        Returns: Json
      }
      gastro_find_document: {
        Args: { p_document: string; p_project: string }
        Returns: Json
      }
      gastro_map_page: {
        Args: { p_limit?: number; p_offset?: number; p_project: string }
        Returns: Json
      }
      gastro_map_scene: { Args: { p_project: string }; Returns: Json }
      gastro_point_operator: {
        Args: { p_day: string; p_lot: string; p_project: string }
        Returns: {
          operator_id: string
          operator_name: string
          point_name: string
          structure_name: string
        }[]
      }
      gastro_save_catalog: {
        Args: {
          p_data: Json
          p_kind: string
          p_project: string
          p_request: string
        }
        Returns: Json
      }
      gastro_set_calendar: {
        Args: {
          p_end: string
          p_project: string
          p_start: string
          p_version: number
        }
        Returns: Json
      }
      get_commercial_contract_upload: {
        Args: { p_storage_path: string }
        Returns: Json
      }
      get_commercial_exhibitor_origins_municipality_detail: {
        Args: {
          p_ibge_code: string
          p_limit?: number
          p_offset?: number
          p_project_id: string
          p_search?: string
        }
        Returns: Json
      }
      get_commercial_exhibitor_origins_road_routes: {
        Args: { p_project_id: string }
        Returns: Json
      }
      get_commercial_exhibitor_origins_summary: {
        Args: { p_project_id: string }
        Returns: Json
      }
      get_commercial_package_revision_review: {
        Args: { p_order_id: string }
        Returns: Json
      }
      get_commercial_sale_attempt: {
        Args: {
          p_idempotency_key: string
          p_lot_ids: string[]
          p_project_id: string
          p_stage: string
        }
        Returns: Json
      }
      get_commercial_sale_order_detail: {
        Args: { p_order_id?: string; p_sale_id?: string }
        Returns: Json
      }
      get_commission_map_segment_inventory: {
        Args: { p_segment_id: string }
        Returns: {
          expected_entity_count: number
          expected_lot_count: number
          lineage_delta: number
        }[]
      }
      get_food_point_sale_snapshot: {
        Args: { p_lot_id: string }
        Returns: Json
      }
      get_lot_contract_history: { Args: { p_lot_id: string }; Returns: Json }
      get_sale_order_revisions: { Args: { p_order_id: string }; Returns: Json }
      get_user_org_ids: { Args: { _user_id: string }; Returns: string[] }
      get_user_org_role: {
        Args: { _org_id: string; _user_id: string }
        Returns: Database["public"]["Enums"]["org_role"]
      }
      google_sync_affected_users: {
        Args: { _event_id: string }
        Returns: {
          org_id: string
          user_id: string
        }[]
      }
      google_user_eligible_for_event: {
        Args: { _event_id: string; _org_id: string; _user_id: string }
        Returns: boolean
      }
      has_capability: {
        Args: { _capability: string; _org_id: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_scoped_cronograma_access: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      haversine_km: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }
        Returns: number
      }
      infra_command: {
        Args: {
          p_action: string
          p_context: string
          p_data: Json
          p_key: string
        }
        Returns: Json
      }
      infra_context: { Args: { p_org: string }; Returns: Json }
      infra_public: {
        Args: {
          p_action: string
          p_data: Json
          p_key: string
          p_secret: string
        }
        Returns: Json
      }
      infra_read: {
        Args: { p_context: string; p_filter?: Json; p_view: string }
        Returns: Json
      }
      invoke_agenda_meeting_worker: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      invoke_event_assignment_push: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      invoke_event_reminders: { Args: { p_mode: string }; Returns: number }
      invoke_google_sync_worker: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      is_org_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      kb_candidate_questions_v1: {
        Args: { _normalized: string }
        Returns: {
          entry_id: string
          id: string
          is_canonical: boolean
          kb: string
          kb_version: string
          question: string
          question_norm: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "kb_questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      kb_normalize: { Args: { _text: string }; Returns: string }
      kb_public_source_url: { Args: { _value: string }; Returns: boolean }
      kb_similarity_v1: {
        Args: { _left: string; _right: string }
        Returns: number
      }
      kb_unaccent_v1: { Args: { _text: string }; Returns: string }
      kb_valid_civil_date: { Args: { _value: string }; Returns: boolean }
      kb_valid_sources: {
        Args: { _sources: Json; _status: string }
        Returns: boolean
      }
      list_commercial_sale_orders: {
        Args: {
          p_from?: string
          p_has_document?: boolean
          p_limit?: number
          p_offset?: number
          p_payment_method?: string
          p_project_id: string
          p_search?: string
          p_segment_slug?: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      list_org_login_members: {
        Args: { _org_id: string }
        Returns: {
          cargo: string
          last_sign_in_at: string
          nome_exibicao: string
          role: string
          user_id: string
        }[]
      }
      lock_commercial_contract_upload: {
        Args: { p_storage_path: string }
        Returns: undefined
      }
      lock_food_point_order_contract: {
        Args: {
          p_contract_id: string
          p_expected_sale_id: string
          p_expected_version: number
          p_lot_id: string
        }
        Returns: {
          active_version: number
          cession_id: string | null
          contract_number: string | null
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          lot_id: string | null
          order_id: string | null
          sale_id: string | null
          scope: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lot_contracts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      map_accessible_segment_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_any_visible_lot_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_can_access_segment: {
        Args: { _segment_id: string }
        Returns: boolean
      }
      map_can_view_any_segment: {
        Args: { _project_id: string }
        Returns: boolean
      }
      map_capable_lot_ids: { Args: { _capability: string }; Returns: string[] }
      map_capable_org_ids: { Args: { _capability: string }; Returns: string[] }
      map_capable_project_ids: {
        Args: { _capability: string }
        Returns: string[]
      }
      map_entity_inherits_segment: {
        Args: { _entity_id: string; _segment_id: string }
        Returns: boolean
      }
      map_gastronomy_anchor_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_geometry_overlaps_sellable: {
        Args: {
          _excluded_entity_ids?: string[]
          _geometry: Json
          _project_id: string
        }
        Returns: boolean
      }
      map_has_explicit_capability: {
        Args: { _capability: string; _org_id: string }
        Returns: boolean
      }
      map_polygon_from_geojson: { Args: { _geometry: Json }; Returns: unknown }
      map_segment_baseline_count: {
        Args: { _boundary_data: Json; _key: string }
        Returns: number
      }
      map_segment_entities: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          project_id: string
        }[]
      }
      map_segment_is_complete: {
        Args: { _segment_id: string }
        Returns: boolean
      }
      map_segment_lineage_baseline: {
        Args: { _boundary_data: Json }
        Returns: string
      }
      map_segment_lineage_inventory_delta: {
        Args: { _segment_id: string }
        Returns: number
      }
      map_segment_lot_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_viewable_lot_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_viewable_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      map_viewable_project_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      merge_commercial_lots: {
        Args: {
          p_display_name: string
          p_geometry: Json
          p_public_identifier: string
          p_reason: string
          p_source_lot_ids: string[]
        }
        Returns: Json
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      normalize_validate_cnpj: { Args: { p_raw: string }; Returns: string }
      park_qr_current: { Args: Record<PropertyKey, never>; Returns: Json }
      park_qr_issue: { Args: { _previous?: string }; Returns: Json }
      park_weather_claim: { Args: { p_source: string }; Returns: Json }
      park_weather_finish: {
        Args: {
          p_modified: string
          p_next: string
          p_payload: Json
          p_source: string
          p_source_time: string
          p_status: string
          p_token: string
        }
        Returns: undefined
      }
      park_weather_read: {
        Args: { p_at?: string; p_view?: string }
        Returns: Json
      }
      president_map_detail: {
        Args: {
          p_lot_id: string
          p_org_id: string
          p_project_id: string
          p_slug: string
        }
        Returns: Json
      }
      president_map_inventory: {
        Args: {
          p_known_revision?: string
          p_org_id: string
          p_project_id: string
          p_slug: string
        }
        Returns: Json
      }
      president_map_park_context: {
        Args: {
          p_known_revision?: string
          p_org_id: string
          p_project_id: string
          p_slug: string
        }
        Returns: Json
      }
      president_map_scopes: { Args: { p_org_id: string }; Returns: Json }
      public_map_context: {
        Args: { _slug: string; _token: string }
        Returns: Json
      }
      public_map_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          slug: string
          token: string
        }[]
      }
      public_map_interest_summary: {
        Args: { _from?: string; _to?: string }
        Returns: Json
      }
      public_map_inventory: {
        Args: { _slug: string; _token: string }
        Returns: Json
      }
      public_map_link_rotate: { Args: { _slug: string }; Returns: Json }
      public_map_link_set_active: {
        Args: { _active: boolean; _slug: string }
        Returns: undefined
      }
      public_map_links_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_map_links_provision_permanent: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      public_map_lot: {
        Args: { _lot_id: string; _slug: string; _token: string }
        Returns: Json
      }
      public_map_lot_availability: {
        Args: { _status: string }
        Returns: string
      }
      public_map_require_manager: {
        Args: { _org_id: string }
        Returns: undefined
      }
      public_map_resolve_link: {
        Args: { _slug: string; _token: string }
        Returns: {
          created_at: string
          created_by: string | null
          display_name: string
          expires_at: string | null
          id: string
          is_active: boolean
          org_id: string
          project_id: string
          revoked_at: string | null
          scope_entity_ids: string[]
          scope_key: string | null
          scope_kind: string
          slug: string
          sort_order: number
          token: string | null
          token_hash: string | null
          token_version: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "public_map_links"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      public_map_sale_logos: {
        Args: { _slug: string; _token: string }
        Returns: Json
      }
      public_map_scope_entity_ids: {
        Args: { _link_id: string }
        Returns: {
          entity_id: string
        }[]
      }
      public_map_scope_revision: {
        Args: { _slug: string; _token: string }
        Returns: Json
      }
      public_map_track: {
        Args: {
          _duration_seconds?: number
          _event_id: string
          _event_type: string
          _lot_id?: string
          _metadata?: Json
          _page_view_id: string
          _session_id: string
          _slug: string
          _token: string
        }
        Returns: undefined
      }
      public_park_geometry: { Args: { _view?: string }; Returns: Json }
      public_park_inventory: {
        Args: { _lot?: string; _view?: string }
        Returns: Json
      }
      public_park_is_published: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      public_park_logo_object: {
        Args: { _lot: string; _view: string }
        Returns: string
      }
      public_park_lot: { Args: { _lot: string; _view: string }; Returns: Json }
      public_park_manifest: { Args: { _view?: string }; Returns: Json }
      public_park_marks: { Args: { _view?: string }; Returns: Json }
      public_park_qr_resolve: { Args: { _code: string }; Returns: string }
      public_park_track: {
        Args: { _event: string; _view: string }
        Returns: undefined
      }
      publish_commercial_map: {
        Args: { p_project_id: string; p_reason: string }
        Returns: number
      }
      publish_transport_location:
        | {
            Args: {
              _accuracy?: number
              _heading?: number
              _latitude: number
              _longitude: number
              _speed?: number
              _transport_id: string
            }
            Returns: undefined
          }
        | {
            Args: {
              _accuracy?: number
              _device_id?: string
              _heading?: number
              _latitude: number
              _longitude: number
              _speed?: number
              _transport_id: string
              _user_agent?: string
            }
            Returns: undefined
          }
      queue_google_sync_for_user: {
        Args: {
          _event_id: string
          _initial_backfill?: boolean
          _operation: string
          _org_id: string
          _payload_hash?: string
          _user_id: string
        }
        Returns: undefined
      }
      queue_google_venue_sync_for_user: {
        Args: {
          _operation: string
          _org_id: string
          _user_id: string
          _venue_event_id: string
        }
        Returns: undefined
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      reconcile_commission_map_lineage: {
        Args: { _project_id: string }
        Returns: undefined
      }
      reconcile_google_sync_event: {
        Args: { _event_id: string; _org_id: string }
        Returns: undefined
      }
      reconcile_google_sync_user: {
        Args: { _org_id: string; _user_id: string }
        Returns: undefined
      }
      register_commercial_sale: {
        Args: {
          p_buyer_name: string
          p_buyer_trade_name?: string
          p_contract_number: string
          p_document_number: string
          p_lot_id: string
          p_negotiated_value: number
          p_notes: string
          p_payment_status: string
          p_sale_date: string
          p_salesperson_name: string
        }
        Returns: string
      }
      register_commercial_sale_core: {
        Args: {
          p_buyer_name: string
          p_contract_number: string
          p_document_number: string
          p_lot_id: string
          p_negotiated_value: number
          p_notes: string
          p_payment_status: string
          p_sale_date: string
          p_salesperson_name: string
        }
        Returns: string
      }
      register_commercial_sale_order: {
        Args: {
          p_buyer_name: string
          p_buyer_trade_name?: string
          p_document_number: string
          p_email: string
          p_exhibitor_id?: string
          p_expected_total: number
          p_fee_admin?: number
          p_fee_cleaning_license?: number
          p_fee_ppci?: number
          p_first_due_date: string
          p_idempotency_key: string
          p_installment_count: number
          p_installments: Json
          p_lot_ids: string[]
          p_notes: string
          p_payment_method: string
          p_payment_type: string
          p_phone: string
          p_stage: string
        }
        Returns: string
      }
      register_commercial_sale_order_checked: {
        Args: {
          p_buyer_name: string
          p_buyer_trade_name: string
          p_document_number: string
          p_email: string
          p_exhibitor_id: string
          p_expected_prices: Json
          p_expected_total: number
          p_fee_admin: number
          p_fee_cleaning_license: number
          p_fee_ppci: number
          p_first_due_date: string
          p_idempotency_key: string
          p_installment_count: number
          p_installments: Json
          p_lot_ids: string[]
          p_notes: string
          p_operator_id: string
          p_payment_method: string
          p_payment_type: string
          p_phone: string
          p_project_id: string
          p_stage: string
        }
        Returns: string
      }
      register_commercial_sale_order_core: {
        Args: {
          p_buyer_name: string
          p_document_number: string
          p_email: string
          p_exhibitor_id?: string
          p_expected_total: number
          p_fee_admin?: number
          p_fee_cleaning_license?: number
          p_fee_ppci?: number
          p_first_due_date: string
          p_idempotency_key: string
          p_installment_count: number
          p_installments: Json
          p_lot_ids: string[]
          p_notes: string
          p_payment_method: string
          p_payment_type: string
          p_phone: string
          p_stage: string
        }
        Returns: string
      }
      register_fair_space_cession: {
        Args: {
          p_id: string
          p_lots: string[]
          p_project: string
          p_purpose: string
        }
        Returns: string
      }
      register_lot_contract_version:
        | {
            Args: {
              p_contract_number: string
              p_file_size: number
              p_lot_id: string
              p_mime_type: string
              p_original_name: string
              p_storage_path: string
            }
            Returns: string
          }
        | {
            Args: {
              p_contract_number: string
              p_expected_sale_id: string
              p_file_size: number
              p_lot_id: string
              p_mime_type: string
              p_original_name: string
              p_storage_path: string
            }
            Returns: string
          }
        | {
            Args: {
              p_contract_id: string
              p_contract_number: string
              p_expected_sale_id: string
              p_expected_version: number
              p_file_size: number
              p_lot_id: string
              p_mime_type: string
              p_original_name: string
              p_storage_path: string
            }
            Returns: string
          }
      register_space_cession: {
        Args: {
          p_beneficiary: string
          p_exhibitor: string
          p_id: string
          p_lots: string[]
          p_project: string
          p_purpose: string
        }
        Returns: string
      }
      replace_lot_order_contract: {
        Args: {
          p_contract_id: string
          p_contract_number?: string
          p_expected_sale_id: string
          p_expected_version: number
          p_file_size: number
          p_lot_id: string
          p_mime_type: string
          p_original_name: string
          p_storage_path: string
        }
        Returns: Json
      }
      reserve_commercial_lot: {
        Args: {
          p_company_name: string
          p_contact_name: string
          p_document_number: string
          p_email: string
          p_expires_at: string
          p_lot_id: string
          p_notes: string
          p_phone: string
        }
        Returns: string
      }
      reset_transport_tracking: {
        Args: { _transport_id: string }
        Returns: undefined
      }
      resolve_commercial_origins_project: {
        Args: { p_org_id?: string }
        Returns: Json
      }
      resolve_commission_map_segment_slug: {
        Args: { _metadata: Json; _public_identifier: string }
        Returns: string
      }
      resolve_commission_map_segment_slug_v2: {
        Args: { _metadata: Json; _public_identifier: string }
        Returns: string
      }
      revise_sale_order_items:
        | {
            Args: {
              p_add_lot_ids?: string[]
              p_expected_updated_at?: string
              p_fee_admin?: number
              p_fee_cleaning?: number
              p_fee_ppci?: number
              p_installment_count?: number
              p_order_id: string
              p_reason?: string
              p_remove_item_ids?: string[]
            }
            Returns: Json
          }
        | {
            Args: {
              p_expected_updated_at: string
              p_file_size: number
              p_installments: Json
              p_mime_type: string
              p_order_id: string
              p_original_name: string
              p_reconciliation_checked: boolean
              p_storage_path: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_expected_updated_at: string
              p_order_id: string
              p_reason: string
              p_replacements: Json
            }
            Returns: string
          }
      rollback_exporural_reference_2026: {
        Args: { p_org_id: string; p_reason: string; p_snapshot_id: string }
        Returns: Json
      }
      save_map_calibration: {
        Args: {
          p_image_offset_x: number
          p_image_offset_y: number
          p_image_rotation_degrees: number
          p_image_scale_x: number
          p_image_scale_y: number
          p_is_locked: boolean
          p_known_distance_meters: number
          p_map_units_per_meter: number
          p_opacity: number
          p_point_a: Json
          p_point_b: Json
          p_project_id: string
          p_reason: string
          p_reference_image_path: string
          p_status: string
        }
        Returns: number
      }
      save_map_geometry: {
        Args: {
          p_change_reason: string
          p_elevation: number
          p_expected_version: number
          p_extrusion_height: number
          p_geometry: Json
          p_geometry_id: string
          p_rotation: number
        }
        Returns: number
      }
      set_lot_price_override: {
        Args: { p_lot_id: string; p_stage: string; p_total: number }
        Returns: Json
      }
      set_map_entity_verification: {
        Args: { p_entity_id: string; p_reason: string; p_status: string }
        Returns: string
      }
      set_map_layer_lock: {
        Args: { p_is_locked: boolean; p_layer_id: string; p_reason: string }
        Returns: boolean
      }
      set_transport_guests: {
        Args: { _guest_ids: string[]; _org_id: string; _transport_id: string }
        Returns: undefined
      }
      sign_cession_contract: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      soja_store_access: {
        Args: { _commission_id: string; _org_id: string }
        Returns: Json
      }
      soja_store_adjust_cash: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_cancel_transfer: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_cash_movements: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
          _session_id: string
        }
        Returns: Json
      }
      soja_store_cash_sessions: {
        Args: { _commission_id: string; _org_id: string }
        Returns: Json
      }
      soja_store_catalog: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
          _search?: string
          _status?: string
        }
        Returns: Json
      }
      soja_store_close_cash: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_create_purchase: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_create_sale: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_create_transfer: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_current_dashboard: {
        Args: {
          _commission_id: string
          _end?: string
          _location_id?: string
          _org_id: string
          _start?: string
        }
        Returns: Json
      }
      soja_store_customer: {
        Args: { _commission_id: string; _customer_id: string; _org_id: string }
        Returns: Json
      }
      soja_store_customer_sales: {
        Args: {
          _commission_id: string
          _customer_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_customers: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
          _search?: string
        }
        Returns: Json
      }
      soja_store_dashboard: {
        Args: { _commission_id: string; _org_id: string }
        Returns: Json
      }
      soja_store_dispatch_transfer: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_finance_entries: {
        Args: {
          _commission_id: string
          _kind?: string
          _limit?: number
          _offset?: number
          _org_id: string
          _status?: string
          _year: number
        }
        Returns: Json
      }
      soja_store_finance_purchase_options: {
        Args: {
          _commission_id: string
          _limit?: number
          _org_id: string
          _search?: string
          _year: number
        }
        Returns: Json
      }
      soja_store_finance_settlements: {
        Args: {
          _commission_id: string
          _limit?: number
          _obligation_id: string
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_finance_summary: {
        Args: { _commission_id: string; _org_id: string; _year: number }
        Returns: Json
      }
      soja_store_finish_sale: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_import_batches: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_import_preview: {
        Args: {
          _batch_id: string
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_inventory_options: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _org_id: string
          _search?: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_inventory_position: {
        Args: {
          _commission_id: string
          _location_id: string
          _org_id: string
          _variant_id: string
        }
        Returns: Json
      }
      soja_store_issue_destinations: {
        Args: {
          _commission_id: string
          _limit?: number
          _org_id: string
          _search?: string
        }
        Returns: Json
      }
      soja_store_locations: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_open_cash: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_pos_config: {
        Args: { _commission_id: string; _org_id: string }
        Returns: Json
      }
      soja_store_product: {
        Args: { _commission_id: string; _org_id: string; _product_id: string }
        Returns: Json
      }
      soja_store_product_suppliers: {
        Args: { _commission_id: string; _org_id: string; _product_id: string }
        Returns: Json
      }
      soja_store_purchase: {
        Args: { _commission_id: string; _org_id: string; _purchase_id: string }
        Returns: Json
      }
      soja_store_purchase_need_orders: {
        Args: {
          _commission_id: string
          _need_id: string
          _org_id: string
          _search?: string
        }
        Returns: Json
      }
      soja_store_purchase_needs: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_purchase_options: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _org_id: string
          _search?: string
          _supplier_id?: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_purchases: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _offset?: number
          _org_id: string
          _status?: string
          _supplier_id?: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_purchases_filtered: {
        Args: {
          _commission_id: string
          _end?: string
          _limit?: number
          _location_id?: string
          _offset?: number
          _org_id: string
          _start?: string
          _status?: string
          _supplier_id?: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_receive_purchase: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_receive_transfer: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_recognize_obligation: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_record_inventory: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_record_sale_fiscal: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_register_institutional_issue: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_request_status: {
        Args: { _commission_id: string; _org_id: string; _request_id: string }
        Returns: Json
      }
      soja_store_return_sale: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_reverse_settlement: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_review_import_batch: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_review_import_line: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_sale: {
        Args: { _commission_id: string; _org_id: string; _sale_id: string }
        Returns: Json
      }
      soja_store_sale_customers: {
        Args: {
          _commission_id: string
          _limit?: number
          _org_id: string
          _search?: string
        }
        Returns: Json
      }
      soja_store_sale_options: {
        Args: {
          _commission_id: string
          _location_id: string
          _org_id: string
          _search?: string
        }
        Returns: Json
      }
      soja_store_sale_prices: {
        Args: { _commission_id: string; _org_id: string; _variant_id: string }
        Returns: Json
      }
      soja_store_sales: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_sales_filtered: {
        Args: {
          _commission_id: string
          _confirmed?: boolean
          _end?: string
          _limit?: number
          _location_id?: string
          _offset?: number
          _org_id: string
          _start?: string
        }
        Returns: Json
      }
      soja_store_save_budget: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_customer: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_interest: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_location: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_pos_rule: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_product: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_product_supplier: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_sale_price: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_supplier: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_save_team_record: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_settle_obligation: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_stage_import: {
        Args: {
          _commission_id: string
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      soja_store_stock: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _offset?: number
          _org_id: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_stock_movements: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _offset?: number
          _org_id: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_stock_options: {
        Args: {
          _commission_id: string
          _limit?: number
          _location_id?: string
          _org_id: string
          _search?: string
          _variant_id?: string
        }
        Returns: Json
      }
      soja_store_suppliers: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_team: {
        Args: {
          _commission_id: string
          _kind?: string
          _limit?: number
          _offset?: number
          _org_id: string
        }
        Returns: Json
      }
      soja_store_transfer: {
        Args: { _commission_id: string; _org_id: string; _transfer_id: string }
        Returns: Json
      }
      soja_store_transfers: {
        Args: {
          _commission_id: string
          _limit?: number
          _offset?: number
          _org_id: string
          _status?: string
        }
        Returns: Json
      }
      soja_store_write_purchase_need: {
        Args: {
          _commission_id: string
          _expected_version: number
          _org_id: string
          _payload: Json
          _request_id: string
        }
        Returns: Json
      }
      space_cession_detail: { Args: { p_id: string }; Returns: Json }
      split_commercial_lot: {
        Args: {
          p_first_geometry: Json
          p_first_identifier: string
          p_first_name: string
          p_reason: string
          p_second_geometry: Json
          p_second_identifier: string
          p_second_name: string
          p_source_lot_id: string
        }
        Returns: Json
      }
      start_commercial_negotiation: {
        Args: {
          p_company_name: string
          p_contact_name: string
          p_document_number: string
          p_lot_id: string
          p_notes: string
          p_proposed_value: number
        }
        Returns: string
      }
      submit_public_mobility_form: {
        Args: {
          _members?: Json
          _needs_electric_car?: boolean
          _needs_scooter?: boolean
          _operational_responsible_email?: string
          _operational_responsible_name?: string
          _operational_responsible_phone?: string
          _token_hash: string
        }
        Returns: string
      }
      sync_commercial_map_reference_2026: {
        Args: {
          p_calibration: Json
          p_entities: Json
          p_layers: Json
          p_lots: Json
          p_org_id: string
          p_project: Json
        }
        Returns: string
      }
      sync_internal_mobility_form: {
        Args: { _form_id: string }
        Returns: undefined
      }
      sync_official_units_2028: { Args: { _org_id: string }; Returns: Json }
      sync_public_mobility_form: {
        Args: { _form_id: string }
        Returns: undefined
      }
      team_access_requests: { Args: { _org_id: string }; Returns: Json }
      team_admin_contacts: { Args: { _commission_id: string }; Returns: Json }
      team_avatar_commit: {
        Args: {
          _actor_id: string
          _commission_id: string
          _expected_version: number
          _path: string
          _person_id: string
          _request_id: string
        }
        Returns: Json
      }
      team_avatar_forget: { Args: { _paths: string[] }; Returns: undefined }
      team_avatar_orphans: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      team_avatar_prepare: {
        Args: {
          _commission_id: string
          _expected_version: number
          _person_id: string
          _request_id: string
        }
        Returns: Json
      }
      team_deactivate_volunteer: {
        Args: {
          _commission_id: string
          _expected_version: number
          _person_id: string
        }
        Returns: undefined
      }
      team_link_existing_person: {
        Args: { _commission_id: string; _email: string; _person_id: string }
        Returns: undefined
      }
      team_manageable_commission_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      team_reconciliation_requests: { Args: { _org_id: string }; Returns: Json }
      team_request_access: {
        Args: { _commission_id: string; _person_id: string }
        Returns: Json
      }
      team_resolve_reconciliation: {
        Args: { _person_id: string; _request_id: string }
        Returns: undefined
      }
      team_save_volunteer: {
        Args: {
          _commission_id: string
          _email: string
          _expected_version?: number
          _name: string
          _person_id?: string
          _request_id: string
        }
        Returns: Json
      }
      team_update_access_request: {
        Args: { _expected_state: string; _request_id: string; _state: string }
        Returns: undefined
      }
      team_visible_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      update_commercial_contract_metadata: {
        Args: {
          p_contract_id: string
          p_contract_number: string
          p_expected_sale_id?: string
          p_expected_version: number
          p_lot_id?: string
        }
        Returns: Json
      }
      update_commercial_lot: {
        Args: {
          p_expected_updated_at: string
          p_lot_id: string
          p_patch: Json
          p_reason: string
        }
        Returns: string
      }
      update_sale_exhibitor_identity: {
        Args: {
          p_buyer_name: string
          p_buyer_trade_name: string
          p_document: string
          p_email: string
          p_expected_buyer_name: string
          p_expected_status: string
          p_lot_sale_id: string
          p_phone: string
          p_request_id?: string
          p_update_exhibitor?: boolean
        }
        Returns: Json
      }
      upsert_commercial_exhibitor: {
        Args: {
          p_document: string
          p_email: string
          p_name: string
          p_phone: string
          p_project_id: string
          p_trade_name?: string
        }
        Returns: string
      }
      upsert_commercial_exhibitor_core: {
        Args: {
          p_document: string
          p_email: string
          p_name: string
          p_phone: string
          p_project_id: string
        }
        Returns: string
      }
      validate_commercial_map_segments: {
        Args: { _project_id: string }
        Returns: Json
      }
      venue_assert_capability: {
        Args: { _capability: string; _org_id: string }
        Returns: string
      }
      venue_begin_mutation: {
        Args: {
          _idempotency_key: string
          _operation: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_calculate_usage_quantity: {
        Args: {
          _audience: number
          _end_at: string
          _explicit_quantity: number
          _start_at: string
          _unit_type: string
        }
        Returns: number
      }
      venue_can_delete_orphan_storage_object: {
        Args: { _object_name: string }
        Returns: boolean
      }
      venue_can_view_event: {
        Args: { _event_id: string; _org_id: string }
        Returns: boolean
      }
      venue_check_availability: {
        Args: {
          _audience?: number
          _event_end_at?: string
          _event_start_at?: string
          _event_type?: string
          _exclude_event_id?: string
          _org_id: string
          _setup_start_at: string
          _space_ids: string[]
          _teardown_end_at: string
        }
        Returns: {
          conflict_id: string
          conflict_kind: string
          detail: string
          ends_at: string
          evidence_token: string
          space_id: string
          starts_at: string
          title: string
        }[]
      }
      venue_clear_usage_excess_approval: {
        Args: { _reason: string; _request_id: string; _usage_id: string }
        Returns: undefined
      }
      venue_delete_event: {
        Args: {
          _event_id: string
          _expected_version?: number
          _reason?: string
        }
        Returns: Json
      }
      venue_delete_event_note: { Args: { p_note_id: string }; Returns: boolean }
      venue_event_scopes: { Args: { _event_id: string }; Returns: string[] }
      venue_finish_mutation: {
        Args: {
          _idempotency_key: string
          _operation: string
          _org_id: string
          _result: Json
        }
        Returns: Json
      }
      venue_get_audit_history: {
        Args: {
          _before?: string
          _before_id?: string
          _event_id?: string
          _limit?: number
          _org_id: string
        }
        Returns: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_user_id: string
          after_data: Json
          before_data: Json
          created_at: string
          entity: string
          entity_id: string
          id: string
          org_id: string
        }[]
      }
      venue_get_permissions: { Args: { _org_id: string }; Returns: Json }
      venue_has_capability: {
        Args: { _capability: string; _org_id: string }
        Returns: boolean
      }
      venue_log_audit: {
        Args: {
          _action: Database["public"]["Enums"]["audit_action"]
          _after: Json
          _before: Json
          _entity: string
          _entity_id: string
          _org_id: string
          _reason: string
          _request_id: string
          _venue_action: string
        }
        Returns: undefined
      }
      venue_normalize_name: { Args: { value: string }; Returns: string }
      venue_notification_candidates: {
        Args: { _org_id: string }
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      venue_notification_enqueue_immediate: {
        Args: { _actor: string; _event_id: string; _kind: string }
        Returns: undefined
      }
      venue_notification_recipients: {
        Args: { _event_id: string }
        Returns: {
          google_enabled: boolean
          push_enabled: boolean
          reason: string
          user_id: string
        }[]
      }
      venue_notification_reconcile_event: {
        Args: { _event_id: string; _org_id: string }
        Returns: undefined
      }
      venue_notification_user_has_access: {
        Args: { _full?: boolean; _org_id: string; _user_id: string }
        Returns: boolean
      }
      venue_recalculate_agreement_excess: {
        Args: { _agreement_id: string; _reason: string; _request_id: string }
        Returns: undefined
      }
      venue_redact_document_snapshot: {
        Args: { _snapshot: Json }
        Returns: Json
      }
      venue_redact_stakeholder_snapshot: {
        Args: { _snapshot: Json }
        Returns: Json
      }
      venue_refresh_occupancies: {
        Args: { _event_id: string }
        Returns: undefined
      }
      venue_register_document: {
        Args: {
          _event_id: string
          _idempotency_key: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_save_event: {
        Args: {
          _event_id: string
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_save_event_agenda: {
        Args: { _event_id: string; _org_id: string; _payload: Json }
        Returns: Json
      }
      venue_save_event_note: {
        Args: { p_body: string; p_event_id: string; p_note_id?: string }
        Returns: {
          author_user_id: string
          body: string
          created_at: string
          deleted_at: string | null
          event_id: string
          id: string
          org_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "venue_event_notes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      venue_seed_org_defaults: { Args: { _org_id: string }; Returns: undefined }
      venue_sync_event_counterpart: {
        Args: { _event_id: string; _reason: string; _request_id: string }
        Returns: undefined
      }
      venue_transition_event: {
        Args: {
          _event_id: string
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload?: Json
          _reason: string
          _transition: string
        }
        Returns: Json
      }
      venue_update_checklist_item: {
        Args: {
          _expected_version: number
          _idempotency_key: string
          _item_id: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_update_resource: {
        Args: {
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
          _resource_id: string
        }
        Returns: Json
      }
      venue_upsert_agreement: {
        Args: {
          _agreement_id: string
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_upsert_space: {
        Args: {
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
          _space_id: string
        }
        Returns: Json
      }
      venue_upsert_space_block: {
        Args: {
          _block_id: string
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
        }
        Returns: Json
      }
      venue_upsert_stakeholder: {
        Args: {
          _expected_version: number
          _idempotency_key: string
          _org_id: string
          _payload: Json
          _stakeholder_id: string
        }
        Returns: Json
      }
      workers_agenda_commission_links: {
        Args: { _org_id: string }
        Returns: {
          commission_id: string
          event_id: string
          name: string
          slug: string
        }[]
      }
      workers_agenda_commission_ranking: {
        Args: {
          _from_date: string
          _limit?: number
          _org_id: string
          _to_date: string
        }
        Returns: Json
      }
      workers_agenda_event_scope: {
        Args: { _from_date: string; _org_id: string; _to_date: string }
        Returns: {
          created_by_user_id: string
          duration_minutes: number
          end_at: string
          end_date: string
          id: string
          responsible_user_id: string
          start_at: string
          start_date: string
          status: string
        }[]
      }
      workers_agenda_people_ranking: {
        Args: {
          _from_date: string
          _limit?: number
          _org_id: string
          _to_date: string
        }
        Returns: Json
      }
      workers_agenda_person_events: {
        Args: {
          _from_date: string
          _org_id: string
          _person_id: string
          _to_date: string
        }
        Returns: Json
      }
      workers_agenda_person_links: {
        Args: { _org_id: string }
        Returns: {
          event_id: string
          name_snapshot: string
          person_id: string
          responsible: boolean
        }[]
      }
      workers_agenda_personal_summary: {
        Args: {
          _from_date: string
          _org_id: string
          _relationship?: string
          _to_date: string
        }
        Returns: Json
      }
      workers_agenda_query: {
        Args: {
          _category?: string
          _commission_id?: string
          _cross_midnight?: boolean
          _cross_period?: boolean
          _from_date: string
          _group_by?: string
          _location?: string
          _missing_category?: boolean
          _missing_location?: boolean
          _missing_time?: boolean
          _org_id: string
          _priority?: string
          _relationship?: string
          _search?: string
          _start_in_period?: boolean
          _status?: string
          _to_date: string
          _weekday?: number
        }
        Returns: Json
      }
      workers_agenda_resolve_identity: {
        Args: { _kind: string; _org_id: string; _search: string }
        Returns: Json
      }
      workers_commercial_report_authorize: {
        Args: { p_project_id: string }
        Returns: Json
      }
      workers_commercial_report_claim: {
        Args: { _report_id?: string; _worker_token?: string }
        Returns: Json
      }
      workers_commercial_report_download: {
        Args: { _org_id: string; _report_id: string; _snapshot_id: string }
        Returns: Json
      }
      workers_commercial_report_expired_files: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          object_path: string
        }[]
      }
      workers_commercial_report_finish: {
        Args: {
          _file_size?: number
          _lease_token: string
          _object_path?: string
          _page_count?: number
          _report_id: string
          _sha256?: string
          _success: boolean
        }
        Returns: undefined
      }
      workers_commercial_report_prepare: {
        Args: { _org_id: string; _snapshot_id: string }
        Returns: Json
      }
      workers_commercial_report_purge: {
        Args: { _object_path?: string; _report_id: string }
        Returns: undefined
      }
      workers_commercial_report_snapshot: {
        Args: { _org_id: string; _snapshot_id: string }
        Returns: Json
      }
      workers_commercial_report_status: {
        Args: { _org_id: string; _report_id?: string; _snapshot_id: string }
        Returns: Json
      }
      workers_commercial_report_store: {
        Args: {
          _conversation_id: string
          _org_id: string
          _request_id: string
          _snapshot: Json
          _user_id: string
        }
        Returns: string
      }
      workers_interest_summary: {
        Args: { _from?: string; _org_id: string; _to?: string }
        Returns: Json
      }
      workers_log_kb_answer: {
        Args: {
          _entry_id: string
          _kb_version?: string
          _org_id: string
          _outcome: string
          _request_id: string
          _score: number
        }
        Returns: undefined
      }
      workers_map_commercial_report: {
        Args: { p_project_id: string; p_spec: Json }
        Returns: Json
      }
      workers_map_inventory_summary: {
        Args: {
          _block?: string
          _covered?: boolean
          _edition_year?: number
          _electricity?: boolean
          _group_by?: string
          _internet?: boolean
          _max_area?: number
          _min_area?: number
          _missing_area?: boolean
          _missing_number?: boolean
          _org_id: string
          _project_id?: string
          _status?: string
          _water?: boolean
        }
        Returns: Json
      }
      workers_map_sales_overview: {
        Args: {
          _edition_year?: number
          _from_date?: string
          _org_id: string
          _project_id?: string
          _to_date?: string
        }
        Returns: Json
      }
      workers_public_links_overview: {
        Args: { _org_id: string }
        Returns: Json
      }
      workers_require_read_scope: {
        Args: { _org_id: string }
        Returns: undefined
      }
      workers_search_kb: {
        Args: {
          _context?: Json
          _edition_year?: number
          _kb?: string
          _limit?: number
          _query: string
        }
        Returns: {
          answer: string
          area: string
          area_name: string
          as_of: string
          canonical_question: string
          context: Json
          dynamic_instructions: string
          edition_number: number
          edition_year: number
          entry_id: string
          kb: string
          kb_version: string
          kind: string
          matched_question: string
          public_notes: Json
          query_policy: Json
          score: number
          sources: Json
          status: string
        }[]
      }
      workers_validate_commercial_report_spec: {
        Args: { p_project_id: string; s: Json }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      assignment_status: "confirmado" | "pendente" | "cancelado"
      audit_action:
        | "create"
        | "update"
        | "delete"
        | "status_change"
        | "import"
        | "arrive_destination"
        | "start_return"
        | "complete_return"
      cart_action: "retirada" | "devolucao" | "mudanca_status" | "nota"
      cart_status: "disponivel" | "em_uso" | "manutencao" | "inativo"
      expense_status:
        | "rascunho"
        | "pendente_comprovante"
        | "pendente_validacao"
        | "aprovado"
        | "ressarcimento_solicitado"
        | "ressarcido"
        | "recusado"
        | "cancelado"
      extraction_status: "pendente" | "sucesso" | "falha" | "manual"
      member_status: "disponivel" | "em_deslocamento"
      mobility_authorization_type: "carro_eletrico" | "patinete"
      org_role: "admin" | "gestor" | "operador" | "leitura"
      pix_key_type: "cpf" | "telefone" | "email" | "aleatoria"
      priority_level: "baixa" | "media" | "alta" | "urgente"
      reimbursement_status: "pendente" | "aprovado" | "pago" | "recusado"
      schedule_status: "rascunho" | "ativa" | "encerrada"
      task_recurrence: "nenhuma" | "diaria" | "semanal" | "mensal"
      task_status_enum: "pendente" | "concluida"
      transport_status:
        | "pendente"
        | "em_andamento"
        | "concluido"
        | "cancelado"
        | "chegou_destino"
        | "em_retorno"
      vehicle_status: "disponivel" | "em_uso" | "manutencao" | "inativo"
      weather_risk_level: "favoravel" | "atencao" | "alerta" | "critico"
      weather_source: "google_weather_api"
      weather_sync_status:
        | "pendente"
        | "em_andamento"
        | "sucesso"
        | "erro"
        | "parcial"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      assignment_status: ["confirmado", "pendente", "cancelado"],
      audit_action: [
        "create",
        "update",
        "delete",
        "status_change",
        "import",
        "arrive_destination",
        "start_return",
        "complete_return",
      ],
      cart_action: ["retirada", "devolucao", "mudanca_status", "nota"],
      cart_status: ["disponivel", "em_uso", "manutencao", "inativo"],
      expense_status: [
        "rascunho",
        "pendente_comprovante",
        "pendente_validacao",
        "aprovado",
        "ressarcimento_solicitado",
        "ressarcido",
        "recusado",
        "cancelado",
      ],
      extraction_status: ["pendente", "sucesso", "falha", "manual"],
      member_status: ["disponivel", "em_deslocamento"],
      mobility_authorization_type: ["carro_eletrico", "patinete"],
      org_role: ["admin", "gestor", "operador", "leitura"],
      pix_key_type: ["cpf", "telefone", "email", "aleatoria"],
      priority_level: ["baixa", "media", "alta", "urgente"],
      reimbursement_status: ["pendente", "aprovado", "pago", "recusado"],
      schedule_status: ["rascunho", "ativa", "encerrada"],
      task_recurrence: ["nenhuma", "diaria", "semanal", "mensal"],
      task_status_enum: ["pendente", "concluida"],
      transport_status: [
        "pendente",
        "em_andamento",
        "concluido",
        "cancelado",
        "chegou_destino",
        "em_retorno",
      ],
      vehicle_status: ["disponivel", "em_uso", "manutencao", "inativo"],
      weather_risk_level: ["favoravel", "atencao", "alerta", "critico"],
      weather_source: ["google_weather_api"],
      weather_sync_status: [
        "pendente",
        "em_andamento",
        "sucesso",
        "erro",
        "parcial",
      ],
    },
  },
} as const
