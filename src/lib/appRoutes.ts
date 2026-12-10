import type { Href } from 'expo-router';
import type { AppRole } from '@/types/app';

export const HOME_ROUTE_BY_ROLE: Record<AppRole, Href> = {
  admin: '/(admin)/dashboard',
  secretary: '/(admin)/dashboard',
  finance: '/(admin)/dashboard',
  teacher: '/(teacher)/dashboard',
  student: '/(student)/dashboard',
  parent: '/(parent)/dashboard',
  super_admin: '/(admin)/dashboard',
};
