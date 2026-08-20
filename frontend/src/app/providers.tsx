'use client';

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useEffect, useState } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { apiErrorMessage } from '@/hooks/use-crud';
import { toast } from '@/store/toast';

function statusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        },
        // Global success/error toasts for every mutation (CRUD + actions).
        mutationCache: new MutationCache({
          onSuccess: (_data, _vars, _ctx, mutation) => {
            const meta = mutation.options.meta as { successMessage?: string | null } | undefined;
            if (meta && meta.successMessage === null) return; // opt-out
            toast.success(meta?.successMessage ?? 'Done');
          },
          onError: (error, _vars, _ctx, mutation) => {
            const meta = mutation.options.meta as { errorMessage?: string } | undefined;
            toast.error(meta?.errorMessage ?? apiErrorMessage(error));
          },
        }),
        // Surface failed data loads (except auth 401s, which are handled by the client).
        queryCache: new QueryCache({
          onError: (error) => {
            const status = statusOf(error);
            if (status === 401) return;
            toast.error(apiErrorMessage(error));
          },
        }),
      }),
  );

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
