'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatCurrency } from '@/lib/utils';
import type { Paginated } from '@/types';

interface ServiceLite { id: string; name: string; basePrice: string }
interface Pkg {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  price: string;
  items: { serviceId?: string; quantity: number; service: { name: string } }[];
}

export default function PackagesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Pkg | null>(null);
  const [deleting, setDeleting] = useState<Pkg | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(0);
  const [rows, setRows] = useState<{ serviceId: string; quantity: number }[]>([{ serviceId: '', quantity: 1 }]);

  const { data: packages, isLoading } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiGet<Pkg[]>('/services/packages'),
  });
  const { data: services } = useQuery({
    queryKey: ['services', 'for-pkg'],
    queryFn: () => apiGet<Paginated<ServiceLite>>('/services', { limit: 100 }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['packages'] });

  const save = useMutation({
    mutationFn: (b: Record<string, unknown>) =>
      editing ? apiPatch(`/services/packages/${editing.id}`, b) : apiPost('/services/packages', b),
    onSuccess: () => { invalidate(); setOpen(false); },
    meta: { successMessage: editing ? 'Package updated' : 'Package created' },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/services/packages/${id}`),
    onSuccess: () => { invalidate(); setDeleting(null); },
    meta: { successMessage: 'Package removed' },
  });

  function openCreate() {
    setEditing(null);
    setName(''); setDescription(''); setPrice(0); setRows([{ serviceId: '', quantity: 1 }]); setError('');
    setOpen(true);
  }

  async function openEdit(p: Pkg) {
    setEditing(p);
    setName(p.name);
    setDescription(p.description ?? '');
    setPrice(Number(p.price));
    setError('');
    setOpen(true);
    // The card only carries service names, so fetch the record for its serviceIds.
    try {
      const full = await apiGet<Pkg>(`/services/packages/${p.id}`);
      setRows(full.items.map((i) => ({ serviceId: i.serviceId ?? '', quantity: Number(i.quantity) })));
    } catch {
      setRows([{ serviceId: '', quantity: 1 }]);
    }
  }
  async function submit() {
    setError('');
    const items = rows.filter((r) => r.serviceId).map((r) => ({ serviceId: r.serviceId, quantity: Number(r.quantity) }));
    if (!name || items.length === 0) { setError('Name and at least one service are required.'); return; }
    try {
      await save.mutateAsync({ name, description: description || undefined, price: Number(price), items });
    } catch (e) { setError(apiErrorMessage(e)); }
  }

  return (
    <div>
      <PageHeader
        title="Service Packages"
        description="Bundled service offerings and pricing"
        action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New Package</Button>}
      />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading packages…</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages?.length === 0 && <p className="text-sm text-muted-foreground">No packages yet.</p>}
          {packages?.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold leading-tight">{p.name}</h3>
                  <span className="font-mono text-xs text-muted-foreground">{p.code}</span>
                </div>
                <span className="ml-auto text-lg font-bold">{formatCurrency(p.price)}</span>
              </div>
              {p.description && <p className="mb-2 text-sm text-muted-foreground">{p.description}</p>}
              <ul className="space-y-1 text-sm">
                {p.items.map((it, i) => (
                  <li key={i} className="flex justify-between">
                    <span>{it.service.name}</span>
                    <span className="text-muted-foreground">×{it.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex justify-end gap-1 border-t border-border pt-3">
                <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleting(p)}>
                  <Trash2 className="h-4 w-4 text-destructive" /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title={editing ? `Edit Package — ${editing.code}` : 'New Service Package'} className="max-w-xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Premium Service" /></Field>
            <Field label="Package Price (Rs)"><Input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} /></Field>
          </div>
          <Field label="Description"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-sm font-medium">Included Services</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setRows((r) => [...r, { serviceId: '', quantity: 1 }])}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
            <Table>
              <THead><TR><TH>Service</TH><TH>Qty</TH><TH></TH></TR></THead>
              <TBody>
                {rows.map((row, i) => (
                  <TR key={i}>
                    <TD>
                      <Select value={row.serviceId} onChange={(e) => setRows((rs) => rs.map((r, x) => (x === i ? { ...r, serviceId: e.target.value } : r)))}>
                        <option value="">Select service…</option>
                        {services?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </Select>
                    </TD>
                    <TD><Input className="w-16" type="number" value={row.quantity} onChange={(e) => setRows((rs) => rs.map((r, x) => (x === i ? { ...r, quantity: Number(e.target.value) } : r)))} /></TD>
                    <TD><Button type="button" variant="ghost" size="icon" onClick={() => setRows((rs) => rs.filter((_, x) => x !== i))}><Trash2 className="h-4 w-4 text-destructive" /></Button></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={save.isPending}>{editing ? 'Save changes' : 'Create package'}</Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Remove package?"
        message={`"${deleting?.name ?? ''}" will no longer be offered. Existing job cards are unaffected.`}
        confirmLabel="Remove"
        loading={remove.isPending}
      />
    </div>
  );
}
