
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_settings": {
                  Row: { "key": string,"updated_at": string,"value": NonNullable<Json> }
                  ComputedFields: never
                  Insert: { "key": string,"updated_at"?: string,"value": NonNullable<Json> }
                  Update: { "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json> }
                  Relationships: []
                },"automation_hooks": {
                  Row: { "enabled": boolean,"fn": string,"last_error": string | null,"last_ok": boolean | null,"last_run_at": string | null,"name": string,"sort_order": number }
                  ComputedFields: never
                  Insert: { "enabled"?: boolean,"fn": string,"last_error"?: string | null,"last_ok"?: boolean | null,"last_run_at"?: string | null,"name": string,"sort_order"?: number }
                  Update: { "enabled"?: boolean,"fn"?: string,"last_error"?: string | null,"last_ok"?: boolean | null,"last_run_at"?: string | null,"name"?: string,"sort_order"?: number }
                  Relationships: []
                },"automation_runs": {
                  Row: { "finished_at": string | null,"id": number,"job": string,"ok": boolean | null,"started_at": string,"summary": NonNullable<Json> }
                  ComputedFields: never
                  Insert: { "finished_at"?: string | null,"id"?: never,"job": string,"ok"?: boolean | null,"started_at"?: string,"summary"?: NonNullable<Json> }
                  Update: { "finished_at"?: string | null,"id"?: never,"job"?: string,"ok"?: boolean | null,"started_at"?: string,"summary"?: NonNullable<Json> }
                  Relationships: []
                },"notification_kinds": {
                  Row: { "description": string,"kind": string,"optional": boolean,"priority": number }
                  ComputedFields: never
                  Insert: { "description"?: string,"kind": string,"optional"?: boolean,"priority"?: number }
                  Update: { "description"?: string,"kind"?: string,"optional"?: boolean,"priority"?: number }
                  Relationships: []
                },"rate_limits": {
                  Row: { "hits": number,"key": string,"window_start": string }
                  ComputedFields: never
                  Insert: { "hits"?: number,"key": string,"window_start": string }
                  Update: { "hits"?: number,"key"?: string,"window_start"?: string }
                  Relationships: []
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": string,"metadata": NonNullable<Json>,"target_id": string | null,"target_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_handoffs": {
                  Row: {
                    "amount": number,"consumed_at": string | null,"consumed_by": string | null,"created_at": string,"created_by": string,"expires_at": string,"id": string,"payment_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"consumed_at"?: string | null,"consumed_by"?: string | null,"created_at"?: string,"created_by": string,"expires_at": string,"id"?: string,"payment_id": string,"token_hash": string
                  }
                  Update: {
                    "amount"?: number,"consumed_at"?: string | null,"consumed_by"?: string | null,"created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"payment_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_handoffs_consumed_by_fkey"
      columns: ["consumed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_handoffs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_handoffs_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "event_participants"
      referencedColumns: ["payment_id"]
    },{
      foreignKeyName: "cash_handoffs_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_scans": {
                  Row: {
                    "check_card_id": string,"event_day_id": string | null,"id": string,"registration_id": string,"scanned_at": string,"scanned_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "check_card_id": string,"event_day_id"?: string | null,"id"?: string,"registration_id": string,"scanned_at"?: string,"scanned_by"?: string | null
                  }
                  Update: {
                    "check_card_id"?: string,"event_day_id"?: string | null,"id"?: string,"registration_id"?: string,"scanned_at"?: string,"scanned_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_scans_check_card_id_fkey"
      columns: ["check_card_id"]
isOneToOne: false
      referencedRelation: "event_check_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_scans_event_day_id_fkey"
      columns: ["event_day_id"]
isOneToOne: false
      referencedRelation: "event_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_scans_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_participants"
      referencedColumns: ["registration_id"]
    },{
      foreignKeyName: "checkin_scans_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_registrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_scans_scanned_by_fkey"
      columns: ["scanned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"custody_transfers": {
                  Row: {
                    "amount": number,"channel": string,"completed_at": string | null,"created_at": string,"event_id": string,"from_profile_id": string,"id": string,"note": string,"status": string,"to_profile_id": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"channel": string,"completed_at"?: string | null,"created_at"?: string,"event_id": string,"from_profile_id": string,"id"?: string,"note"?: string,"status"?: string,"to_profile_id"?: string | null,"token_hash": string
                  }
                  Update: {
                    "amount"?: number,"channel"?: string,"completed_at"?: string | null,"created_at"?: string,"event_id"?: string,"from_profile_id"?: string,"id"?: string,"note"?: string,"status"?: string,"to_profile_id"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "custody_transfers_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "custody_transfers_from_profile_id_fkey"
      columns: ["from_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "custody_transfers_to_profile_id_fkey"
      columns: ["to_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_activities": {
                  Row: {
                    "capacity": number | null,"created_at": string,"description": string | null,"ends_at": string | null,"event_day_id": string | null,"event_id": string,"id": string,"sort_order": number,"starts_at": string | null,"starts_at_label": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"event_day_id"?: string | null,"event_id": string,"id"?: string,"sort_order"?: number,"starts_at"?: string | null,"starts_at_label"?: string | null,"title": string
                  }
                  Update: {
                    "capacity"?: number | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"event_day_id"?: string | null,"event_id"?: string,"id"?: string,"sort_order"?: number,"starts_at"?: string | null,"starts_at_label"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_activities_event_day_id_fkey"
      columns: ["event_day_id"]
isOneToOne: false
      referencedRelation: "event_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activities_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_attendance": {
                  Row: {
                    "checked_in_at": string,"checked_in_by": string | null,"event_day_id": string | null,"id": string,"registration_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_in_at"?: string,"checked_in_by"?: string | null,"event_day_id"?: string | null,"id"?: string,"registration_id": string
                  }
                  Update: {
                    "checked_in_at"?: string,"checked_in_by"?: string | null,"event_day_id"?: string | null,"id"?: string,"registration_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_attendance_checked_in_by_fkey"
      columns: ["checked_in_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendance_event_day_id_fkey"
      columns: ["event_day_id"]
isOneToOne: false
      referencedRelation: "event_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendance_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_participants"
      referencedColumns: ["registration_id"]
    },{
      foreignKeyName: "event_attendance_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"event_check_cards": {
                  Row: {
                    "event_id": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"id"?: string,"name": string,"sort_order": number
                  }
                  Update: {
                    "event_id"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_check_cards_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_days": {
                  Row: {
                    "created_at": string,"day_date": string,"event_id": string,"id": string,"sort_order": number,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day_date": string,"event_id": string,"id"?: string,"sort_order"?: number,"title"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"day_date"?: string,"event_id"?: string,"id"?: string,"sort_order"?: number,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_days_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_registrations": {
                  Row: {
                    "cancelled_at": string | null,"check_card_index": number,"checkin_token_encrypted": string | null,"checkin_token_hash": string,"event_id": string,"id": string,"logistics": NonNullable<Json>,"manual_code": string | null,"profile_id": string,"registered_at": string,"registration_no": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"check_card_index"?: number,"checkin_token_encrypted"?: string | null,"checkin_token_hash": string,"event_id": string,"id"?: string,"logistics"?: NonNullable<Json>,"manual_code"?: string | null,"profile_id": string,"registered_at"?: string,"registration_no": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"check_card_index"?: number,"checkin_token_encrypted"?: string | null,"checkin_token_hash"?: string,"event_id"?: string,"id"?: string,"logistics"?: NonNullable<Json>,"manual_code"?: string | null,"profile_id"?: string,"registered_at"?: string,"registration_no"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_registrations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_staff_assignments": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"event_id": string,"id": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"event_id": string,"id"?: string,"profile_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"event_id"?: string,"id"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_staff_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_staff_assignments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_staff_assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_waitlist": {
                  Row: {
                    "activity_ids": string[],"closed_at": string | null,"created_at": string,"day_ids": string[],"end_reason": string | null,"event_id": string,"id": string,"logistics": NonNullable<Json>,"profile_id": string,"promoted_at": string | null,"promoted_registration_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_ids"?: string[],"closed_at"?: string | null,"created_at"?: string,"day_ids"?: string[],"end_reason"?: string | null,"event_id": string,"id"?: string,"logistics"?: NonNullable<Json>,"profile_id": string,"promoted_at"?: string | null,"promoted_registration_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "activity_ids"?: string[],"closed_at"?: string | null,"created_at"?: string,"day_ids"?: string[],"end_reason"?: string | null,"event_id"?: string,"id"?: string,"logistics"?: NonNullable<Json>,"profile_id"?: string,"promoted_at"?: string | null,"promoted_registration_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_waitlist_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_waitlist_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_waitlist_promoted_registration_id_fkey"
      columns: ["promoted_registration_id"]
isOneToOne: false
      referencedRelation: "event_registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "capacity": number | null,"created_at": string,"created_by": string | null,"auto_complete": boolean,"description": string | null,"ends_at": string,"fee_amount": number,"id": string,"location": string | null,"payment_deadline_hours": number | null,"payment_iban": string | null,"planning": NonNullable<Json>,"registration_deadline": string | null,"registration_prefix": string,"registration_seq": number,"slug": string,"starts_at": string,"status_override": string | null,"status": Database["public"]['Enums']["event_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"auto_complete"?: boolean,"description"?: string | null,"ends_at": string,"fee_amount"?: number,"id"?: string,"location"?: string | null,"payment_deadline_hours"?: number | null,"payment_iban"?: string | null,"planning"?: NonNullable<Json>,"registration_deadline"?: string | null,"registration_prefix"?: string,"registration_seq"?: number,"slug": string,"starts_at": string,"status_override"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"auto_complete"?: boolean,"description"?: string | null,"ends_at"?: string,"fee_amount"?: number,"id"?: string,"location"?: string | null,"payment_deadline_hours"?: number | null,"payment_iban"?: string | null,"planning"?: NonNullable<Json>,"registration_deadline"?: string | null,"registration_prefix"?: string,"registration_seq"?: number,"slug"?: string,"starts_at"?: string,"status_override"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_claims": {
                  Row: {
                    "amount_matched": boolean,"code_matched": boolean,"confidence": string,"disclaimer_ack": boolean,"extract_method": string,"iban_matched": boolean,"id": string,"ocr": NonNullable<Json>,"payment_id": string,"receipt_file_name": string,"receipt_mime": string,"receipt_path": string,"review_note": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"submitted_at": string,"submitted_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_matched"?: boolean,"code_matched"?: boolean,"confidence": string,"disclaimer_ack"?: boolean,"extract_method": string,"iban_matched"?: boolean,"id"?: string,"ocr"?: NonNullable<Json>,"payment_id": string,"receipt_file_name": string,"receipt_mime": string,"receipt_path": string,"review_note"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string,"submitted_by": string
                  }
                  Update: {
                    "amount_matched"?: boolean,"code_matched"?: boolean,"confidence"?: string,"disclaimer_ack"?: boolean,"extract_method"?: string,"iban_matched"?: boolean,"id"?: string,"ocr"?: NonNullable<Json>,"payment_id"?: string,"receipt_file_name"?: string,"receipt_mime"?: string,"receipt_path"?: string,"review_note"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string,"submitted_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_claims_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "event_participants"
      referencedColumns: ["payment_id"]
    },{
      foreignKeyName: "payment_claims_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_claims_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_claims_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_due": number,"amount_paid": number,"custodian_id": string | null,"event_id": string,"id": string,"method": string | null,"note": string,"payment_code": string,"refund_note": string,"refund_status": string,"registration_id": string,"status": Database["public"]['Enums']["payment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_due": number,"amount_paid"?: number,"custodian_id"?: string | null,"event_id": string,"id"?: string,"method"?: string | null,"note"?: string,"payment_code": string,"refund_note"?: string,"refund_status"?: string,"registration_id": string,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount_due"?: number,"amount_paid"?: number,"custodian_id"?: string | null,"event_id"?: string,"id"?: string,"method"?: string | null,"note"?: string,"payment_code"?: string,"refund_note"?: string,"refund_status"?: string,"registration_id"?: string,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_custodian_id_fkey"
      columns: ["custodian_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: true
      referencedRelation: "event_participants"
      referencedColumns: ["registration_id"]
    },{
      foreignKeyName: "payments_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: true
      referencedRelation: "event_registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"account_approval_tokens": {
                  Row: {
                    "expires_at": string,"profile_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"profile_id": string,"token_hash": string
                  }
                  Update: {
                    "expires_at"?: string,"profile_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_approval_tokens_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "approval_status": string,"class_year": string | null,"created_at": string,"department": string | null,"email": string | null,"full_name": string | null,"id": string,"is_active": boolean,"kvkk_consent_at": string | null,"kvkk_consent_version": string | null,"phone": string | null,"role": Database["public"]['Enums']["app_role"],"student_no": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_status"?: string,"class_year"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string | null,"full_name"?: string | null,"id": string,"is_active"?: boolean,"kvkk_consent_at"?: string | null,"kvkk_consent_version"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"student_no"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "approval_status"?: string,"class_year"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_active"?: boolean,"kvkk_consent_at"?: string | null,"kvkk_consent_version"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"student_no"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"registration_selections": {
                  Row: {
                    "created_at": string,"event_activity_id": string | null,"event_day_id": string | null,"id": string,"registration_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_activity_id"?: string | null,"event_day_id"?: string | null,"id"?: string,"registration_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_activity_id"?: string | null,"event_day_id"?: string | null,"id"?: string,"registration_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_selections_event_activity_id_fkey"
      columns: ["event_activity_id"]
isOneToOne: false
      referencedRelation: "event_activities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_selections_event_day_id_fkey"
      columns: ["event_day_id"]
isOneToOne: false
      referencedRelation: "event_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_selections_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_participants"
      referencedColumns: ["registration_id"]
    },{
      foreignKeyName: "registration_selections_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "event_registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"sponsors": {
                  Row: {
                    "about": string | null,"active": boolean,"blurb": string | null,"created_at": string,"id": string,"logo_url": string | null,"name": string,"sort_order": number,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"active"?: boolean,"blurb"?: string | null,"created_at"?: string,"id"?: string,"logo_url"?: string | null,"name": string,"sort_order"?: number,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "about"?: string | null,"active"?: boolean,"blurb"?: string | null,"created_at"?: string,"id"?: string,"logo_url"?: string | null,"name"?: string,"sort_order"?: number,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"team_applications": {
                  Row: {
                    "availability": string | null,"created_at": string,"experience": string | null,"id": string,"motivation": string | null,"note": string | null,"opening_id": string,"profile_id": string,"skills": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: string | null,"created_at"?: string,"experience"?: string | null,"id"?: string,"motivation"?: string | null,"note"?: string | null,"opening_id": string,"profile_id": string,"skills"?: string | null,"status"?: string
                  }
                  Update: {
                    "availability"?: string | null,"created_at"?: string,"experience"?: string | null,"id"?: string,"motivation"?: string | null,"note"?: string | null,"opening_id"?: string,"profile_id"?: string,"skills"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_applications_opening_id_fkey"
      columns: ["opening_id"]
isOneToOne: false
      referencedRelation: "team_openings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "about": string | null,"active": boolean,"created_at": string,"handle": string | null,"id": string,"image_url": string | null,"name": string,"profile_id": string | null,"role_title": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"active"?: boolean,"created_at"?: string,"handle"?: string | null,"id"?: string,"image_url"?: string | null,"name": string,"profile_id"?: string | null,"role_title"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "about"?: string | null,"active"?: boolean,"created_at"?: string,"handle"?: string | null,"id"?: string,"image_url"?: string | null,"name"?: string,"profile_id"?: string | null,"role_title"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_openings": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"is_open": boolean,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_open"?: boolean,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_open"?: boolean,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_openings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "event_participants": {
                  Row: {
                    "amount_due": number | null,"amount_paid": number | null,"class_year": string | null,"custodian_id": string | null,"custodian_name": string | null,"department": string | null,"email": string | null,"event_id": string,"full_name": string | null,"last_scan_at": string | null,"payment_code": string | null,"payment_id": string | null,"payment_method": string | null,"payment_note": string | null,"payment_status": Database["public"]['Enums']["payment_status"] | null,"phone": string | null,"profile_id": string,"registered_at": string,"registration_id": string,"registration_no": string,"scans_count": number | null,"student_no": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "event_registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_registrations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_custodian_id_fkey"
      columns: ["custodian_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "log_automation_run":
{ Args: { "p_job": string,"p_ok": boolean,"p_started_at"?: string,"p_summary": Json }; Returns: undefined
                           },
"notification_send_budget":
{ Args: never; Returns: Json
                           },
"ops_usage":
{ Args: never; Returns: Json
                           },
"rate_limit_hit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"run_maintenance":
{ Args: never; Returns: Json
                           },
"_audit":
{ Args: { "p_action": string,"p_metadata": Json,"p_target_id": string,"p_target_type": string }; Returns: undefined
                           },
"_payment_code":
{ Args: { "p_prefix": string }; Returns: string
                           },
"accept_cash_handoff":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"admin_approve_account_by_code":
{ Args: { "p_code_hash": string }; Returns: Json
                           },
"admin_delete_event":
{ Args: { "p_event_id": string }; Returns: undefined
                           },
"admin_save_event":
{ Args: { "p_event_id": string,"p_payload": Json }; Returns: string
                           },
"admin_set_user_role":
{ Args: { "p_is_active": boolean,"p_role": Database["public"]['Enums']["app_role"],"p_user_id": string }; Returns: {
              "class_year": string | null,
"approval_status": string,
"created_at": string,
"department": string | null,
"email": string | null,
"full_name": string | null,
"id": string,
"is_active": boolean,
"kvkk_consent_at": string | null,
"kvkk_consent_version": string | null,
"phone": string | null,
"role": Database["public"]['Enums']["app_role"],
"student_no": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"cancel_payment_claim":
{ Args: { "p_claim_id": string }; Returns: {
              "amount_matched": boolean,
"code_matched": boolean,
"confidence": string,
"disclaimer_ack": boolean,
"extract_method": string,
"iban_matched": boolean,
"id": string,
"ocr": NonNullable<Json>,
"payment_id": string,
"receipt_file_name": string,
"receipt_mime": string,
"receipt_path": string,
"review_note": string,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": string,
"submitted_at": string,
"submitted_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "payment_claims"
        isOneToOne: true
        isSetofReturn: false
      } },
"cancel_registration":
{ Args: { "p_registration_id": string }; Returns: {
              "cancelled_at": string | null,
"check_card_index": number,
"checkin_token_encrypted": string | null,
"checkin_token_hash": string,
"event_id": string,
"id": string,
"logistics": NonNullable<Json>,
"manual_code": string | null,
"profile_id": string,
"registered_at": string,
"registration_no": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "event_registrations"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_custody_transfer":
{ Args: { "p_token_hash": string }; Returns: {
              "amount": number,
"channel": string,
"completed_at": string | null,
"created_at": string,
"event_id": string,
"from_profile_id": string,
"id": string,
"note": string,
"status": string,
"to_profile_id": string | null,
"token_hash": string
            }
                          SetofOptions: {
        from: "*"
        to: "custody_transfers"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_cash_handoff":
{ Args: { "p_registration_id": string,"p_token_hash": string }; Returns: {
              "amount": number,
"consumed_at": string | null,
"consumed_by": string | null,
"created_at": string,
"created_by": string,
"expires_at": string,
"id": string,
"payment_id": string,
"token_hash": string
            }
                          SetofOptions: {
        from: "*"
        to: "cash_handoffs"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_custody_transfer":
{ Args: { "p_amount": number,"p_channel": string,"p_event_id": string,"p_note": string,"p_token_hash": string }; Returns: {
              "amount": number,
"channel": string,
"completed_at": string | null,
"created_at": string,
"event_id": string,
"from_profile_id": string,
"id": string,
"note": string,
"status": string,
"to_profile_id": string | null,
"token_hash": string
            }
                          SetofOptions: {
        from: "*"
        to: "custody_transfers"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"event_custody_holdings":
{ Args: { "p_event_id": string }; Returns: {
              "amount": number,"full_name": string,"payment_count": number,"profile_id": string
            }[]
                           },
"event_participants_staff":
{ Args: { "p_event_id": string }; Returns: {
              "amount_due": number,"amount_paid": number,"full_name": string,"last_scan_at": string,"payment_method": string,"payment_status": Database["public"]['Enums']["payment_status"],"registration_id": string,"registration_no": string,"scans_count": number
            }[]
                           },
"event_seat_counts":
{ Args: { "p_event_ids": (string)[] }; Returns: {
              "event_id": string,"registered_count": number
            }[]
                           },
"issue_checkin_token":
{ Args: { "p_registration_id": string,"p_token_encrypted": string,"p_token_hash": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_event_staff":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"join_waitlist":
{ Args: { "p_activity_ids"?: string[],"p_day_ids"?: string[],"p_event_id": string,"p_logistics"?: Json }; Returns: Json
                           },
"leave_waitlist":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"log_audit":
{ Args: { "p_action": string,"p_metadata": Json,"p_target_id": string,"p_target_type": string }; Returns: undefined
                           },
"mark_payment_refunded":
{ Args: { "p_note": string,"p_payment_id": string }; Returns: {
              "amount_due": number,
"amount_paid": number,
"custodian_id": string | null,
"event_id": string,
"id": string,
"method": string | null,
"note": string,
"payment_code": string,
"refund_note": string,
"refund_status": string,
"registration_id": string,
"status": Database["public"]['Enums']["payment_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"my_waitlist":
{ Args: { "p_event_ids"?: string[] }; Returns: {
              "created_at": string,
"end_reason": string | null,
"event_id": string,
"promoted_registration_id": string | null,
"queue_position": number | null,
"status": string,
"waiting_total": number,
"waitlist_id": string
            }[]
                           },
"receipt_upload_allowed":
{ Args: { "p_name": string }; Returns: boolean
                           },
"record_checkin":
{ Args: { "p_day_id": string,"p_event_id": string,"p_manual_code": string,"p_token_hash": string }; Returns: Json
                           },
"register_for_event":
{ Args: { "p_activity_ids": (string)[],"p_day_ids": (string)[],"p_event_id": string,"p_logistics": Json,"p_manual_code": string,"p_token_encrypted": string,"p_token_hash": string }; Returns: {
              "cancelled_at": string | null,
"check_card_index": number,
"checkin_token_encrypted": string | null,
"checkin_token_hash": string,
"event_id": string,
"id": string,
"logistics": NonNullable<Json>,
"manual_code": string | null,
"profile_id": string,
"registered_at": string,
"registration_no": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "event_registrations"
        isOneToOne: true
        isSetofReturn: false
      } },
"registration_fee_cleared":
{ Args: { "p_registration_id": string }; Returns: boolean
                           },
"review_payment_claim":
{ Args: { "p_approve": boolean,"p_claim_id": string,"p_disclaimer_ack": boolean,"p_note": string }; Returns: {
              "amount_matched": boolean,
"code_matched": boolean,
"confidence": string,
"disclaimer_ack": boolean,
"extract_method": string,
"iban_matched": boolean,
"id": string,
"ocr": NonNullable<Json>,
"payment_id": string,
"receipt_file_name": string,
"receipt_mime": string,
"receipt_path": string,
"review_note": string,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": string,
"submitted_at": string,
"submitted_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "payment_claims"
        isOneToOne: true
        isSetofReturn: false
      } },
"submit_payment_claim":
{ Args: { "p_amount_matched": boolean,"p_code_matched": boolean,"p_confidence": string,"p_extract_method": string,"p_file_name": string,"p_iban_matched": boolean,"p_mime": string,"p_ocr": Json,"p_receipt_path": string,"p_registration_id": string }; Returns: {
              "amount_matched": boolean,
"code_matched": boolean,
"confidence": string,
"disclaimer_ack": boolean,
"extract_method": string,
"iban_matched": boolean,
"id": string,
"ocr": NonNullable<Json>,
"payment_id": string,
"receipt_file_name": string,
"receipt_mime": string,
"receipt_path": string,
"review_note": string,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": string,
"submitted_at": string,
"submitted_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "payment_claims"
        isOneToOne: true
        isSetofReturn: false
      } },
"waive_payment":
{ Args: { "p_note": string,"p_payment_id": string }; Returns: {
              "amount_due": number,
"amount_paid": number,
"custodian_id": string | null,
"event_id": string,
"id": string,
"method": string | null,
"note": string,
"payment_code": string,
"refund_note": string,
"refund_status": string,
"registration_id": string,
"status": Database["public"]['Enums']["payment_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "app_role": "student"|"staff"|"admin","event_status": "draft"|"published"|"registration_open"|"registration_closed"|"completed"|"archived","payment_status": "pending"|"claimed"|"paid"|"partial"|"waived"|"rejected"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["student", "staff", "admin"],"event_status": ["draft", "published", "registration_open", "registration_closed", "completed", "archived"],"payment_status": ["pending", "claimed", "paid", "partial", "waived", "rejected"]
          }
        }
} as const
