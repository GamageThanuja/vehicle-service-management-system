'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { apiGet, apiPatch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/utils';

interface Notification { id: string; title: string; body: string; status: string; createdAt: string }
interface LowStock { id: string; name: string; sku: string; quantity: number; reorderLevel: number }

export function NotificationBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: lowStock } = useQuery({
    queryKey: ['low-stock-alerts'],
    queryFn: () => apiGet<LowStock[]>('/inventory/low-stock'),
    refetchInterval: 60000,
  });
  const { data: notifs } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiGet<{ items: Notification[] }>('/notifications', { limit: 10 }).then((r) => r.items),
    refetchInterval: 60000,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiPatch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
    meta: { successMessage: null },
  });

  const unread = (notifs ?? []).filter((n) => n.status !== 'READ').length;
  const badge = unread + (lowStock?.length ?? 0);

  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <Button variant="ghost" size="icon" aria-label="Notifications" onClick={() => setOpen((o) => !o)} className="relative">
        <Bell className="h-5 w-5" />
        {badge > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          <div className="border-b border-border px-4 py-2 text-sm font-semibold">Notifications</div>
          <div className="max-h-96 overflow-y-auto">
            {(lowStock ?? []).map((s) => (
              <div key={s.id} className="flex gap-2 border-b border-border/60 px-4 py-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <div className="text-sm">
                  <div className="font-medium">Low stock: {s.name}</div>
                  <div className="text-xs text-muted-foreground">{s.quantity} left (reorder at {s.reorderLevel})</div>
                </div>
              </div>
            ))}
            {(notifs ?? []).map((n) => (
              <button key={n.id} onClick={() => n.status !== 'READ' && markRead.mutate(n.id)}
                className={cn('flex w-full gap-2 border-b border-border/60 px-4 py-3 text-left hover:bg-muted', n.status !== 'READ' && 'bg-primary/5')}>
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="text-sm">
                  <div className="font-medium">{n.title}</div>
                  <div className="text-xs text-muted-foreground">{n.body}</div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground">{formatDate(n.createdAt)}</div>
                </div>
              </button>
            ))}
            {badge === 0 && (notifs ?? []).length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">You’re all caught up.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
