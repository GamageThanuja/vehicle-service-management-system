'use client';

import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Toast, useToastStore } from '@/store/toast';

const config = {
  success: { icon: CheckCircle2, cls: 'border-emerald-500/30 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100', iconCls: 'text-emerald-600 dark:text-emerald-400' },
  error: { icon: AlertCircle, cls: 'border-red-500/30 bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-100', iconCls: 'text-red-600 dark:text-red-400' },
  info: { icon: Info, cls: 'border-sky-500/30 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-100', iconCls: 'text-sky-600 dark:text-sky-400' },
} as const;

function ToastItem({ toast }: { toast: Toast }) {
  const remove = useToastStore((s) => s.remove);
  const { icon: Icon, cls, iconCls } = config[toast.type];

  useEffect(() => {
    const id = setTimeout(() => remove(toast.id), 4000);
    return () => clearTimeout(id);
  }, [toast.id, remove]);

  return (
    <div
      role="status"
      className={cn(
        'pointer-events-auto flex w-80 items-start gap-3 rounded-lg border p-3 shadow-lg toast-enter',
        cls,
      )}
    >
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', iconCls)} />
      <p className="flex-1 text-sm font-medium leading-snug">{toast.message}</p>
      <button
        onClick={() => remove(toast.id)}
        className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}
