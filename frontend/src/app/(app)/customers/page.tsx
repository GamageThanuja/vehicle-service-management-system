'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import { formatDate } from '@/lib/utils';
import type { Customer } from '@/types';

interface CustomerForm {
  firstName: string;
  lastName: string;
  phone: string;
  nic?: string;
  email?: string;
  address?: string;
  city?: string;
  taxId?: string;
}

export default function CustomersPage() {
  const { create, update, remove, restore } = useCrud<CustomerForm>('/customers', 'customers', 'Customer');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState } = useForm<CustomerForm>();

  function openCreate() {
    setEditing(null);
    setError('');
    reset({ firstName: '', lastName: '', phone: '', nic: '', email: '', address: '', city: '', taxId: '' });
    setFormOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setError('');
    reset({
      firstName: c.firstName,
      lastName: c.lastName,
      phone: c.phone,
      nic: c.nic ?? '',
      email: c.email ?? '',
      city: c.city ?? '',
    });
    setFormOpen(true);
  }

  async function onSubmit(values: CustomerForm) {
    setError('');
    const payload = { ...values, email: values.email || undefined };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: payload });
      else await create.mutateAsync(payload);
      setFormOpen(false);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Customer>[] = [
    { header: 'Code', cell: (c) => <span className="font-mono text-xs">{c.code}</span> },
    {
      header: 'Name',
      cell: (c) => (
        <span className="font-medium">
          {c.firstName} {c.lastName}
          {c.isActive === false && <span className="ml-2 text-xs font-normal text-muted-foreground">· inactive</span>}
        </span>
      ),
    },
    { header: 'NIC', cell: (c) => c.nic ?? '—' },
    { header: 'Phone', cell: (c) => c.phone },
    { header: 'Vehicles', cell: (c) => c._count?.vehicles ?? 0 },
    { header: 'Loyalty', cell: (c) => <span className="font-medium text-primary">{c.loyaltyPoints ?? 0} pts</span> },
    { header: 'Joined', cell: (c) => formatDate(c.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Manage customer profiles and history"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Customer
          </Button>
        }
      />
      <ResourceList<Customer>
        endpoint="/customers"
        queryKey="customers"
        columns={columns}
        searchPlaceholder="Search by name, phone, email…"
        rowActions={(c) =>
          c.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(c.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(c)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(c)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )
        }
      />

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Customer' : 'New Customer'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name" required error={formState.errors.firstName?.message}>
              <Input {...register('firstName', { required: 'Required' })} />
            </Field>
            <Field label="Last name" required error={formState.errors.lastName?.message}>
              <Input {...register('lastName', { required: 'Required' })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone" required error={formState.errors.phone?.message}>
              <Input {...register('phone', { required: 'Required' })} />
            </Field>
            <Field label="NIC / Passport">
              <Input {...register('nic')} placeholder="e.g. 199012345678" />
            </Field>
          </div>
          <Field label="Email">
            <Input type="email" {...register('email')} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="City">
              <Input {...register('city')} />
            </Field>
            <Field label="Tax ID">
              <Input {...register('taxId')} />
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
              {editing ? 'Save changes' : 'Create customer'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate customer"
        message={`Deactivate ${deleting?.firstName} ${deleting?.lastName}?`}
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
