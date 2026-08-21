'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch } from '@/lib/api';
import { fetchPdf } from '@/lib/print';
import { toast } from '@/store/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Invoice } from '@/types';

async function downloadPdf(id: string, code: string, autoPrint = false) {
  try {
    await fetchPdf(`/invoices/${id}/pdf`, `${code}.pdf`, { autoPrint });
    toast.success(autoPrint ? `Sent ${code} to the printer` : `Downloaded ${code}.pdf`);
  } catch {
    toast.error('Failed to generate invoice PDF');
  }
}

const columns: Column<Invoice>[] = [
  { header: 'Code', cell: (i) => <span className="font-mono text-xs">{i.code}</span> },
  {
    header: 'Customer',
    cell: (i) => (i.customer ? `${i.customer.firstName} ${i.customer.lastName}` : '—'),
  },
  {
    header: 'Status',
    cell: (i) => <Badge tone={statusTone(i.status)}>{i.status.replace(/_/g, ' ')}</Badge>,
  },
  { header: 'Total', cell: (i) => formatCurrency(i.total) },
  { header: 'Paid', cell: (i) => formatCurrency(i.amountPaid) },
  { header: 'Date', cell: (i) => formatDate(i.createdAt) },
];

export default function InvoicesPage() {
  const qc = useQueryClient();
  const { data: printing } = useQuery({
    queryKey: ['settings-printing'],
    queryFn: () => apiGet<{ invoice?: { autoPrint?: boolean } }>('/settings/printing'),
    staleTime: 5 * 60_000,
  });
  const autoPrint = !!printing?.invoice?.autoPrint;

  const voidInvoice = useMutation({
    mutationFn: (id: string) => apiPatch(`/invoices/${id}/void`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invoices'] }),
    meta: { successMessage: 'Invoice voided' },
  });
  const unvoidInvoice = useMutation({
    mutationFn: (id: string) => apiPatch(`/invoices/${id}/unvoid`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invoices'] }),
    meta: { successMessage: 'Invoice recall — un-voided' },
  });

  return (
    <div>
      <PageHeader title="Invoices" description="Billing, tax and payment status" />
      <ResourceList<Invoice>
        endpoint="/invoices"
        queryKey="invoices"
        columns={columns}
        searchPlaceholder="Search by invoice code…"
        rowActions={(i) => (
          <>
            <Button variant="outline" size="sm" onClick={() => downloadPdf(i.id, i.code, autoPrint)}>
              <Download className="h-4 w-4" /> {autoPrint ? 'Print' : 'PDF'}
            </Button>
            {i.status === 'VOID' ? (
              <Button variant="ghost" size="sm" onClick={() => unvoidInvoice.mutate(i.id)}>
                <RotateCcw className="h-4 w-4 text-emerald-600" /> Un-void
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => voidInvoice.mutate(i.id)}>
                <Ban className="h-4 w-4 text-destructive" /> Void
              </Button>
            )}
          </>
        )}
      />
    </div>
  );
}
