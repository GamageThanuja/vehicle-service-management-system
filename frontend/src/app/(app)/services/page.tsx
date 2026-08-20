'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import { formatCurrency } from '@/lib/utils';

interface Service {
  id: string;
  code: string;
  name: string;
  type: string;
  description?: string | null;
  basePrice: string;
  estimatedMins: number;
  isActive?: boolean;
}

interface ServiceForm {
  name: string;
  description?: string;
  type: string;
  basePrice: number;
  estimatedMins: number;
}

const TYPES = ['PERIODIC', 'REPAIR', 'INSPECTION', 'DIAGNOSTIC', 'BODYWORK', 'OTHER'];

export default function ServicesPage() {
  const { create, update, remove, restore } = useCrud<ServiceForm>('/services', 'services', 'Service');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState<Service | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState } = useForm<ServiceForm>();

  function openCreate() {
    setEditing(null);
    setError('');
    reset({ name: '', description: '', type: 'REPAIR', basePrice: 0, estimatedMins: 60 });
    setFormOpen(true);
  }

  function openEdit(s: Service) {
    setEditing(s);
    setError('');
    reset({
      name: s.name,
      description: s.description ?? '',
      type: s.type,
      basePrice: Number(s.basePrice),
      estimatedMins: s.estimatedMins,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: ServiceForm) {
    setError('');
    const payload = {
      ...values,
      basePrice: Number(values.basePrice),
      estimatedMins: Number(values.estimatedMins),
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: payload });
      else await create.mutateAsync(payload);
      setFormOpen(false);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Service>[] = [
    { header: 'Code', cell: (s) => <span className="font-mono text-xs">{s.code}</span> },
    { header: 'Name', cell: (s) => <span className="font-medium">{s.name}</span> },
    { header: 'Type', cell: (s) => <Badge tone="info">{s.type}</Badge> },
    { header: 'Base Price', cell: (s) => formatCurrency(s.basePrice) },
    { header: 'Est. Time', cell: (s) => `${s.estimatedMins} min` },
  ];

  return (
    <div>
      <PageHeader
        title="Services"
        description="Service catalog and pricing"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Service
          </Button>
        }
      />
      <ResourceList<Service>
        endpoint="/services"
        queryKey="services"
        columns={columns}
        searchPlaceholder="Search services…"
        rowActions={(s) =>
          s.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(s.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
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

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Service' : 'New Service'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Name" required error={formState.errors.name?.message}>
            <Input {...register('name', { required: 'Required' })} />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Type" className="col-span-1">
              <Select {...register('type')}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Base Price (Rs)">
              <Input type="number" step="0.01" {...register('basePrice')} />
            </Field>
            <Field label="Est. Minutes">
              <Input type="number" {...register('estimatedMins')} />
            </Field>
          </div>
          <Field label="Description">
            <Textarea {...register('description')} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create service'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate service"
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
