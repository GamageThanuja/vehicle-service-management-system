'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Tag, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Card } from '@/components/ui/card';
import { Column, ResourceList } from '@/components/resource-list';
import { apiPost } from '@/lib/api';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import { formatCurrency } from '@/lib/utils';

interface Promotion {
  id: string;
  code: string;
  name: string;
  type: string;
  value: string;
  minPurchase: string;
  usageLimit?: number | null;
  usedCount: number;
  isActive: boolean;
}
interface PromoForm {
  code: string;
  name: string;
  type: string;
  value: number;
  minPurchase?: number;
  startDate?: string;
  endDate?: string;
  usageLimit?: number;
}

export default function PromotionsPage() {
  const { create, update, remove, restore } = useCrud<PromoForm>('/promotions', 'promotions', 'Promotion');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [deleting, setDeleting] = useState<Promotion | null>(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, formState } = useForm<PromoForm>();
  const type = watch('type');

  // Coupon tester
  const [testCode, setTestCode] = useState('');
  const [testAmount, setTestAmount] = useState(10000);
  const [testResult, setTestResult] = useState<string>('');
  const validate = useMutation({
    mutationFn: (b: { code: string; amount: number }) => apiPost<{ discount: number; finalAmount: number; name: string }>('/promotions/validate', b),
    onSuccess: (r) => setTestResult(`✅ ${r.name}: −${formatCurrency(r.discount)} → pay ${formatCurrency(r.finalAmount)}`),
    onError: (e) => setTestResult(`❌ ${apiErrorMessage(e)}`),
    meta: { successMessage: null, errorMessage: '' },
  });

  function openCreate() {
    setEditing(null); setError('');
    reset({ code: '', name: '', type: 'PERCENTAGE', value: 10, minPurchase: 0 });
    setFormOpen(true);
  }
  function openEdit(p: Promotion) {
    setEditing(p); setError('');
    reset({ code: p.code, name: p.name, type: p.type, value: Number(p.value), minPurchase: Number(p.minPurchase), usageLimit: p.usageLimit ?? undefined });
    setFormOpen(true);
  }
  async function onSubmit(values: PromoForm) {
    setError('');
    const payload = {
      ...values,
      value: Number(values.value),
      minPurchase: Number(values.minPurchase ?? 0),
      usageLimit: values.usageLimit ? Number(values.usageLimit) : undefined,
      startDate: values.startDate || undefined,
      endDate: values.endDate || undefined,
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: payload });
      else await create.mutateAsync(payload);
      setFormOpen(false);
    } catch (e) { setError(apiErrorMessage(e)); }
  }

  const columns: Column<Promotion>[] = [
    { header: 'Code', cell: (p) => <span className="font-mono text-xs font-semibold">{p.code}</span> },
    { header: 'Name', cell: (p) => p.name },
    { header: 'Discount', cell: (p) => (p.type === 'PERCENTAGE' ? `${Number(p.value)}%` : formatCurrency(p.value)) },
    { header: 'Min Spend', cell: (p) => formatCurrency(p.minPurchase) },
    { header: 'Used', cell: (p) => `${p.usedCount}${p.usageLimit ? ` / ${p.usageLimit}` : ''}` },
    { header: 'Active', cell: (p) => (p.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>) },
  ];

  return (
    <div>
      <PageHeader
        title="Promotions & Discounts"
        description="Coupon codes and discount campaigns"
        action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New Coupon</Button>}
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Tag className="mb-2 h-5 w-5 text-primary" />
          <Field label="Test coupon code" className="w-40">
            <Input value={testCode} onChange={(e) => setTestCode(e.target.value)} placeholder="e.g. NEWYEAR10" />
          </Field>
          <Field label="Amount (Rs)" className="w-32">
            <Input type="number" value={testAmount} onChange={(e) => setTestAmount(Number(e.target.value))} />
          </Field>
          <Button variant="outline" onClick={() => testCode && validate.mutate({ code: testCode, amount: testAmount })}>
            Validate
          </Button>
          {testResult && <p className="mb-2 text-sm">{testResult}</p>}
        </div>
      </Card>

      <ResourceList<Promotion>
        endpoint="/promotions"
        queryKey="promotions"
        columns={columns}
        searchPlaceholder="Search coupons…"
        rowActions={(p) =>
          p.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(p.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(p)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(p)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )
        }
      />

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Coupon' : 'New Coupon'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Coupon code" required error={formState.errors.code?.message}>
              <Input {...register('code', { required: 'Required' })} placeholder="NEWYEAR10" className="font-mono uppercase" />
            </Field>
            <Field label="Type">
              <Select {...register('type')}>
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FIXED">Fixed (Rs)</option>
              </Select>
            </Field>
          </div>
          <Field label="Name" required error={formState.errors.name?.message}>
            <Input {...register('name', { required: 'Required' })} placeholder="New Year Promotion" />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label={type === 'FIXED' ? 'Amount (Rs)' : 'Percent (%)'}>
              <Input type="number" step="0.01" {...register('value')} />
            </Field>
            <Field label="Min Spend (Rs)">
              <Input type="number" {...register('minPurchase')} />
            </Field>
            <Field label="Usage Limit">
              <Input type="number" {...register('usageLimit')} placeholder="∞" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Start date"><Input type="date" {...register('startDate')} /></Field>
            <Field label="End date"><Input type="date" {...register('endDate')} /></Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create coupon'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Deactivate coupon"
        message={`Deactivate "${deleting?.code}"?`}
        confirmLabel="Deactivate"
        loading={remove.isPending}
        onConfirm={async () => { if (deleting) await remove.mutateAsync(deleting.id); setDeleting(null); }}
      />
    </div>
  );
}
