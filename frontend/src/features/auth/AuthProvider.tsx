import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, type ReactNode } from 'react';
import { api } from '../../lib/api';
import { ME_KEY } from '../../lib/queryClient';
import { AuthContext, type AuthState } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ME_KEY,
    queryFn: api.getMe,
    staleTime: 5 * 60_000,
  });

  const value = useMemo<AuthState>(
    () => ({
      user: data ?? null,
      isLoading: isPending,
      isError,
      retry: () => void refetch(),
      logout: async () => {
        await api.logout();
        queryClient.clear(); // drop every cached list from the previous user
        queryClient.setQueryData(ME_KEY, null);
      },
    }),
    [data, isPending, isError, refetch, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}