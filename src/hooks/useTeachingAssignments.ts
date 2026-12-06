import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type AssignmentRow = Database['public']['Tables']['teaching_assignments']['Row'];
type SchoolClass = Database['public']['Tables']['classes']['Row'];
type Subject = Database['public']['Tables']['subjects']['Row'];
type Student = { id: string; student_number: string; full_name: string; email: string | null };

export type TeachingAssignmentOption = AssignmentRow & {
  class_name: string;
  subject_name: string;
};

export function useTeachingAssignments(teacherId: string | null) {
  const [assignments, setAssignments] = useState<TeachingAssignmentOption[]>([]);
  const [loading, setLoading] = useState(Boolean(teacherId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teacherId) return;
    const currentTeacherId = teacherId;
    let active = true;

    async function load() {
      const { data, error: assignmentError } = await getSupabase()
        .from('teaching_assignments')
        .select('id, school_id, teacher_id, subject_id, class_id, created_at')
        .eq('teacher_id', currentTeacherId)
        .order('created_at', { ascending: false });
      if (assignmentError) throw assignmentError;
      if (!data?.length) {
        if (active) setAssignments([]);
        return;
      }

      const classIds = [...new Set(data.map((item) => item.class_id))];
      const subjectIds = [...new Set(data.map((item) => item.subject_id))];
      const [classResult, subjectResult] = await Promise.all([
        getSupabase().from('classes').select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at').in('id', classIds),
        getSupabase().from('subjects').select('id, school_id, name, code, workload_hours, active, created_at').in('id', subjectIds),
      ]);
      if (classResult.error) throw classResult.error;
      if (subjectResult.error) throw subjectResult.error;
      const classes = new Map<string, SchoolClass>((classResult.data ?? []).map((item) => [item.id, item]));
      const subjects = new Map<string, Subject>((subjectResult.data ?? []).map((item) => [item.id, item]));

      if (active) {
        setAssignments(data.flatMap((item) => {
          const schoolClass = classes.get(item.class_id);
          const subject = subjects.get(item.subject_id);
          return schoolClass && subject
            ? [{ ...item, class_name: schoolClass.name, subject_name: subject.name }]
            : [];
        }));
      }
    }

    void load()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as turmas atribuídas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [teacherId]);

  return { assignments, loading, error };
}

export function useClassRoster(classId: string | null) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(Boolean(classId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!classId) return;
    const currentClassId = classId;
    let active = true;

    async function load() {
      const { data, error: profileError } = await getSupabase()
        .from('gestescola_class_roster')
        .select('school_id, class_id, student_id, full_name, email, status, student_number')
        .eq('class_id', currentClassId)
        .order('full_name');
      if (profileError) throw profileError;
      if (active) {
        setStudents((data ?? []).map((item) => ({
          id: item.student_id,
          student_number: item.student_number,
          full_name: item.full_name,
          email: item.email,
        })));
      }
    }

    void load()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar a lista de alunos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [classId]);

  return { students, loading, error };
}
