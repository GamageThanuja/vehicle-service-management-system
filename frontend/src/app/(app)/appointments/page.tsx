'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Plus, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import type { Customer, Paginated, Vehicle } from '@/types';

interface Appointment {
  id: string;
  code: string;
  scheduledAt: string;
  status: string;
  customer?: { firstName: string; lastName: string };
  vehicle?: { registrationNumber: string };
  mechanic?: { user: { firstName: string; lastName: string } } | null;
}

interface ApptForm {
  customerId: string;
  vehicleId: string;
  scheduledAt: string;
  reason?: string;
}

export default function AppointmentsPage() {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, formState } = useForm<ApptForm>();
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

  const create = useMutation({
    mutationFn: (data: ApptForm) =>
      apiPost('/appointments', { ...data, scheduledAt: new Date(data.scheduledAt).toISOString() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['appointments'] });
      setFormOpen(false);
    },
    meta: { successMessage: 'Appointment created' },
  });

  const cancel = useMutation({
    mutationFn: (id: string) => apiDelete(`/appointments/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['appointments'] });
      setCancelling(null);
    },
    meta: { successMessage: 'Appointment cancelled' },
  });

  const restore = useMutation({
    mutationFn: (id: string) => apiPatch(`/appointments/${id}/restore`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['appointments'] }),
    meta: { successMessage: 'Appointment recalled (rescheduled)' },
  });

  function openCreate() {
    setError('');
    reset({ customerId: '', vehicleId: '', scheduledAt: '', reason: '' });
    setFormOpen(true);
  }

  async function onSubmit(values: ApptForm) {
    setError('');
    try {
      await create.mutateAsync(values);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Appointment>[] = [
    { header: 'Code', cell: (a) => <span className="font-mono text-xs">{a.code}</span> },
    {
      header: 'Scheduled',
      cell: (a) => new Date(a.scheduledAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
    },
    { header: 'Customer', cell: (a) => (a.customer ? `${a.customer.firstName} ${a.customer.lastName}` : '—') },
    { header: 'Vehicle', cell: (a) => a.vehicle?.registrationNumber ?? '—' },
    { header: 'Mechanic', cell: (a) => (a.mechanic ? `${a.mechanic.user.firstName} ${a.mechanic.user.lastName}` : 'Unassigned') },
    { header: 'Status', cell: (a) => <Badge tone={statusTone(a.status)}>{a.status.replace(/_/g, ' ')}</Badge> },
  ];

  return (
    <div>
      <PageHeader
        title="Appointments"
        description="Scheduling and mechanic assignment"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Appointment
          </Button>
        }
      />
      <ResourceList<Appointment>
        endpoint="/appointments"
        queryKey="appointments"
        columns={columns}
        searchPlaceholder="Search by appointment code…"
        rowActions={(a) =>
          a.status === 'CANCELLED' ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(a.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Recall
            </Button>
          ) : a.status === 'COMPLETED' ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setCancelling(a)}>
              <Ban className="h-4 w-4 text-destructive" /> Cancel
            </Button>
          )
        }
      />

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title="New Appointment">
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
          <Field label="Scheduled at" required error={formState.errors.scheduledAt?.message}>
            <Input type="datetime-local" {...register('scheduledAt', { required: 'Required' })} />
          </Field>
          <Field label="Reason">
            <Input {...register('reason')} placeholder="e.g. Periodic service" />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Create appointment
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title="Cancel appointment"
        message={`Cancel appointment ${cancelling?.code}?`}
        confirmLabel="Cancel appointment"
        loading={cancel.isPending}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
      />
    </div>
  );
}
