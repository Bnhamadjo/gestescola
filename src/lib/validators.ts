import { z } from 'zod';
import { CLASS_SHIFT_VALUES } from '@/lib/classShifts';

export const GRADE_ASSESSMENT_TYPES = ['exam', 'quiz', 'assignment', 'project'] as const;
export type GradeAssessmentType = typeof GRADE_ASSESSMENT_TYPES[number];

export const GRADE_TERMS = ['1', '2', '3', '4'] as const;
export type GradeTerm = typeof GRADE_TERMS[number];

const postgresUuidSchema = z.string().regex(
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
  'Identificador inválido.',
);

export const gradeSchema = z.object({
  student_id: postgresUuidSchema,
  subject_id: postgresUuidSchema,
  class_id: postgresUuidSchema,
  term: z.enum(GRADE_TERMS),
  assessment_type: z.enum(GRADE_ASSESSMENT_TYPES),
  score: z.preprocess(
    (value) => typeof value === 'string' ? value.replace(',', '.') : value,
    z.coerce.number().min(0).max(20)
  ),
  weight: z.preprocess(
    (value) => typeof value === 'string' ? value.replace(',', '.') : value,
    z.coerce.number().positive()
  ),
});

export const attendanceSchema = z.object({
  student_id: postgresUuidSchema,
  class_id: postgresUuidSchema,
  subject_id: postgresUuidSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['present', 'absent', 'late', 'justified']),
  notes: z.string().max(500).optional(),
});

export const userSchema = z.object({
  email: z.string().email(),
  full_name: z.string().trim().min(2).max(120),
  role: z.enum(['admin', 'secretary', 'finance', 'teacher', 'student', 'parent']),
});

export const schoolAdminCreationSchema = z.object({
  email: z.string().email(),
  full_name: z.string().trim().min(2).max(120),
  password: z.string()
    .min(12, 'A senha inicial deve ter pelo menos 12 caracteres.')
    .max(72, 'A senha inicial deve ter no máximo 72 caracteres.'),
});

export const schoolUserCreationSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  full_name: z.string().trim().min(2, 'Informe o nome completo.').max(120),
  password: z.string()
    .min(12, 'A senha inicial deve ter pelo menos 12 caracteres.')
    .max(72, 'A senha inicial deve ter no máximo 72 caracteres.'),
  role: z.enum(['secretary', 'finance', 'teacher', 'student', 'parent']),
});

export const profileUpdateSchema = z.object({
  user_id: z.string().uuid(),
  email: z.string().trim().email('Informe um e-mail válido.').max(254),
  full_name: z.string().trim().min(2, 'Informe o nome completo.').max(120),
  role: z.enum(['admin', 'secretary', 'finance', 'teacher', 'student', 'parent']),
  active: z.boolean(),
  password: z.string()
    .min(12, 'A nova senha deve ter pelo menos 12 caracteres.')
    .max(72, 'A nova senha deve ter no máximo 72 caracteres.')
    .optional(),
});

export const schoolSchema = z.object({
  name: z.string().trim().min(2).max(160),
  cnpj: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const classSchema = z.object({
  name: z.string().trim().min(1).max(100),
  grade_level: z.coerce.number().int().positive(),
  academic_year: z.coerce.number().int().min(2020).max(2100),
  shift: z.enum(CLASS_SHIFT_VALUES),
});

export const subjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().max(20).optional(),
  workload_hours: z.coerce.number().int().positive().max(2000),
});

export const enrollmentSchema = z.object({
  student_id: z.string().uuid(),
  class_id: z.string().uuid(),
  enrollment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const optionalDate = z.union([
  z.literal(''),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD.'),
]).optional();

export const studentSchema = z.object({
  full_name: z.string().trim().min(2, 'Informe o nome completo.').max(200),
  preferred_name: z.string().trim().max(80).optional(),
  email: z.union([z.literal(''), z.string().trim().email('E-mail do aluno inválido.')]).optional(),
  gender: z.string().trim().max(40).optional(),
  birth_date: optionalDate,
  birth_place: z.string().trim().max(120).optional(),
  nationality: z.string().trim().max(80).optional(),
  identity_document: z.string().trim().max(80).optional(),
  address: z.string().trim().max(240).optional(),
  city: z.string().trim().max(100).optional(),
  guardian_name: z.string().trim().max(160).optional(),
  guardian_relationship: z.string().trim().max(60).optional(),
  guardian_phone: z.string().trim().max(40).optional(),
  guardian_email: z.union([z.literal(''), z.string().trim().email('E-mail do responsável inválido.')]).optional(),
  emergency_contact_name: z.string().trim().max(160).optional(),
  emergency_contact_phone: z.string().trim().max(40).optional(),
  previous_school: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const guardianSchema = z.object({
  parent_id: z.string().uuid(),
  student_id: z.string().uuid(),
  relationship: z.string().trim().min(2).max(50),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(3).max(5000),
  audience: z.enum(['all', 'admin', 'teacher', 'student', 'parent', 'class']),
  class_id: z.string().uuid().optional(),
}).refine((value) => value.audience !== 'class' || Boolean(value.class_id), {
  message: 'Selecione uma turma para uma comunicação direcionada.',
  path: ['class_id'],
});

export const paymentSchema = z.object({
  student_id: z.string().uuid(),
  amount: z.coerce.number().int().positive().max(999999999999),
  payment_method: z.enum(['cash', 'bank_transfer', 'mobile_money', 'check', 'other']),
  purpose: z.string().trim().min(2).max(120),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference: z.string().trim().max(120).optional(),
});

export const expenseSchema = z.object({
  category: z.enum(['salaries', 'utilities', 'supplies', 'maintenance', 'transport', 'food', 'other']),
  payee: z.string().trim().max(160).optional(),
  description: z.string().trim().min(2).max(200),
  amount: z.coerce.number().int().positive().max(999999999999),
  payment_method: z.enum(['cash', 'bank_transfer', 'mobile_money', 'check', 'other']),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference: z.string().trim().max(120).optional(),
});
