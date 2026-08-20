'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileCheck2, Plus, Send, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { toast } from '@/store/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Customer, Paginated, Vehicle } from '@/types';

interface Estimate {
  id: string;
  code: string;
  status: string;
  total: string;
  createdAt: string;
  customer?: { firstName: string; lastName: string };
  vehicle?: { registrationNumber: string };
}

interface Line {
  type: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

const TYPES = ['SERVICE', 'LABOR', 'PART'];

export default function EstimatesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [taxRate, setTaxRate] = useState(18);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([{ type: 'SERVICE', description: '', quantity: 1, unitPrice: 0 }]);

  const { data: customers } = useQuery({
    queryKey: ['customers', 'all-for-select'],
    queryFn: () => apiGet<Paginated<Customer>>('/customers', { limit: 100 }),
  });
  const { data: vehicles } = useQuery({
    queryKey: ['vehicles', 'for-est', customerId],
    queryFn: () => apiGet<Paginated<Vehicle & { customerId: string }>>('/vehicles', { limit: 100, customerId: customerId || undefined }),
    enabled: !!customerId,
  });

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitPrice), 0);
    const taxable = Math.max(subtotal - Number(discount), 0);
    const tax = (taxable * Number(taxRate)) / 100;
    return { subtotal, tax, total: taxable + tax };
  }, [lines, discount, taxRate]);

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiPost('/estimates', body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['estimates'] }); setOpen(false); },
    meta: { successMessage: 'Estimate created' },
  });

  const action = useMutation({
    mutationFn: ({ id, verb }: { id: string; verb: string }) => apiPost(`/estimates/${id}/${verb}`),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['estimates'] });
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      const map: Record<string, string> = { send: 'Estimate sent', approve: 'Estimate approved', reject: 'Estimate rejected', convert: 'Converted to work order' };
      toast.success(map[vars.verb] ?? 'Estimate updated');
    },
    meta: { successMessage: null },
  });

  function resetForm() {
    setCustomerId(''); setVehicleId(''); setTaxRate(18); setDiscount(0); setNotes('');
    setLines([{ type: 'SERVICE', description: '', quantity: 1, unitPrice: 0 }]); setError('');
  }
  function updateLine(idx: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  async function submit() {
    setError('');
    if (!customerId || !vehicleId) { setError('Select a customer and vehicle.'); return; }
    const valid = lines.filter((l) => l.description.trim());
    if (valid.length === 0) { setError('Add at least one line item.'); return; }
    try {
      await create.mutateAsync({
        customerId, vehicleId, taxRate: Number(taxRate), discountAmount: Number(discount),
        notes: notes || undefined,
        items: valid.map((l) => ({ type: l.type, description: l.description, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })),
      });
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Estimate>[] = [
    { header: 'Code', cell: (e) => <span className="font-mono text-xs">{e.code}</span> },
    { header: 'Customer', cell: (e) => (e.customer ? `${e.customer.firstName} ${e.customer.lastName}` : '—') },
    { header: 'Vehicle', cell: (e) => e.vehicle?.registrationNumber ?? '—' },
    { header: 'Status', cell: (e) => <Badge tone={statusTone(e.status)}>{e.status}</Badge> },
    { header: 'Total', cell: (e) => formatCurrency(e.total) },
    { header: 'Date', cell: (e) => formatDate(e.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        title="Estimates & Quotations"
        description="Prepare quotes, get approval, and convert to job cards"
        action={<Button onClick={() => { resetForm(); setOpen(true); }}><Plus className="h-4 w-4" /> New Estimate</Button>}
      />
      <ResourceList<Estimate>
        endpoint="/estimates"
        queryKey="estimates"
        columns={columns}
        searchPlaceholder="Search estimates…"
        rowActions={(e) => (
          <>
            {e.status === 'DRAFT' && (
              <Button variant="ghost" size="sm" onClick={() => action.mutate({ id: e.id, verb: 'send' })}>
                <Send className="h-4 w-4" /> Send
              </Button>
            )}
            {e.status === 'SENT' && (
              <>
                <Button variant="ghost" size="sm" onClick={() => action.mutate({ id: e.id, verb: 'approve' })}>
                  <Check className="h-4 w-4 text-emerald-600" /> Approve
                </Button>
                <Button variant="ghost" size="sm" onClick={() => action.mutate({ id: e.id, verb: 'reject' })}>
                  <X className="h-4 w-4 text-destructive" /> Reject
                </Button>
              </>
            )}
            {e.status === 'APPROVED' && (
              <Button variant="ghost" size="sm" onClick={() => action.mutate({ id: e.id, verb: 'convert' })}>
                <FileCheck2 className="h-4 w-4 text-primary" /> Convert
              </Button>
            )}
            {['REJECTED', 'CONVERTED'].includes(e.status) && <span className="text-xs text-muted-foreground">—</span>}
          </>
        )}
      />

      <Dialog open={open} onClose={() => setOpen(false)} title="New Estimate" className="max-w-2xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Customer" required>
              <Select value={customerId} onChange={(e) => { setCustomerId(e.target.value); setVehicleId(''); }}>
                <option value="">Select customer…</option>
                {customers?.items.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
              </Select>
            </Field>
            <Field label="Vehicle" required>
              <Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} disabled={!customerId}>
                <option value="">{customerId ? 'Select vehicle…' : 'Choose customer first'}</option>
                {vehicles?.items.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} · {v.make} {v.model}</option>)}
              </Select>
            </Field>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-sm font-medium">Line Items</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setLines((p) => [...p, { type: 'SERVICE', description: '', quantity: 1, unitPrice: 0 }])}>
                <Plus className="h-3.5 w-3.5" /> Add line
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select className="w-28" value={l.type} onChange={(e) => updateLine(i, { type: e.target.value })}>
                    {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </Select>
                  <Input className="flex-1" placeholder="Description" value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} />
                  <Input className="w-16" type="number" value={l.quantity} onChange={(e) => updateLine(i, { quantity: Number(e.target.value) })} />
                  <Input className="w-24" type="number" placeholder="Rs" value={l.unitPrice} onChange={(e) => updateLine(i, { unitPrice: Number(e.target.value) })} />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setLines((p) => p.filter((_, x) => x !== i))} aria-label="Remove">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Tax Rate (%)"><Input type="number" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} /></Field>
            <Field label="Discount (Rs)"><Input type="number" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>
          </div>
          <Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(totals.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span>- {formatCurrency(discount)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Tax ({taxRate}%)</span><span>{formatCurrency(totals.tax)}</span></div>
            <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>Total</span><span>{formatCurrency(totals.total)}</span></div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Create estimate'}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
