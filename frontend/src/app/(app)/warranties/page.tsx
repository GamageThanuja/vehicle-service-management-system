'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatDate } from '@/lib/utils';
import type { Customer, Paginated, Vehicle } from '@/types';

interface Warranty {
  id: string;
  code: string;
  type: string;
  status: string;
  description: string;
  expiryDate: string;
  customer?: { firstName: string; lastName: string };
  vehicle?: { registrationNumber: string } | null;
}

export default function WarrantiesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [claiming, setClaiming] = useState<Warranty | null>(null);
  const [claimNotes, setClaimNotes] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ type: 'SERVICE', customerId: '', vehicleId: '', description: '', expiryDate: '' });

  const { data: customers } = useQuery({
    queryKey: ['customers', 'all-for-select'],
    queryFn: () => apiGet<Paginated<Customer>>('/customers', { limit: 100 }),
  });
  const { data: vehicles } = useQuery({
    queryKey: ['vehicles', 'for-wty', form.customerId],
    queryFn: () => apiGet<Paginated<Vehicle & { customerId: string }>>('/vehicles', { limit: 100, customerId: form.customerId || undefined }),
    enabled: !!form.customerId,
  });

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiPost('/warranties', body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['warranties'] }); setOpen(false); },
    meta: { successMessage: 'Warranty registered' },
  });
  const claim = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => apiPatch(`/warranties/${id}/claim`, { claimNotes: notes }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['warranties'] }); setClaiming(null); setClaimNotes(''); },
    meta: { successMessage: 'Warranty claim filed' },
  });
  const voidW = useMutation({
    mutationFn: (id: string) => apiPatch(`/warranties/${id}/void`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['warranties'] }),
    meta: { successMessage: 'Warranty voided' },
  });
  const reactivate = useMutation({
    mutationFn: (id: string) => apiPatch(`/warranties/${id}/reactivate`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['warranties'] }),
    meta: { successMessage: 'Warranty recalled (reactivated)' },
  });

  async function submit() {
    setError('');
    if (!form.customerId || !form.description || !form.expiryDate) { setError('Customer, description and expiry are required.'); return; }
    try {
      await create.mutateAsync({
        type: form.type, customerId: form.customerId, vehicleId: form.vehicleId || undefined,
        description: form.description, expiryDate: new Date(form.expiryDate).toISOString(),
      });
    } catch (e) { setError(apiErrorMessage(e)); }
  }

  const columns: Column<Warranty>[] = [
    { header: 'Code', cell: (w) => <span className="font-mono text-xs">{w.code}</span> },
    { header: 'Type', cell: (w) => <Badge tone="info">{w.type}</Badge> },
    { header: 'Customer', cell: (w) => (w.customer ? `${w.customer.firstName} ${w.customer.lastName}` : '—') },
    { header: 'Vehicle', cell: (w) => w.vehicle?.registrationNumber ?? '—' },
    { header: 'Description', cell: (w) => <span className="text-sm">{w.description}</span> },
    { header: 'Expires', cell: (w) => formatDate(w.expiryDate) },
    { header: 'Status', cell: (w) => <Badge tone={statusTone(w.status)}>{w.status}</Badge> },
  ];

  return (
    <div>
      <PageHeader
        title="Warranty Management"
        description="Service & spare-part warranties with expiration tracking"
        action={<Button onClick={() => { setForm({ type: 'SERVICE', customerId: '', vehicleId: '', description: '', expiryDate: '' }); setError(''); setOpen(true); }}><Plus className="h-4 w-4" /> New Warranty</Button>}
      />
      <ResourceList<Warranty>
        endpoint="/warranties"
        queryKey="warranties"
        columns={columns}
        searchPlaceholder="Search warranties…"
        rowActions={(w) =>
          ['ACTIVE', 'CLAIMED'].includes(w.status) ? (
            <>
              {w.status === 'ACTIVE' && (
                <Button variant="ghost" size="sm" onClick={() => setClaiming(w)}>
                  <ShieldCheck className="h-4 w-4 text-primary" /> Claim
                </Button>
              )}
              <Button variant="ghost" size="icon" aria-label="Void" onClick={() => voidW.mutate(w.id)}>
                <Ban className="h-4 w-4 text-destructive" />
              </Button>
            </>
          ) : w.status === 'VOID' ? (
            <Button variant="ghost" size="sm" onClick={() => reactivate.mutate(w.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Reactivate
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )
        }
      />

      <Dialog open={open} onClose={() => setOpen(false)} title="New Warranty">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                <option value="SERVICE">Service</option>
                <option value="PART">Spare Part</option>
              </Select>
            </Field>
            <Field label="Expiry Date" required>
              <Input type="date" value={form.expiryDate} onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))} />
            </Field>
          </div>
          <Field label="Customer" required>
            <Select value={form.customerId} onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value, vehicleId: '' }))}>
              <option value="">Select customer…</option>
              {customers?.items.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
            </Select>
          </Field>
          <Field label="Vehicle">
            <Select value={form.vehicleId} onChange={(e) => setForm((f) => ({ ...f, vehicleId: e.target.value }))} disabled={!form.customerId}>
              <option value="">{form.customerId ? 'Optional — select vehicle' : 'Choose customer first'}</option>
              {vehicles?.items.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} · {v.make} {v.model}</option>)}
            </Select>
          </Field>
          <Field label="Description" required>
            <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. 12-month warranty on brake pad replacement" />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={create.isPending}>Create warranty</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={!!claiming} onClose={() => setClaiming(null)} title={`Claim Warranty — ${claiming?.code}`} className="max-w-md">
        <div className="space-y-4">
          <Field label="Claim notes" required>
            <Input value={claimNotes} onChange={(e) => setClaimNotes(e.target.value)} placeholder="Describe the claim…" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setClaiming(null)}>Cancel</Button>
            <Button onClick={() => claiming && claimNotes && claim.mutate({ id: claiming.id, notes: claimNotes })} disabled={claim.isPending}>
              File claim
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
