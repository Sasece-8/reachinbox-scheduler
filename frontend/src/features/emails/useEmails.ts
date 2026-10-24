import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { EmailListKind } from '../../types/email';

export const PAGE_SIZE = 20;
const REFRESH_MS = 5000; // UI polling only, so rows visibly move from Scheduled to Sent

export function useEmails(kind: EmailListKind, page: number, limit = PAGE_SIZE, q = '') {
  return useQuery({
    queryKey: ['emails', kind, page, limit, q],
    queryFn: () => api.listEmails(kind, page, limit, q),
    refetchInterval: REFRESH_MS,
    placeholderData: keepPreviousData,
  });
}

export function useScheduleEmails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.schedule,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['emails'] }),
  });
}