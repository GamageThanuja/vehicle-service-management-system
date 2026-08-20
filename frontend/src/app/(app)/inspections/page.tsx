'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatDate } from '@/lib/utils';
import type { Paginated, Vehicle } from '@/types';

interface InspectionItem {
  category: string;
  label: string;
  result: string;
  notes?: string | null;
}
interface Inspection {
  id: string;
  code: string;
  status: string;
  odometer?: number | null;
  summary?: string | null;
  vehicleId: string;
  createdAt: string;
  vehicle?: { registrationNumber: string; make: string; model: string };
  items?: InspectionItem[];
  _count?: { items: number };
}

const RESULTS = ['PASS', 'ADVISORY', 'FAIL', 'NOT_APPLICABLE'];

/** A sensible starting checklist — every row is editable before saving. */
const DEFAULT_ITEMS: InspectionItem[] = [
  { category: 'Brakes', label: 'Front pads', result: 'PASS' },
  { category: 'Brakes', label: 'Rear pads', result: 'PASS' },
  { category: 'Tyres', label: 'Tread depth', result: 'PASS' },
  { category: 'Fluids', label: 'Engine oil', result: 'PASS' },
  { category: 'Lights', label: 'Headlights & indicators', result: 'PASS' },
  { category: 'Suspension', label: 'Shock absorbers', result: 'PASS' },
];

