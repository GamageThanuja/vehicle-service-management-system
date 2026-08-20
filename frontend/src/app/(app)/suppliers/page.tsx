'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Pencil, Plus, RotateCcw, RefreshCw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import { toast } from '@/store/toast';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { InventoryItem, Paginated } from '@/types';

interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  rating?: number | null;
  isActive?: boolean;
  _count?: { purchaseOrders: number };
}

interface SupplierForm {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  rating?: number;
}

interface SupplierDetail {
  id: string;
  billed?: number;
  paid?: number;
  outstandingBalance: number;
  payments: { id: string; code: string; method: string; amount: string; paidAt: string }[];
}
interface PaymentResult {
  code: string;
  amount: string;
  supplierName: string;
  outstandingBalance: number;
}

/** Compact figure tile used in the payment dialog header. */
function Summary({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'danger' }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('mt-0.5 text-sm font-bold', tone === 'danger' && 'text-destructive')}>{value}</p>
    </div>
  );
}

export default function SuppliersPage() {
  const qc = useQueryClient();
  const { create, update, remove, restore } = useCrud<SupplierForm>('/suppliers', 'suppliers', 'Supplier');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [paying, setPaying] = useState<Supplier | null>(null);
  const [returning, setReturning] = useState<Supplier | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    method: 'BANK_TRANSFER',
    reference: '',
    notes: '',
  });
  const [ret, setRet] = useState({ inventoryItemId: '', quantity: 1, reason: '' });
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState } = useForm<SupplierForm>();

  const { data: items } = useQuery({
    queryKey: ['inventory', 'for-return'],
    queryFn: () => apiGet<Paginated<InventoryItem>>('/inventory', { limit: 100 }),
  });
  // Pulled while the dialog is open so the cashier can see what is actually owed
  // and what has already been paid before entering an amount.
  const { data: payee } = useQuery({
    queryKey: ['supplier-detail', paying?.id],
    queryFn: () => apiGet<SupplierDetail>(`/suppliers/${paying!.id}`),
    enabled: !!paying,
  });

  const pay = useMutation({
    mutationFn: (b: { id: string; body: Record<string, unknown> }) =>
      apiPost<PaymentResult>(`/suppliers/${b.id}/payments`, b.body),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier-detail'] });
      // The payment also posts to the ledger, so refresh accounting views.
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['accounting-summary'] });
      setPaying(null);
      toast.success(
        `${res.code} · ${formatCurrency(res.amount)} paid to ${res.supplierName} — outstanding now ${formatCurrency(res.outstandingBalance)}`,
      );
    },
    onError: (e) => setError(apiErrorMessage(e)),
    meta: { successMessage: null },
  });
  const doReturn = useMutation({
    mutationFn: (b: { id: string; body: Record<string, unknown> }) => apiPost(`/suppliers/${b.id}/returns`, b.body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['suppliers'] }); qc.invalidateQueries({ queryKey: ['inventory'] }); setReturning(null); },
    meta: { successMessage: 'Return processed' },
  });

  function openCreate() {
    setEditing(null);
    setError('');
    reset({ name: '', contactPerson: '', email: '', phone: '', address: '' });
    setFormOpen(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    setError('');
    reset({
      name: s.name,
      contactPerson: s.contactPerson ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      address: s.address ?? '',
      rating: s.rating ?? undefined,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: SupplierForm) {
    setError('');
    const payload = {
      ...values,
      email: values.email || undefined,
      rating: values.rating ? Number(values.rating) : undefined,
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: payload });
      else await create.mutateAsync(payload);
      setFormOpen(false);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Supplier>[] = [
    { header: 'Code', cell: (s) => <span className="font-mono text-xs">{s.code}</span> },
    { header: 'Name', cell: (s) => <span className="font-medium">{s.name}</span> },
    { header: 'Contact', cell: (s) => s.contactPerson ?? '—' },
    { header: 'Phone', cell: (s) => s.phone ?? '—' },
    { header: 'Rating', cell: (s) => (s.rating ? `${s.rating}/5` : '—') },
    { header: 'POs', cell: (s) => s._count?.purchaseOrders ?? 0 },
  ];

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Vendors and purchase orders"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Supplier
          </Button>
        }
      />
      <ResourceList<Supplier>
        endpoint="/suppliers"
        queryKey="suppliers"
        columns={columns}
        searchPlaceholder="Search suppliers…"
        rowActions={(s) =>
          s.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(s.id)}>
              <RefreshCw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => { setPayForm({ amount: 0, method: 'BANK_TRANSFER', reference: '', notes: '' }); setError(''); setPaying(s); }}>
                <Banknote className="h-4 w-4" /> Pay
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setRet({ inventoryItemId: '', quantity: 1, reason: '' }); setError(''); setReturning(s); }}>
                <RotateCcw className="h-4 w-4" /> Return
              </Button>
              <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(s)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(s)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )
        }
      />

      {/* Supplier payment */}
      <Dialog
        open={!!paying}
        onClose={() => setPaying(null)}
        title={`Pay Supplier — ${paying?.name ?? ''}`}
        description={paying?.code}
        className="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
            <Button variant="outline" onClick={() => setPaying(null)}>Cancel</Button>
            <Button
              onClick={() => {
                setError('');
                if (payForm.amount <= 0) { setError('Enter a payment amount.'); return; }
                if (paying) {
                  pay.mutate({
                    id: paying.id,
                    body: {
                      amount: payForm.amount,
                      method: payForm.method,
                      reference: payForm.reference || undefined,
                      notes: payForm.notes || undefined,
                    },
                  });
                }
              }}
              disabled={pay.isPending}
            >
              {pay.isPending ? 'Recording…' : `Pay ${formatCurrency(payForm.amount || 0)}`}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Summary label="Billed" value={formatCurrency(payee?.billed ?? 0)} />
            <Summary label="Paid to date" value={formatCurrency(payee?.paid ?? 0)} />
            {/* A negative balance means the supplier has been overpaid — that is a credit,
                not a debt, so it is labelled and signed accordingly. */}
            <Summary
              label={(payee?.outstandingBalance ?? 0) < 0 ? 'Credit balance' : 'Outstanding'}
              value={formatCurrency(Math.abs(payee?.outstandingBalance ?? 0))}
              tone={(payee?.outstandingBalance ?? 0) > 0 ? 'danger' : 'ok'}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Amount (Rs)" required>
              <Input
                type="number"
                value={payForm.amount}
                onChange={(e) => { setPayForm((f) => ({ ...f, amount: Number(e.target.value) })); setError(''); }}
                onFocus={(e) => e.currentTarget.select()}
              />
              {(payee?.outstandingBalance ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setPayForm((f) => ({ ...f, amount: payee!.outstandingBalance }))}
                  className="mt-1 text-xs text-primary hover:underline"
                >
                  Pay full outstanding ({formatCurrency(payee!.outstandingBalance)})
                </button>
              )}
            </Field>
            <Field label="Method">
              <Select
                value={payForm.method}
                onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))}
              >
                {['BANK_TRANSFER', 'CASH', 'CARD', 'MOBILE_PAYMENT', 'WALLET'].map((m) => (
                  <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Reference">
              <Input
                value={payForm.reference}
                onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))}
                placeholder="Cheque / transfer no."
              />
            </Field>
            <Field label="Notes">
              <Input
                value={payForm.notes}
                onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </div>

          <p className="rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
            Recorded as an <span className="font-medium text-foreground">Expense</span> under
            <span className="font-medium text-foreground"> Supplier Payments</span> in Accounting.
          </p>

          <div>
            <p className="mb-1.5 text-sm font-medium">Recent payments</p>
            {(payee?.payments ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                <Table>
                  <THead>
                    <TR><TH>Code</TH><TH>Method</TH><TH className="text-right">Amount</TH><TH>Date</TH></TR>
                  </THead>
                  <TBody>
                    {(payee?.payments ?? []).map((p) => (
                      <TR key={p.id}>
                        <TD><span className="font-mono text-xs">{p.code}</span></TD>
                        <TD className="text-xs">{p.method.replace(/_/g, ' ')}</TD>
                        <TD className="text-right">{formatCurrency(p.amount)}</TD>
                        <TD className="text-xs">{formatDate(p.paidAt)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </Dialog>

      {/* Purchase return */}
      <Dialog open={!!returning} onClose={() => setReturning(null)} title={`Return to ${returning?.name}`} className="max-w-md">
        <div className="space-y-4">
          <Field label="Item" required>
            <Select value={ret.inventoryItemId} onChange={(e) => setRet((r) => ({ ...r, inventoryItemId: e.target.value }))}>
              <option value="">Select item…</option>
              {items?.items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.quantity} in stock)</option>)}
            </Select>
          </Field>
          <Field label="Quantity"><Input type="number" min={1} value={ret.quantity} onChange={(e) => setRet((r) => ({ ...r, quantity: Number(e.target.value) }))} /></Field>
          <Field label="Reason"><Input value={ret.reason} onChange={(e) => setRet((r) => ({ ...r, reason: e.target.value }))} placeholder="e.g. Defective batch" /></Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReturning(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                setError('');
                if (!ret.inventoryItemId) { setError('Select an item.'); return; }
                try { await doReturn.mutateAsync({ id: returning!.id, body: { inventoryItemId: ret.inventoryItemId, quantity: ret.quantity, reason: ret.reason || undefined } }); }
                catch (e) { setError(apiErrorMessage(e)); }
              }}
              disabled={doReturn.isPending}
            >
              Process return
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Supplier' : 'New Supplier'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Name" required error={formState.errors.name?.message}>
            <Input {...register('name', { required: 'Required' })} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Contact person">
              <Input {...register('contactPerson')} />
            </Field>
            <Field label="Phone">
              <Input {...register('phone')} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email">
              <Input type="email" {...register('email')} />
            </Field>
            <Field label="Rating (1-5)">
              <Input type="number" min={1} max={5} {...register('rating')} />
            </Field>
          </div>
          <Field label="Address">
            <Input {...register('address')} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create supplier'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate supplier"
        message={`Deactivate "${deleting?.name}"?`}
        confirmLabel="Deactivate"
        loading={remove.isPending}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
