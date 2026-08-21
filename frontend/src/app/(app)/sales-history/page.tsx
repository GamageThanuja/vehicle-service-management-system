'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Printer } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { fetchPdf } from '@/lib/print';
import { toast } from '@/store/toast';
import { formatCurrency } from '@/lib/utils';

interface Sale {
  id: string;
  code: string;
  total: string;
  amountPaid: string;
  changeDue: string;
  paymentMethod?: string | null;
  completedAt?: string | null;
  createdAt: string;
  _count?: { items: number };
}

async function reprint(id: string, code: string, autoPrint = false) {
  try {
    await fetchPdf(`/sales/${id}/receipt`, `${code}.pdf`, { autoPrint });
    toast.success(autoPrint ? `Sent receipt ${code} to the printer` : `Receipt ${code}.pdf downloaded`);
  } catch {
    toast.error('Failed to generate receipt');
  }
}

const columns: Column<Sale>[] = [
  { header: 'Receipt', cell: (s) => <span className="font-mono text-xs">{s.code}</span> },
  {
    header: 'Date',
    cell: (s) => new Date(s.completedAt ?? s.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
  },
  { header: 'Items', cell: (s) => s._count?.items ?? 0 },
  { header: 'Payment', cell: (s) => <Badge tone="info">{(s.paymentMethod ?? '—').replace(/_/g, ' ')}</Badge> },
  { header: 'Total', cell: (s) => <span className="font-medium">{formatCurrency(s.total)}</span> },
  { header: 'Change', cell: (s) => formatCurrency(s.changeDue) },
];

// Voiding restocks the parts, refunds the drawer and reverses the ledger, so it is
// restricted to the same roles the API allows.
const VOID_ROLES = ['SUPER_ADMIN', 'BRANCH_MANAGER'];

export default function SalesHistoryPage() {
  const qc = useQueryClient();
  const { data: printing } = useQuery({
    queryKey: ['settings-printing'],
    queryFn: () => apiGet<{ receipt?: { autoPrint?: boolean } }>('/settings/printing'),
    staleTime: 5 * 60_000,
  });
  const autoPrint = !!printing?.receipt?.autoPrint;
  const role = useAuthStore((s) => s.user?.role);
  const canVoid = !!role && VOID_ROLES.includes(role);
  const [voiding, setVoiding] = useState<Sale | null>(null);

  const voidSale = useMutation({
    mutationFn: (id: string) => apiPost(`/sales/${id}/void`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales-history'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      setVoiding(null);
    },
    meta: { successMessage: 'Sale voided — stock and cash reversed' },
  });

  return (
    <div>
      <PageHeader title="Sales History" description="Completed point-of-sale transactions" />
      <ResourceList<Sale>
        endpoint="/sales"
        queryKey="sales-history"
        columns={columns}
        searchPlaceholder="Search by receipt code…"
        rowActions={(s) => (
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => reprint(s.id, s.code, autoPrint)}>
              <Printer className="h-4 w-4" /> Receipt
            </Button>
            {canVoid && (
              <Button variant="outline" size="sm" onClick={() => setVoiding(s)}>
                <Ban className="h-4 w-4" /> Void
              </Button>
            )}
          </div>
        )}
      />
      <ConfirmDialog
        open={!!voiding}
        onClose={() => setVoiding(null)}
        onConfirm={() => voiding && voidSale.mutate(voiding.id)}
        title={`Void ${voiding?.code ?? ''}`}
        message="This restocks every item on the receipt, refunds the cash drawer and posts a reversing ledger entry. The receipt stays on file for audit. This cannot be undone."
        confirmLabel="Void sale"
        loading={voidSale.isPending}
      />
    </div>
  );
}
