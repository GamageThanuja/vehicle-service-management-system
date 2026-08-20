'use client';

import { Printer } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Column, ResourceList } from '@/components/resource-list';
import { api } from '@/lib/api';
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

async function reprint(id: string, code: string) {
  try {
    const res = await api.get(`/sales/${id}/receipt`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${code}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Receipt ${code}.pdf downloaded`);
  } catch {
    toast.error('Failed to download receipt');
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

export default function SalesHistoryPage() {
  return (
    <div>
      <PageHeader title="Sales History" description="Completed point-of-sale transactions" />
      <ResourceList<Sale>
        endpoint="/sales"
        queryKey="sales-history"
        columns={columns}
        searchPlaceholder="Search by receipt code…"
        rowActions={(s) => (
          <Button variant="outline" size="sm" onClick={() => reprint(s.id, s.code)}>
            <Printer className="h-4 w-4" /> Receipt
          </Button>
        )}
      />
    </div>
  );
}
