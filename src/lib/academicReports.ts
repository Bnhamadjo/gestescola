import { getSupabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import type { Profile } from '@/types/app';

type ClassRow = Pick<
  Database['public']['Tables']['classes']['Row'],
  'id' | 'name' | 'grade_level' | 'academic_year'
>;
type SubjectRow = Pick<Database['public']['Tables']['subjects']['Row'], 'id' | 'name' | 'code'>;
type StudentRow = Pick<
  Database['public']['Tables']['students']['Row'],
  'id' | 'student_number' | 'full_name'
>;
type AssignmentRow = Pick<
  Database['public']['Tables']['teaching_assignments']['Row'],
  'class_id' | 'subject_id'
>;
export type GradeReportRow = Pick<
  Database['public']['Tables']['grades']['Row'],
  | 'id' | 'student_id' | 'subject_id' | 'class_id' | 'term' | 'assessment_type'
  | 'score' | 'weight' | 'active' | 'created_at'
>;
export type AttendanceReportRow = Pick<
  Database['public']['Tables']['attendance']['Row'],
  | 'id' | 'student_id' | 'subject_id' | 'class_id' | 'date' | 'status' | 'active'
>;

export type AcademicReportOptions = {
  classes: ClassRow[];
  subjects: SubjectRow[];
  students: StudentRow[];
  assignments: AssignmentRow[];
};

type PageResult<T> = { data: T[] | null; error: { message: string } | null };
const pageSize = 500;

async function fetchAllPages<T>(
  loadPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await loadPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
}

export async function loadAcademicReportOptions(
  profile: Pick<Profile, 'id' | 'school_id' | 'role'>,
): Promise<AcademicReportOptions> {
  if (!profile.school_id) {
    throw new Error('Associe esta conta a uma escola para consultar os relatórios.');
  }

  const schoolId = profile.school_id;
  const client = getSupabase();
  let assignments: AssignmentRow[] = [];
  if (profile.role === 'teacher') {
    const { data, error } = await client
      .from('teaching_assignments')
      .select('class_id, subject_id')
      .eq('school_id', schoolId)
      .eq('teacher_id', profile.id);
    if (error) throw new Error(error.message);
    assignments = data ?? [];
    if (assignments.length === 0) {
      return { classes: [], subjects: [], students: [], assignments };
    }
  }

  const assignedClassIds = [...new Set(assignments.map((item) => item.class_id))];
  const assignedSubjectIds = [...new Set(assignments.map((item) => item.subject_id))];
  const classRows = await fetchAllPages<ClassRow>((from, to) => {
    let query = client.from('classes')
      .select('id, name, grade_level, academic_year')
      .eq('school_id', schoolId)
      .order('academic_year', { ascending: false })
      .order('name')
      .range(from, to);
    if (profile.role === 'teacher') query = query.in('id', assignedClassIds);
    return query;
  });
  const subjectRows = await fetchAllPages<SubjectRow>((from, to) => {
    let query = client.from('subjects')
      .select('id, name, code')
      .eq('school_id', schoolId)
      .order('name')
      .range(from, to);
    if (profile.role === 'teacher') query = query.in('id', assignedSubjectIds);
    return query;
  });
  const classIds = classRows.map((item) => item.id);

  let students: StudentRow[];
  if (profile.role === 'teacher') {
    if (classIds.length === 0) {
      students = [];
    } else {
      const roster = await fetchAllPages<Pick<
        Database['public']['Views']['gestescola_class_roster']['Row'],
        'student_id' | 'student_number' | 'full_name'
      >>((from, to) => client.from('gestescola_class_roster')
        .select('student_id, student_number, full_name')
        .in('class_id', classIds)
        .order('full_name')
        .range(from, to));
      students = [...new Map(roster.map((item) => [
        item.student_id,
        { id: item.student_id, student_number: item.student_number, full_name: item.full_name },
      ])).values()];
    }
  } else {
    students = await fetchAllPages<StudentRow>((from, to) => client.from('students')
      .select('id, student_number, full_name')
      .eq('school_id', schoolId)
      .order('full_name')
      .order('id')
      .range(from, to));
  }

  return {
    classes: classRows,
    subjects: subjectRows,
    students,
    assignments,
  };
}

export async function loadAcademicReportRows(
  profile: Pick<Profile, 'id' | 'school_id' | 'role'>,
  options: AcademicReportOptions,
  filters: { classIds: string[]; subjectId: string; term: string },
): Promise<{ grades: GradeReportRow[]; attendance: AttendanceReportRow[] }> {
  if (!profile.school_id || filters.classIds.length === 0) {
    return { grades: [], attendance: [] };
  }

  const schoolId = profile.school_id;
  const client = getSupabase();
  const queryGrades = fetchAllPages<GradeReportRow>((from, to) => {
    let query = client.from('grades')
      .select('id, student_id, subject_id, class_id, term, assessment_type, score, weight, active, created_at')
      .eq('school_id', schoolId)
      .eq('active', true)
      .in('class_id', filters.classIds)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to);
    if (filters.subjectId !== 'all') query = query.eq('subject_id', filters.subjectId);
    if (filters.term !== 'all') query = query.eq('term', filters.term);
    if (profile.role === 'teacher') {
      const teacherSubjects = [...new Set(options.assignments
        .filter((item) => filters.classIds.includes(item.class_id))
        .map((item) => item.subject_id))];
      query = query.in('subject_id', teacherSubjects);
    }
    return query;
  });
  const queryAttendance = fetchAllPages<AttendanceReportRow>((from, to) => {
    let query = client.from('attendance')
      .select('id, student_id, subject_id, class_id, date, status, active')
      .eq('school_id', schoolId)
      .eq('active', true)
      .in('class_id', filters.classIds)
      .order('date', { ascending: false })
      .order('id')
      .range(from, to);
    if (filters.subjectId !== 'all') query = query.eq('subject_id', filters.subjectId);
    if (profile.role === 'teacher') {
      const teacherSubjects = [...new Set(options.assignments
        .filter((item) => filters.classIds.includes(item.class_id))
        .map((item) => item.subject_id))];
      query = query.in('subject_id', teacherSubjects);
    }
    return query;
  });
  const [grades, attendance] = await Promise.all([queryGrades, queryAttendance]);

  if (profile.role !== 'teacher') return { grades, attendance };

  const allowedAssignments = new Set(options.assignments.map(
    (item) => `${item.class_id}:${item.subject_id}`,
  ));
  return {
    grades: grades.filter((row) => allowedAssignments.has(`${row.class_id}:${row.subject_id}`)),
    attendance: attendance.filter(
      (row) => row.subject_id !== null
        && allowedAssignments.has(`${row.class_id}:${row.subject_id}`),
    ),
  };
}

export function getWeightedGradeAverage(rows: readonly GradeReportRow[]) {
  const totalWeight = rows.reduce((total, row) => total + Number(row.weight), 0);
  if (totalWeight === 0) return null;
  return rows.reduce((total, row) => total + Number(row.score) * Number(row.weight), 0) / totalWeight;
}

export function getAttendanceRate(rows: readonly AttendanceReportRow[]) {
  const eligibleRows = rows.filter((row) => row.status !== 'justified');
  if (eligibleRows.length === 0) return null;
  const credited = eligibleRows.reduce((total, row) => {
    if (row.status === 'present') return total + 1;
    if (row.status === 'late') return total + 0.5;
    return total;
  }, 0);
  return (credited / eligibleRows.length) * 100;
}
