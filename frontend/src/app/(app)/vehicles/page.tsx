'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet } from '@/lib/api';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import type { Customer, Paginated, Vehicle } from '@/types';

interface VehicleForm {
  customerId: string;
  registrationNumber: string;
  make: string;
  model: string;
  vin?: string;
  year?: number;
  color?: string;
  fuelType?: string;
  transmission?: string;
  mileage?: number;
  insuranceProvider?: string;
  insurancePolicyNo?: string;
  insuranceExpiry?: string;
}

const FUELS = ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID', 'LPG', 'CNG', 'OTHER'];
const TRANSMISSIONS = ['MANUAL', 'AUTOMATIC', 'CVT', 'DCT', 'OTHER'];

export default function VehiclesPage() {
  const { create, update, remove, restore } = useCrud<VehicleForm>('/vehicles', 'vehicles', 'Vehicle');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState<Vehicle | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, formState } = useForm<VehicleForm>();
  const selectedMake = watch('make');

  const { data: customers } = useQuery({
    queryKey: ['customers', 'all-for-select'],
    queryFn: () => apiGet<Paginated<Customer>>('/customers', { limit: 100 }),
  });
  const { data: catalog } = useQuery({
    queryKey: ['vehicle-catalog'],
    queryFn: () => apiGet<{ make: string; models: string[] }[]>('/vehicle-catalog'),
  });
  const modelsForMake = catalog?.find((c) => c.make.toLowerCase() === (selectedMake ?? '').toLowerCase())?.models ?? [];

  function openCreate() {
    setEditing(null);
    setError('');
    reset({ customerId: '', registrationNumber: '', make: '', model: '', fuelType: 'PETROL', transmission: 'MANUAL', mileage: 0 });
    setFormOpen(true);
  }

  function openEdit(v: Vehicle & { customerId?: string }) {
    setEditing(v);
    setError('');
    reset({
      customerId: (v as { customerId?: string }).customerId ?? '',
      registrationNumber: v.registrationNumber,
      make: v.make,
      model: v.model,
      year: v.year ?? undefined,
      fuelType: v.fuelType,
      mileage: v.mileage,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: VehicleForm) {
    setError('');
    const payload = {
      ...values,
      year: values.year ? Number(values.year) : undefined,
      mileage: values.mileage ? Number(values.mileage) : 0,
      vin: values.vin || undefined,
      insuranceExpiry: values.insuranceExpiry || undefined,
      insuranceProvider: values.insuranceProvider || undefined,
      insurancePolicyNo: values.insurancePolicyNo || undefined,
    };
    try {
      if (editing) {
        const { customerId: _c, ...rest } = payload;
        await update.mutateAsync({ id: editing.id, data: rest });
      } else {
        await create.mutateAsync(payload);
      }
      setFormOpen(false);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Vehicle>[] = [
    { header: 'Reg. No', cell: (v) => <span className="font-mono text-xs font-medium">{v.registrationNumber}</span> },
    { header: 'Make / Model', cell: (v) => `${v.make} ${v.model}` },
    { header: 'Year', cell: (v) => v.year ?? '—' },
    { header: 'Fuel', cell: (v) => v.fuelType },
    { header: 'Mileage', cell: (v) => `${v.mileage.toLocaleString()} km` },
    { header: 'Owner', cell: (v) => (v.customer ? `${v.customer.firstName} ${v.customer.lastName}` : '—') },
  ];

  return (
    <div>
      <PageHeader
        title="Vehicles"
        description="Registered vehicles and service records"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Vehicle
          </Button>
        }
      />
      <ResourceList<Vehicle>
        endpoint="/vehicles"
        queryKey="vehicles"
        columns={columns}
        searchPlaceholder="Search by reg no, VIN, make…"
        rowActions={(v) =>
          v.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(v.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(v)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(v)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )
        }
      />

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Vehicle' : 'New Vehicle'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {!editing && (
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
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Registration No" required error={formState.errors.registrationNumber?.message}>
              <Input {...register('registrationNumber', { required: 'Required' })} />
            </Field>
            <Field label="VIN">
              <Input {...register('vin')} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Make (brand)" required error={formState.errors.make?.message}>
              <Input list="make-list" {...register('make', { required: 'Required' })} placeholder="e.g. Honda" />
              <datalist id="make-list">{(catalog ?? []).map((c) => <option key={c.make} value={c.make} />)}</datalist>
            </Field>
            <Field label="Model" required error={formState.errors.model?.message}>
              <Input list="model-list" {...register('model', { required: 'Required' })} placeholder="e.g. Vezel" />
              <datalist id="model-list">{modelsForMake.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Year">
              <Input type="number" {...register('year')} />
            </Field>
            <Field label="Fuel">
              <Select {...register('fuelType')}>
                {FUELS.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </Select>
            </Field>
            <Field label="Transmission">
              <Select {...register('transmission')}>
                {TRANSMISSIONS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Mileage (km)">
            <Input type="number" {...register('mileage')} />
          </Field>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Insurance
            </p>
            <div className="grid grid-cols-3 gap-4">
              <Field label="Provider">
                <Input {...register('insuranceProvider')} placeholder="e.g. SLIC" />
              </Field>
              <Field label="Policy No">
                <Input {...register('insurancePolicyNo')} />
              </Field>
              <Field label="Expiry">
                <Input type="date" {...register('insuranceExpiry')} />
              </Field>
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create vehicle'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate vehicle"
        message={`Deactivate vehicle ${deleting?.registrationNumber}?`}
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
