'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Customer, Paginated, Vehicle, WorkOrder } from '@/types';

const STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'QUALITY_CHECK',
  'COMPLETED',
  'DELIVERED',
  'CANCELLED',
];

interface WoForm {
  customerId: string;
  vehicleId: string;
  bayId?: string;
  complaint?: string;
}

export default function WorkOrdersPage() {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [statusFor, setStatusFor] = useState<WorkOrder | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, formState } = useForm<WoForm>();
  const selectedCustomer = watch('customerId');

  const { data: customers } = useQuery({
    queryKey: ['customers', 'all-for-select'],
    queryFn: () => apiGet<Paginated<Customer>>('/customers', { limit: 100 }),
  });
  const { data: vehicles } = useQuery({
    queryKey: ['vehicles', 'for-select', selectedCustomer],
    queryFn: () =>
      apiGet<Paginated<Vehicle & { customerId: string }>>('/vehicles', {
        limit: 100,
        customerId: selectedCustomer || undefined,
      }),
    enabled: !!selectedCustomer,
  });
  const { data: bays } = useQuery({
    queryKey: ['bays', 'for-select'],
    queryFn: () => apiGet<Paginated<{ id: string; code: string; name: string; isOccupied?: boolean }>>('/bays', { limit: 50 }),
  });

  const create = useMutation({
    mutationFn: (data: WoForm) => apiPost('/work-orders', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      setFormOpen(false);
    },
    meta: { successMessage: 'Work order created' },
  });

  const changeStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiPatch(`/work-orders/${id}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      setStatusFor(null);
      setError('');
    },
    onError: (e) => setError(apiErrorMessage(e)),
    meta: { successMessage: 'Work order status updated' },
  });

  function openCreate() {
    setError('');
    reset({ customerId: '', vehicleId: '', complaint: '' });
    setFormOpen(true);
  }

  async function onSubmit(values: WoForm) {
    setError('');
    try {
      await create.mutateAsync({ ...values, bayId: values.bayId || undefined });
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<WorkOrder>[] = [
    { header: 'Code', cell: (w) => <span className="font-mono text-xs">{w.code}</span> },
    { header: 'Customer', cell: (w) => (w.customer ? `${w.customer.firstName} ${w.customer.lastName}` : '—') },
    { header: 'Vehicle', cell: (w) => (w.vehicle ? w.vehicle.registrationNumber : '—') },
    { header: 'Status', cell: (w) => <Badge tone={statusTone(w.status)}>{w.status.replace(/_/g, ' ')}</Badge> },
    { header: 'Total', cell: (w) => formatCurrency(w.total) },
    { header: 'Opened', cell: (w) => formatDate(w.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        title="Work Orders"
        description="Job cards and repair progress"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Work Order
          </Button>
        }
      />
      <ResourceList<WorkOrder>
        endpoint="/work-orders"
        queryKey="work-orders"
        columns={columns}
        searchPlaceholder="Search by work order code…"
        rowActions={(w) => (
          <Button variant="ghost" size="sm" onClick={() => { setError(''); setStatusFor(w); }}>
            <RefreshCw className="h-4 w-4" /> Status
          </Button>
        )}
      />

      {/* Create */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title="New Work Order">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Customer" required error={formState.errors.customerId?.message}>
            <Select {...register('customerId', { required: 'Select a customer' })}>
              <option value="">Select customer…</option>
              {customers?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.firstName} {c.lastName} · {c.phone}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Vehicle" required error={formState.errors.vehicleId?.message}>
            <Select {...register('vehicleId', { required: 'Select a vehicle' })} disabled={!selectedCustomer}>
              <option value="">{selectedCustomer ? 'Select vehicle…' : 'Choose a customer first'}</option>
              {vehicles?.items.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} · {v.make} {v.model}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Workshop Bay">
            <Select {...register('bayId')}>
              <option value="">Unassigned</option>
              {bays?.items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                  {b.isOccupied ? ' (occupied)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Complaint / Reason">
            <Textarea {...register('complaint')} placeholder="Describe the reported issue…" />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Create work order
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Status change */}
      {statusFor && (
        <Dialog
          open
          onClose={() => setStatusFor(null)}
          title={`Update Status — ${statusFor.code}`}
          description={`Current: ${statusFor.status.replace(/_/g, ' ')}`}
          className="max-w-md"
        >
          <div className="grid grid-cols-2 gap-2">
            {STATUSES.filter((s) => s !== statusFor.status).map((s) => (
              <Button
                key={s}
                variant="outline"
                disabled={changeStatus.isPending}
                onClick={() => changeStatus.mutate({ id: statusFor.id, status: s })}
              >
                {s.replace(/_/g, ' ')}
              </Button>
            ))}
          </div>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          <p className="mt-3 text-xs text-muted-foreground">
            Only valid transitions are accepted by the server.
          </p>
        </Dialog>
      )}
    </div>
  );
}
