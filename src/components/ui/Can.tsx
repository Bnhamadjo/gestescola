import type { ReactNode } from 'react';
import type { AppRole } from '@/types/app';

type CanProps = {
  role: AppRole[];
  currentRole: AppRole | null | undefined;
  children: ReactNode;
  fallback?: ReactNode;
};

export function Can({ role, currentRole, children, fallback = null }: CanProps) {
  if (!currentRole || !role.includes(currentRole)) return fallback;
  return children;
}