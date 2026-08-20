'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { apiGet, apiPatch } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { toast } from '@/store/toast';
import { cn } from '@/lib/utils';

interface BoardOrder {
  id: string;
  code: string;
  customer?: { firstName: string; lastName: string };
  vehicle?: { registrationNumber: string; make: string; model: string };
  mechanic?: { user: { firstName: string; lastName: string } } | null;
  bay?: { code: string; name: string } | null;
}
interface BoardColumn {
  status: string;
  orders: BoardOrder[];
}

const LABELS: Record<string, string> = {
  OPEN: 'Waiting',
  IN_PROGRESS: 'In Service',
  WAITING_PARTS: 'Waiting for Parts',
  QUALITY_CHECK: 'Quality Check',
  COMPLETED: 'Ready for Collection',
};

/**
 * Mirrors the server's work-order state machine so the board can grey out drops
 * that would be rejected. The server remains the authority.
 */
const TRANSITIONS: Record<string, string[]> = {
  OPEN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['WAITING_PARTS', 'QUALITY_CHECK', 'CANCELLED'],
  WAITING_PARTS: ['IN_PROGRESS', 'CANCELLED'],
  QUALITY_CHECK: ['IN_PROGRESS', 'COMPLETED'],
  COMPLETED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export default function WorkflowPage() {
  const qc = useQueryClient();
  const [dragging, setDragging] = useState<{ id: string; from: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['workflow-board'],
    queryFn: () => apiGet<BoardColumn[]>('/work-orders/board'),
    refetchInterval: 15000,
  });

  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string; from: string }) =>
      apiPatch(`/work-orders/${id}/status`, { status }),
    // Move the card immediately, then roll back if the server refuses.
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['workflow-board'] });
      const previous = qc.getQueryData<BoardColumn[]>(['workflow-board']);
      qc.setQueryData<BoardColumn[]>(['workflow-board'], (old) => {
        if (!old) return old;
        const card = old.flatMap((c) => c.orders).find((o) => o.id === id);
        if (!card) return old;
        return old.map((col) => ({
          ...col,
          orders:
            col.status === status
              ? [card, ...col.orders.filter((o) => o.id !== id)]
              : col.orders.filter((o) => o.id !== id),
        }));
      });
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(['workflow-board'], ctx.previous);
      toast.error(apiErrorMessage(err));
    },
    onSuccess: (_d, { status }) => {
      toast.success(`Moved to ${LABELS[status] ?? status.replace(/_/g, ' ')}`);
      qc.invalidateQueries({ queryKey: ['work-orders'] });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workflow-board'] }),
    meta: { successMessage: null },
  });

  function canDrop(to: string) {
    if (!dragging) return false;
    if (dragging.from === to) return false;
    return (TRANSITIONS[dragging.from] ?? []).includes(to);
  }

  function handleDrop(to: string) {
    if (dragging && canDrop(to)) {
      move.mutate({ id: dragging.id, status: to, from: dragging.from });
    }
    setDragging(null);
    setDropTarget(null);
  }

  /** Keyboard fallback: move a focused card with the arrow keys. */
  function handleKey(e: React.KeyboardEvent, order: BoardOrder, from: string) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const columns = (data ?? []).map((c) => c.status);
    const idx = columns.indexOf(from);
    const to = columns[idx + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!to || !(TRANSITIONS[from] ?? []).includes(to)) return;
    e.preventDefault();
    move.mutate({ id: order.id, status: to, from });
  }

  return (
    <div>
      <PageHeader
        title="Service Workflow"
        description="Live status board — auto-refreshes every 15s"
      />
      <p className="mb-3 text-xs text-muted-foreground">
        Drag a job card to another column to update its status, or focus a card and use the arrow
        keys. Only transitions the workshop allows are accepted.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {(data ?? []).map((col) => {
          const allowed = canDrop(col.status);
          const isTarget = dropTarget === col.status;
          return (
            <div key={col.status} className="flex flex-col">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">{LABELS[col.status] ?? col.status}</h3>
                <Badge tone={statusTone(col.status)}>{col.orders.length}</Badge>
              </div>
              <div
                onDragOver={(e) => {
                  if (!allowed) return;
                  e.preventDefault();
                  setDropTarget(col.status);
                }}
                onDragLeave={() => setDropTarget((t) => (t === col.status ? null : t))}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(col.status);
                }}
                className={cn(
                  'flex min-h-[140px] flex-col gap-2 rounded-lg p-2 transition-colors',
                  isTarget && allowed
                    ? 'bg-primary/10 ring-2 ring-primary/40'
                    : dragging && allowed
                      ? 'bg-primary/5 ring-1 ring-dashed ring-primary/40'
                      : dragging
                        ? 'bg-muted/20 opacity-60'
                        : 'bg-muted/40',
                )}
              >
                {col.orders.length === 0 && (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                    {dragging && allowed ? 'Drop here' : 'No jobs'}
                  </p>
                )}
                {col.orders.map((o) => (
                  <Card
                    key={o.id}
                    draggable
                    tabIndex={0}
                    role="button"
                    aria-label={`${o.code}, ${LABELS[col.status] ?? col.status}. Use arrow keys to move.`}
                    onDragStart={() => setDragging({ id: o.id, from: col.status })}
                    onDragEnd={() => {
                      setDragging(null);
                      setDropTarget(null);
                    }}
                    onKeyDown={(e) => handleKey(e, o, col.status)}
                    className={cn(
                      'cursor-grab p-3 shadow-none transition-opacity focus:outline-none focus:ring-2 focus:ring-ring active:cursor-grabbing',
                      dragging?.id === o.id && 'opacity-40',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-mono text-xs text-muted-foreground">{o.code}</div>
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">
                      {o.vehicle ? o.vehicle.registrationNumber : '—'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {o.vehicle ? `${o.vehicle.make} ${o.vehicle.model}` : ''}
                    </div>
                    <div className="mt-1 text-xs">
                      {o.customer ? `${o.customer.firstName} ${o.customer.lastName}` : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                      {o.mechanic && <span>👤 {o.mechanic.user.firstName}</span>}
                      {o.bay && <span>🛠 {o.bay.code}</span>}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {isLoading && <p className="mt-4 text-sm text-muted-foreground">Loading board…</p>}
    </div>
  );
}
