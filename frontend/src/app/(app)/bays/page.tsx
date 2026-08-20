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
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';

interface Bay {
  id: string;
  code: string;
  name: string;
  type: string;
  isOccupied?: boolean;
  activeJobs?: number;
  isActive?: boolean;
}

interface BayForm {
  code: string;
  name: string;
  type: string;
  description?: string;
}

const BAY_TYPES = ['General Service', 'Engine Repair', 'Wheel Alignment', 'Electrical Work', 'Body Repair', 'A/C Service'];

export default function BaysPage() {
  const { create, update, remove, restore } = useCrud<BayForm>('/bays', 'bays', 'Bay');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bay | null>(null);
  const [deleting, setDeleting] = useState<Bay | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState } = useForm<BayForm>();

  function openCreate() {
    setEditing(null);
    setError('');
    reset({ code: '', name: '', type: 'General Service', description: '' });
    setFormOpen(true);
  }

  function openEdit(b: Bay) {
    setEditing(b);
    setError('');
    reset({ code: b.code, name: b.name, type: b.type, description: '' });
    setFormOpen(true);
  }

  async function onSubmit(values: BayForm) {
    setError('');
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: values });
      else await create.mutateAsync(values);
      setFormOpen(false);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Bay>[] = [
    { header: 'Code', cell: (b) => <span className="font-mono text-xs">{b.code}</span> },
    { header: 'Name', cell: (b) => <span className="font-medium">{b.name}</span> },
    { header: 'Type', cell: (b) => <Badge tone="info">{b.type}</Badge> },
    {
      header: 'Status',
      cell: (b) =>
        b.isOccupied ? (
          <Badge tone="warning">Occupied ({b.activeJobs})</Badge>
        ) : (
          <Badge tone="success">Available</Badge>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Workshop Bays"
        description="Service bay allocation and occupancy"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Bay
          </Button>
        }
      />
      <ResourceList<Bay>
        endpoint="/bays"
        queryKey="bays"
        columns={columns}
        searchPlaceholder="Search bays…"
        rowActions={(b) =>
          b.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(b.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(b)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(b)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )
        }
      />

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Bay' : 'New Bay'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Code" required error={formState.errors.code?.message}>
              <Input {...register('code', { required: 'Required' })} placeholder="BAY-1" />
            </Field>
            <Field label="Type">
              <Select {...register('type')}>
                {BAY_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Name" required error={formState.errors.name?.message}>
            <Input {...register('name', { required: 'Required' })} placeholder="General Service Bay" />
          </Field>
          <Field label="Description">
            <Input {...register('description')} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create bay'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate bay"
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
