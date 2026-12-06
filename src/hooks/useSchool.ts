import { useAuthStore } from '@/store/authStore';
export function useSchool() {
  return useAuthStore((state) => state.profile?.school_id ?? null);
}
