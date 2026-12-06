import { z } from 'zod';

export const gradeSchema = z.object({
  student_id: z.string().uuid(),
  subject_id: z.string().uuid(),
  class_id: z.string().uuid(),
  term: z.string().min(1).max(20),
  assessment_type: z.string().min(1).max(50),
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
  student_id: z.string().uuid(),
  class_id: z.string().uuid(),
  subject_id: z.string().uuid(),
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

export const schoolSchema = z.object({
  name: z.string().trim().min(2).max(160),
  cnpj: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const classSchema = z.object({
  name: z.string().trim().min(1).max(100),
  grade_level: z.string().trim().min(1).max(50),
  academic_year: z.coerce.number().int().min(2020).max(2100),
  shift: z.string().trim().min(1).max(30),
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
