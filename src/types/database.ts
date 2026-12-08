import type { ClassShift } from '@/lib/classShifts';
import type { SchoolLifecycleStatus } from '@/lib/schoolLifecycle';

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      schools: {
        Row: {
          id: string; name: string; cnpj: string | null; address: string | null; phone: string | null;
          logo_url: string | null; plan: string; active: boolean; lifecycle_status: SchoolLifecycleStatus;
          min_grade: number; min_attendance: number; grade_edit_days: number; created_at: string;
          card_primary_color: string; card_secondary_color: string;
          card_layout: 'classic' | 'compact' | 'centered'; card_fields: string[];
        };
        Insert: {
          id?: string; name: string; cnpj?: string | null; address?: string | null; phone?: string | null;
          logo_url?: string | null; plan?: string; active?: boolean; lifecycle_status?: SchoolLifecycleStatus;
          min_grade?: number; min_attendance?: number; grade_edit_days?: number;
          card_primary_color?: string; card_secondary_color?: string;
          card_layout?: 'classic' | 'compact' | 'centered'; card_fields?: string[];
        };
        Update: {
          name?: string; cnpj?: string | null; address?: string | null; phone?: string | null;
          logo_url?: string | null; plan?: string; active?: boolean; lifecycle_status?: SchoolLifecycleStatus;
          min_grade?: number; min_attendance?: number; grade_edit_days?: number;
          card_primary_color?: string; card_secondary_color?: string;
          card_layout?: 'classic' | 'compact' | 'centered'; card_fields?: string[];
        };
        Relationships: [];
      };
      school_student_fields: {
        Row: {
          id: string; school_id: string; label: string; field_key: string;
          field_type: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'photo';
          is_required: boolean; options: Json; active: boolean; sort_order: number; created_at: string;
        };
        Insert: {
          id?: string; school_id: string; label: string; field_key: string;
          field_type: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'photo';
          is_required?: boolean; options?: Json; active?: boolean; sort_order?: number;
        };
        Update: {
          label?: string; field_key?: string;
          field_type?: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'photo';
          is_required?: boolean; options?: Json; active?: boolean; sort_order?: number;
        };
        Relationships: [];
      };
      profiles: { Row: { id: string; school_id: string | null; role: 'super_admin' | 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent'; full_name: string; email: string | null; active: boolean }; Insert: { id: string; school_id: string | null; role: 'super_admin' | 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent'; full_name: string; email?: string | null; active?: boolean }; Update: { school_id?: string | null; role?: 'super_admin' | 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent'; full_name?: string; email?: string | null; active?: boolean }; Relationships: [] };
      students: {
        Row: {
          id: string; school_id: string; profile_id: string | null; student_number: string;
          full_name: string; preferred_name: string | null; email: string | null; gender: string | null;
          birth_date: string | null; birth_place: string | null; nationality: string | null;
          identity_document: string | null; address: string | null; city: string | null;
          guardian_name: string | null; guardian_relationship: string | null; guardian_phone: string | null;
          guardian_email: string | null; emergency_contact_name: string | null;
          emergency_contact_phone: string | null; previous_school: string | null;
          admission_date: string; notes: string | null; custom_fields: Json; active: boolean;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; school_id: string; profile_id?: string | null; student_number?: string;
          full_name: string; preferred_name?: string | null; email?: string | null; gender?: string | null;
          birth_date?: string | null; birth_place?: string | null; nationality?: string | null;
          identity_document?: string | null; address?: string | null; city?: string | null;
          guardian_name?: string | null; guardian_relationship?: string | null; guardian_phone?: string | null;
          guardian_email?: string | null; emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null; previous_school?: string | null;
          admission_date?: string; notes?: string | null; custom_fields?: Json; active?: boolean;
        };
        Update: {
          profile_id?: string | null; full_name?: string; preferred_name?: string | null;
          email?: string | null; gender?: string | null; birth_date?: string | null;
          birth_place?: string | null; nationality?: string | null; identity_document?: string | null;
          address?: string | null; city?: string | null; guardian_name?: string | null;
          guardian_relationship?: string | null; guardian_phone?: string | null; guardian_email?: string | null;
          emergency_contact_name?: string | null; emergency_contact_phone?: string | null;
          previous_school?: string | null; admission_date?: string; notes?: string | null;
          custom_fields?: Json;
          active?: boolean;
        };
        Relationships: [];
      };
      student_history: {
        Row: {
          id: string; school_id: string; student_id: string; class_id: string | null;
          created_by: string | null;
          event_type: 'enrollment' | 'transfer' | 'promotion' | 'status_change' | 'note' | 'daily_record';
          category: 'attendance' | 'behavior' | 'punctuality' | 'positive' | 'academic' | 'health' | 'other' | null;
          event_date: string; title: string; description: string | null; created_at: string;
        };
        Insert: {
          id?: string; school_id: string; student_id: string; class_id?: string | null;
          created_by?: string | null;
          event_type: 'enrollment' | 'transfer' | 'promotion' | 'status_change' | 'note' | 'daily_record';
          category?: 'attendance' | 'behavior' | 'punctuality' | 'positive' | 'academic' | 'health' | 'other' | null;
          event_date?: string; title: string; description?: string | null; created_at?: string;
        };
        Update: {
          class_id?: string | null;
          event_type?: 'enrollment' | 'transfer' | 'promotion' | 'status_change' | 'note' | 'daily_record';
          category?: 'attendance' | 'behavior' | 'punctuality' | 'positive' | 'academic' | 'health' | 'other' | null;
          event_date?: string; title?: string; description?: string | null;
        };
        Relationships: [];
      };
      subjects: { Row: { id: string; school_id: string; name: string; code: string | null; workload_hours: number | null; active: boolean; created_at: string }; Insert: { id?: string; school_id: string; name: string; code?: string | null; workload_hours?: number | null; active?: boolean }; Update: { name?: string; code?: string | null; workload_hours?: number | null; active?: boolean }; Relationships: [] };
      classes: { Row: { id: string; school_id: string; name: string; grade_level: string | number; academic_year: number; shift: ClassShift; homeroom_teacher_id: string | null; active: boolean; created_at: string }; Insert: { id?: string; school_id: string; name: string; grade_level: string | number; academic_year: number; shift: ClassShift; homeroom_teacher_id?: string | null; active?: boolean }; Update: { name?: string; grade_level?: string | number; academic_year?: number; shift?: ClassShift; homeroom_teacher_id?: string | null; active?: boolean }; Relationships: [] };
      teaching_assignments: { Row: { id: string; school_id: string; teacher_id: string; subject_id: string; class_id: string; created_at: string }; Insert: { id?: string; school_id: string; teacher_id: string; subject_id: string; class_id: string }; Update: { teacher_id?: string; subject_id?: string; class_id?: string }; Relationships: [] };
      enrollments: { Row: { id: string; school_id: string; student_id: string; class_id: string; enrollment_date: string; status: 'active' | 'inactive' | 'transferred'; created_at: string }; Insert: { id?: string; school_id: string; student_id: string; class_id: string; enrollment_date?: string; status?: 'active' | 'inactive' | 'transferred' }; Update: { enrollment_date?: string; status?: 'active' | 'inactive' | 'transferred' }; Relationships: [] };
      guardians: { Row: { id: string; parent_id: string; student_id: string; relationship: string; created_at: string }; Insert: { id?: string; parent_id: string; student_id: string; relationship: string }; Update: { relationship?: string }; Relationships: [] };
      grades: { Row: { id: string; school_id: string; student_id: string; subject_id: string; class_id: string; term: string; assessment_type: string; score: number; weight: number; created_by: string; active: boolean; created_at: string }; Insert: { id?: string; school_id: string; student_id: string; subject_id: string; class_id: string; term: string; assessment_type: string; score: number; weight: number; created_by: string; active?: boolean; created_at?: string }; Update: { score?: number; weight?: number; active?: boolean }; Relationships: [] };
      attendance: { Row: { id: string; school_id: string; student_id: string; class_id: string; subject_id: string | null; date: string; status: 'present' | 'absent' | 'late' | 'justified'; notes: string | null; active: boolean; created_at: string }; Insert: { id?: string; school_id: string; student_id: string; class_id: string; subject_id?: string | null; date: string; status: 'present' | 'absent' | 'late' | 'justified'; notes?: string | null; active?: boolean; created_at?: string }; Update: { status?: 'present' | 'absent' | 'late' | 'justified'; notes?: string | null; active?: boolean }; Relationships: [] };
      school_payments: { Row: { id: string; receipt_number: string; school_id: string; student_id: string; amount: number; currency: 'XOF'; payment_method: 'cash' | 'bank_transfer' | 'mobile_money' | 'check' | 'other'; purpose: string; payment_date: string; reference: string | null; status: 'confirmed' | 'voided'; recorded_by: string; created_at: string }; Insert: { id?: string; school_id: string; student_id: string; amount: number; currency?: 'XOF'; payment_method: 'cash' | 'bank_transfer' | 'mobile_money' | 'check' | 'other'; purpose: string; payment_date?: string; reference?: string | null; status?: 'confirmed' | 'voided'; recorded_by: string }; Update: { status?: 'confirmed' | 'voided' }; Relationships: [] };
      school_expenses: { Row: { id: string; expense_number: string; school_id: string; category: 'salaries' | 'utilities' | 'supplies' | 'maintenance' | 'transport' | 'food' | 'other'; payee: string | null; description: string; amount: number; currency: 'XOF'; payment_method: 'cash' | 'bank_transfer' | 'mobile_money' | 'check' | 'other'; payment_date: string; reference: string | null; status: 'confirmed' | 'voided'; recorded_by: string; created_at: string }; Insert: { id?: string; expense_number?: string; school_id: string; category: 'salaries' | 'utilities' | 'supplies' | 'maintenance' | 'transport' | 'food' | 'other'; payee?: string | null; description: string; amount: number; currency?: 'XOF'; payment_method: 'cash' | 'bank_transfer' | 'mobile_money' | 'check' | 'other'; payment_date?: string; reference?: string | null; status?: 'confirmed' | 'voided'; recorded_by: string }; Update: { status?: 'confirmed' | 'voided' }; Relationships: [] };
      announcements: { Row: { id: string; school_id: string; author_id: string; title: string; body: string; audience: string; class_id: string | null; active: boolean; created_at: string }; Insert: { id?: string; school_id: string; author_id: string; title: string; body: string; audience: string; class_id?: string | null; active?: boolean }; Update: { title?: string; body?: string; audience?: string; class_id?: string | null; active?: boolean }; Relationships: [] };
      audit_log: { Row: { id: string; school_id: string | null; actor_id: string | null; table_name: string; record_id: string | null; action: string; payload: Json; created_at: string }; Insert: Record<string, never>; Update: Record<string, never>; Relationships: [] };
    };
    Views: {
      gestescola_student_term_averages: { Row: { school_id: string; student_id: string; subject_id: string; term: string; weighted_average: number }; Relationships: [] };
      gestescola_student_attendance_pct: { Row: { school_id: string; student_id: string; class_id: string; attendance_pct: number | null }; Relationships: [] };
      gestescola_class_roster: { Row: { school_id: string; class_id: string; student_id: string; full_name: string; email: string | null; status: string; student_number: string }; Relationships: [] };
    };
    Functions: {
      auth_school_id: { Args: never; Returns: string };
      auth_role: { Args: never; Returns: string };
      gestescola_current_date: { Args: never; Returns: string };
      gestescola_finance_students: { Args: never; Returns: { id: string; full_name: string }[] };
      gestescola_finance_can_record_student: { Args: { p_student_id: string; p_school_id: string }; Returns: boolean };
      gestescola_cashflow_summary: { Args: { p_start_date: string; p_end_date: string }; Returns: { income: number; expenses: number; balance: number }[] };
      gestescola_register_student: { Args: { p_class_id: string; p_enrollment_date: string; p_student: Json }; Returns: string };
      gestescola_add_student_daily_record: { Args: { p_student_id: string; p_event_date: string; p_category: string; p_title: string; p_description: string }; Returns: string };
      gestescola_enroll_existing_student: { Args: { p_student_id: string; p_class_id: string; p_enrollment_date: string }; Returns: string };
      gestescola_deactivate_enrollment: { Args: { p_enrollment_id: string }; Returns: undefined };
      gestescola_add_student_history: { Args: { p_student_id: string; p_event_date: string; p_title: string; p_description: string }; Returns: string };
      gestescola_set_school_lifecycle: { Args: { p_school_id: string; p_status: SchoolLifecycleStatus; p_reason?: string | null }; Returns: string };
    };
    Enums: {
      gestescola_role: 'super_admin' | 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent';
      gestescola_attendance_status: 'present' | 'absent' | 'late' | 'justified';
      gestescola_enrollment_status: 'active' | 'inactive' | 'transferred';
    };
  };
};
