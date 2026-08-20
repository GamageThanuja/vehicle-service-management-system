import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Accent rail colours shared by every stat tile in the app. */
export const RAIL = {
  green: 'hsl(var(--accent-green))',
  teal: 'hsl(var(--accent-teal))',
  blue: 'hsl(var(--accent-blue))',
  red: 'hsl(var(--accent-red))',
  amber: 'hsl(var(--chart-4))',
} as const;

export type RailTone = keyof typeof RAIL;

/**
 * Headline metric tile: coloured accent rail, label, large value and a muted icon.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'teal',
  note,
  className,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: RailTone;
  note?: string;
  className?: string;
}) {
  return (
    <Card className={cn('overflow-hidden transition-shadow hover:shadow-md', className)}>
      <div className="flex h-full">
        <span className="w-1 shrink-0" style={{ background: RAIL[tone] }} aria-hidden />
        <CardContent className="flex flex-1 items-start justify-between gap-2 p-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
            <p className="tabular mt-1.5 truncate text-2xl font-bold leading-tight">{value}</p>
            {note && <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>}
          </div>
          {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground/60" />}
        </CardContent>
      </div>
    </Card>
  );
}
