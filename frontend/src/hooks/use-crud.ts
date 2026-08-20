'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiPatch, apiPost } from '@/lib/api';

/**
 * Standard create/update/delete mutations for a REST resource that invalidate
 * the resource's list query on success.
 */
export function useCrud<TInput>(endpoint: string, queryKey: string, label = 'Record') {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: [queryKey] });

  const create = useMutation({
    mutationFn: (data: TInput) => apiPost(endpoint, data),
    onSuccess: invalidate,
    meta: { successMessage: `${label} created` },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<TInput> }) =>
      apiPatch(`${endpoint}/${id}`, data),
    onSuccess: invalidate,
    meta: { successMessage: `${label} updated` },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`${endpoint}/${id}`),
    onSuccess: invalidate,
    meta: { successMessage: `${label} removed` },
  });

  const restore = useMutation({
    mutationFn: (id: string) => apiPatch(`${endpoint}/${id}/restore`, {}),
    onSuccess: invalidate,
    meta: { successMessage: `${label} restored` },
  });

  return { create, update, remove, restore, invalidate };
}

export function apiErrorMessage(err: unknown): string {
  const e = err as { response?: { data?: { message?: string | string[] } } };
  const msg = e?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg ?? 'Something went wrong. Please try again.';
}