export default function InspectionsPage() {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Inspection | null>(null);
  const [deleting, setDeleting] = useState<Inspection | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [odometer, setOdometer] = useState('');
  const [summary, setSummary] = useState('');
  const [items, setItems] = useState<InspectionItem[]>(DEFAULT_ITEMS);
  const [error, setError] = useState('');

  const invalidate = () => qc.invalidateQueries({ queryKey: ['inspections'] });

  const { data: vehicles } = useQuery({
    queryKey: ['vehicles', 'for-inspection'],
    queryFn: () => apiGet<Paginated<Vehicle>>('/vehicles', { limit: 100 }),
    enabled: formOpen,
  });

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editing ? apiPatch(`/inspections/${editing.id}`, body) : apiPost('/inspections', body),
    onSuccess: () => {
      invalidate();
      setFormOpen(false);
    },
    meta: { successMessage: editing ? 'Inspection updated' : 'Inspection created' },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/inspections/${id}`),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
    },
    meta: { successMessage: 'Inspection archived' },
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'approve' | 'reject' }) =>
      apiPost(`/inspections/${id}/${action}`, {}),
    onSuccess: invalidate,
    meta: { successMessage: 'Inspection updated' },
  });

  function openCreate() {
    setEditing(null);
    setVehicleId('');
    setOdometer('');
    setSummary('');
    setItems(DEFAULT_ITEMS);
    setError('');
    setFormOpen(true);
  }

  async function openEdit(i: Inspection) {
    setEditing(i);
    setError('');
    setVehicleId(i.vehicleId);
    setOdometer(i.odometer ? String(i.odometer) : '');
    setSummary(i.summary ?? '');
    setFormOpen(true);
    // The list rows are trimmed, so pull the full record for its checklist.
    try {
      const full = await apiGet<Inspection>(`/inspections/${i.id}`);
      setItems(
        full.items && full.items.length
          ? full.items.map((it) => ({
              category: it.category,
              label: it.label,
              result: it.result,
              notes: it.notes ?? '',
            }))
          : [],
      );
    } catch {
      setItems([]);
    }
  }

  async function submit() {
    setError('');
    if (!vehicleId) {
      setError('Select a vehicle.');
      return;
    }
    const clean = items.filter((i) => i.category.trim() && i.label.trim());
    try {
      await save.mutateAsync({
        ...(editing ? {} : { vehicleId }),
        odometer: odometer ? Number(odometer) : undefined,
        summary: summary.trim() || undefined,
        items: clean.length
          ? clean.map((i) => ({
              category: i.category.trim(),
              label: i.label.trim(),
              result: i.result,
              notes: i.notes?.trim() || undefined,
            }))
          : undefined,
      });
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const setItem = (idx: number, patch: Partial<InspectionItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const columns: Column<Inspection>[] = [
    { header: 'Code', cell: (i) => <span className="font-mono text-xs">{i.code}</span> },
    {
      header: 'Vehicle',
      cell: (i) =>
        i.vehicle ? `${i.vehicle.registrationNumber} · ${i.vehicle.make} ${i.vehicle.model}` : '—',
    },
    { header: 'Odometer', cell: (i) => (i.odometer ? `${i.odometer.toLocaleString()} km` : '—') },
    { header: 'Status', cell: (i) => <Badge tone={statusTone(i.status)}>{i.status}</Badge> },
    { header: 'Created', cell: (i) => formatDate(i.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        title="Inspections"
        description="Digital inspections and approval workflow"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Inspection
          </Button>
        }
      />
      <ResourceList<Inspection>
        endpoint="/inspections"
        queryKey="inspections"
        columns={columns}
        searchPlaceholder="Search by inspection code…"
        rowActions={(i) => (
          <div className="flex items-center gap-1">
            {i.status === 'DRAFT' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => act.mutate({ id: i.id, action: 'submit' })}
              >
                <Send className="h-4 w-4" /> Submit
              </Button>
            )}
            {i.status === 'SUBMITTED' && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => act.mutate({ id: i.id, action: 'approve' })}
                >
                  <Check className="h-4 w-4 text-emerald-600" /> Approve
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => act.mutate({ id: i.id, action: 'reject' })}
                >
                  <X className="h-4 w-4 text-destructive" /> Reject
                </Button>
              </>
            )}
            {i.status !== 'APPROVED' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(i)}
                aria-label="Edit inspection"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleting(i)}
              aria-label="Archive inspection"
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )}
      />

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Inspection — ${editing.code}` : 'New Inspection'}
        className="max-w-3xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {editing ? 'Save changes' : 'Create inspection'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle" required>
              <Select
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  if (error) setError('');
                }}
                disabled={!!editing}
              >
                <option value="">Select vehicle…</option>
                {vehicles?.items.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} · {v.make} {v.model}
                  </option>
                ))}
                {editing && !vehicles && <option value={vehicleId}>Current vehicle</option>}
              </Select>
            </Field>
            <Field label="Odometer (km)">
              <Input
                type="number"
                value={odometer}
                onChange={(e) => setOdometer(e.target.value)}
                placeholder="e.g. 52000"
              />
            </Field>
          </div>

          <Field label="Summary">
            <Textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Overall condition and recommendations…"
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">Checklist</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems((prev) => [...prev, { category: '', label: '', result: 'PASS' }])
                }
              >
                <Plus className="h-4 w-4" /> Add row
              </Button>
            </div>
            <div className="space-y-2">
              {items.length === 0 && (
                <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  No checklist rows. Add one to record findings.
                </p>
              )}
              {items.map((it, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 items-center gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_1.4fr_auto_auto]"
                >
                  <Input
                    value={it.category}
                    onChange={(e) => setItem(idx, { category: e.target.value })}
                    placeholder="Category"
                    className="h-9"
                  />
                  <Input
                    value={it.label}
                    onChange={(e) => setItem(idx, { label: e.target.value })}
                    placeholder="Item checked"
                    className="h-9"
                  />
                  <Select
                    value={it.result}
                    onChange={(e) => setItem(idx, { result: e.target.value })}
                    className="h-9 w-full sm:w-36"
                  >
                    {RESULTS.map((r) => (
                      <option key={r} value={r}>
                        {r.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove row"
                  >
                    <X className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Archive inspection?"
        message={`${deleting?.code ?? ''} will be hidden from the list. This can be undone by an administrator.`}
        confirmLabel="Archive"
      />
    </div>
  );
}
