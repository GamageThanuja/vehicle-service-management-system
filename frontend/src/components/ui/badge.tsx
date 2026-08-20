import * as React from 'react';
import { cn } from '@/lib/utils';

const tones: Record<string, string> = {
  default: 'bg-muted text-muted-foreground',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  info: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  danger: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

export function Badge({
  tone = 'default',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

// Maps common domain statuses to badge tones.
export function statusTone(status: string): keyof typeof tones {
  const s = status.toUpperCase();
  if (['COMPLETED', 'DELIVERED', 'PAID', 'APPROVED', 'PRESENT'].includes(s)) return 'success';
  if (['IN_PROGRESS', 'QUALITY_CHECK', 'PARTIALLY_PAID', 'SUBMITTED', 'CONFIRMED'].includes(s)) return 'info';
  if (['WAITING_PARTS', 'OVERDUE', 'SCHEDULED', 'DRAFT', 'PENDING'].includes(s)) return 'warning';
  if (['CANCELLED', 'VOID', 'REJECTED', 'NO_SHOW', 'FAILED'].includes(s)) return 'danger';
  return 'default';
}
