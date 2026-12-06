export type AppRole = 'super_admin' | 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent';

export type Profile = {
  id: string;
  school_id: string | null;
  role: AppRole;
  full_name: string;
  email: string | null;
};
