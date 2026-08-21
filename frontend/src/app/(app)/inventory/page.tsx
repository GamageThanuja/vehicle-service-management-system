'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Boxes, Pencil, Plus, QrCode, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { InventoryImportDialog } from '@/components/inventory-import-dialog';
import { LabelDialog } from '@/components/label-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { ActionMenu } from '@/components/ui/action-menu';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage, useCrud } from '@/hooks/use-crud';
import { cn, formatCurrency } from '@/lib/utils';
import type { InventoryItem, Paginated } from '@/types';

/** Starting points for the vehicle datalists; existing values are merged in at render. */
const VEHICLE_TYPE_SUGGESTIONS = ['Car', 'Van', 'SUV', 'Motorbike', 'Three-wheeler', 'Truck', 'Bus'];
const VEHICLE_BRAND_SUGGESTIONS = [
  'Toyota', 'Nissan', 'Honda', 'Suzuki', 'Mitsubishi', 'Mazda', 'Hyundai', 'Kia',
  'Audi', 'BMW', 'Mercedes-Benz', 'Volkswagen', 'Ford', 'Tata', 'Bajaj', 'TVS',
];

interface ItemForm {
  sku: string;
  name: string;
  vehicleType?: string;
  vehicleBrand?: string;
  itemType?: string;
  itemBrand?: string;
  partNumber?: string;
  oemNumber?: string;
  unit?: string;
  costPrice: number;
  sellPrice: number;
  quantity: number;
  reorderLevel: number;
}

export default function InventoryPage() {
  const qc = useQueryClient();
  const { create, update, remove, restore } = useCrud<ItemForm>('/inventory', 'inventory', 'Item');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [labeling, setLabeling] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState<InventoryItem | null>(null);
  const [error, setError] = useState('');

  // Filters
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleBrand, setVehicleBrand] = useState('');
  const [itemType, setItemType] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [lowStock, setLowStock] = useState(false);

  const { data: itemTypes } = useQuery({ queryKey: ['inventory-item-types'], queryFn: () => apiGet<string[]>('/inventory/item-types') });
  const { data: itemBrands } = useQuery({ queryKey: ['inventory-item-brands'], queryFn: () => apiGet<string[]>('/inventory/item-brands') });
  const { data: vehicleTypes } = useQuery({ queryKey: ['inventory-vehicle-types'], queryFn: () => apiGet<string[]>('/inventory/vehicle-types') });
  const { data: vehicleBrands } = useQuery({ queryKey: ['inventory-vehicle-brands'], queryFn: () => apiGet<string[]>('/inventory/vehicle-brands') });
  const { data: branches } = useQuery({ queryKey: ['branches'], queryFn: () => apiGet<{ id: string; name: string }[]>('/branches') });
  const { data: allItems } = useQuery({ queryKey: ['inventory-picker'], queryFn: () => apiGet<Paginated<InventoryItem>>('/inventory', { limit: 100 }) });

  const adjust = useMutation({
    mutationFn: (b: { id: string; quantity: number; type: string; notes?: string }) =>
      apiPost(`/inventory/${b.id}/adjust`, { quantity: b.quantity, type: b.type, notes: b.notes }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setAdjustOpen(false); },
    meta: { successMessage: 'Stock adjusted' },
  });
  const transfer = useMutation({
    mutationFn: (b: { id: string; toBranchId: string; quantity: number }) => apiPost(`/inventory/${b.id}/transfer`, { toBranchId: b.toBranchId, quantity: b.quantity }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setTransferOpen(false); },
    meta: { successMessage: 'Stock transferred to branch' },
  });

  const activeFilterCount = [vehicleType, vehicleBrand, itemType, itemBrand].filter(Boolean).length + (lowStock ? 1 : 0);

  const { register, handleSubmit, reset, formState } = useForm<ItemForm>();

  function openCreate() {
    setEditing(null); setError('');
    reset({ sku: '', name: '', vehicleType: '', vehicleBrand: '', itemType: '', itemBrand: '', partNumber: '', oemNumber: '', unit: 'pcs', costPrice: 0, sellPrice: 0, quantity: 0, reorderLevel: 5 });
    setFormOpen(true);
  }
  function openEdit(item: InventoryItem) {
    setEditing(item); setError('');
    reset({ sku: item.sku, name: item.name, vehicleType: item.vehicleType ?? '', vehicleBrand: item.vehicleBrand ?? '', itemType: item.itemType ?? '', itemBrand: item.itemBrand ?? '', partNumber: item.partNumber ?? '', oemNumber: item.oemNumber ?? '', unit: 'pcs', costPrice: Number(item.costPrice), sellPrice: Number(item.sellPrice), quantity: item.quantity, reorderLevel: item.reorderLevel });
    setFormOpen(true);
  }
  async function onSubmit(values: ItemForm) {
    setError('');
    const payload = { ...values, costPrice: Number(values.costPrice), sellPrice: Number(values.sellPrice), quantity: Number(values.quantity), reorderLevel: Number(values.reorderLevel) };
    try {
      if (editing) { const { quantity: _q, ...rest } = payload; await update.mutateAsync({ id: editing.id, data: rest }); }
      else await create.mutateAsync(payload);
      setFormOpen(false);
    } catch (e) { setError(apiErrorMessage(e)); }
  }

  const columns: Column<InventoryItem>[] = [
    { header: 'SKU', cell: (i) => <span className="font-mono text-xs">{i.sku}</span> },
    { header: 'Name', cell: (i) => <span className="font-medium">{i.name}{i.isActive === false && <span className="ml-2 text-xs font-normal text-muted-foreground">· inactive</span>}</span> },
    { header: 'Item type', cell: (i) => i.itemType ?? '—' },
    { header: 'Item brand', cell: (i) => i.itemBrand ?? '—' },
    { header: 'Vehicle type', cell: (i) => i.vehicleType ?? '—' },
    { header: 'Vehicle brand', cell: (i) => i.vehicleBrand ?? '—' },
    { header: 'Stock', cell: (i) => (i.quantity <= i.reorderLevel ? <Badge tone="warning">{i.quantity} low</Badge> : <span>{i.quantity}</span>) },
    { header: 'Cost', cell: (i) => formatCurrency(i.costPrice) },
    { header: 'Sell', cell: (i) => formatCurrency(i.sellPrice) },
  ];

  return (
    <div>
      <ResourceList<InventoryItem>
        endpoint="/inventory"
        queryKey="inventory"
        columns={columns}
        searchPlaceholder="Search by name, SKU, part/OEM…"
        params={{
          vehicleType: vehicleType || undefined,
          vehicleBrand: vehicleBrand || undefined,
          itemType: itemType || undefined,
          itemBrand: itemBrand || undefined,
          lowStock: lowStock || undefined,
        }}
        headerFilters={
          <div className="flex flex-wrap items-end gap-3">
            <FilterSelect
              label="Vehicle type"
              value={vehicleType}
              onChange={setVehicleType}
              options={vehicleTypes ?? []}
              allLabel="All vehicle types"
            />
            <FilterSelect
              label="Vehicle brand"
              value={vehicleBrand}
              onChange={setVehicleBrand}
              options={vehicleBrands ?? []}
              allLabel="All vehicle brands"
            />
            <FilterSelect
              label="Item type"
              value={itemType}
              onChange={setItemType}
              options={itemTypes ?? []}
              allLabel="All item types"
            />
            <FilterSelect
              label="Item brand"
              value={itemBrand}
              onChange={setItemBrand}
              options={itemBrands ?? []}
              allLabel="All item brands"
            />

            <label
              className={cn(
                'flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors',
                lowStock ? 'border-primary/40 bg-primary/5 text-foreground' : 'border-input bg-background',
              )}
            >
              <input
                type="checkbox"
                checked={lowStock}
                onChange={(e) => setLowStock(e.target.checked)}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              Low stock only
            </label>

            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                className="h-10"
                onClick={() => {
                  setVehicleType('');
                  setVehicleBrand('');
                  setItemType('');
                  setItemBrand('');
                  setLowStock(false);
                }}
              >
                <X className="h-4 w-4" /> Clear {activeFilterCount}
              </Button>
            )}
          </div>
        }
        headerAction={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4" /> Import Excel</Button>
            <Button variant="outline" onClick={() => { setError(''); setAdjustOpen(true); }}><Boxes className="h-4 w-4" /> Adjust Stock</Button>
            <Button variant="outline" onClick={() => { setError(''); setTransferOpen(true); }}><ArrowLeftRight className="h-4 w-4" /> Transfer</Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4" /> New Item</Button>
          </>
        }
        rowActions={(item) =>
          item.isActive === false ? (
            <Button variant="ghost" size="sm" onClick={() => restore.mutate(item.id)}>
              <RotateCcw className="h-4 w-4 text-emerald-600" /> Restore
            </Button>
          ) : (
            <ActionMenu
              label={`Actions for ${item.name}`}
              items={[
                { label: 'Print label', icon: QrCode, onSelect: () => setLabeling(item) },
                { label: 'Update item', icon: Pencil, onSelect: () => openEdit(item) },
                { label: 'Delete item', icon: Trash2, danger: true, onSelect: () => setDeleting(item) },
              ]}
            />
          )
        }
      />

      {/* Create / Edit */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Item' : 'New Inventory Item'} description={editing ? 'Update part details' : 'Add a spare part to inventory'} className="max-w-2xl">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="SKU" required error={formState.errors.sku?.message}><Input {...register('sku', { required: 'SKU is required' })} /></Field>
            <Field label="Name" required error={formState.errors.name?.message}><Input {...register('name', { required: 'Name is required' })} /></Field>
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium">What is it?</p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Item type">
                <Input list="item-type-list" {...register('itemType')} placeholder="e.g. Motor oil, Oil filter" />
                <datalist id="item-type-list">{(itemTypes ?? []).map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Item brand">
                <Input list="item-brand-list" {...register('itemBrand')} placeholder="e.g. Bosch, Denso" />
                <datalist id="item-brand-list">{(itemBrands ?? []).map((b) => <option key={b} value={b} />)}</datalist>
              </Field>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium">What does it fit?</p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Vehicle type">
                <Input list="vehicle-type-list" {...register('vehicleType')} placeholder="e.g. Car, Van, Motorbike" />
                <datalist id="vehicle-type-list">{VEHICLE_TYPE_SUGGESTIONS.concat((vehicleTypes ?? []).filter((v) => !VEHICLE_TYPE_SUGGESTIONS.includes(v))).map((v) => <option key={v} value={v} />)}</datalist>
              </Field>
              <Field label="Vehicle brand">
                <Input list="vehicle-brand-list" {...register('vehicleBrand')} placeholder="e.g. Toyota, Audi (blank = universal)" />
                <datalist id="vehicle-brand-list">{VEHICLE_BRAND_SUGGESTIONS.concat((vehicleBrands ?? []).filter((v) => !VEHICLE_BRAND_SUGGESTIONS.includes(v))).map((v) => <option key={v} value={v} />)}</datalist>
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Part Number"><Input {...register('partNumber')} /></Field>
            <Field label="OEM Number"><Input {...register('oemNumber')} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Cost Price (Rs)"><Input type="number" step="0.01" {...register('costPrice')} /></Field>
            <Field label="Sell Price (Rs)"><Input type="number" step="0.01" {...register('sellPrice')} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {!editing && <Field label="Opening Qty"><Input type="number" {...register('quantity')} /></Field>}
            <Field label="Reorder Level"><Input type="number" {...register('reorderLevel')} /></Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>{editing ? 'Save changes' : 'Create item'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Adjust stock (with item picker) */}
      {adjustOpen && (
        <AdjustStockModal items={allItems?.items ?? []} onClose={() => setAdjustOpen(false)} loading={adjust.isPending}
          onSubmit={(id, quantity, type, notes) => adjust.mutate({ id, quantity, type, notes })} />
      )}

      {/* Transfer (with item picker) */}
      {transferOpen && (
        <TransferModal items={allItems?.items ?? []} branches={branches ?? []} onClose={() => setTransferOpen(false)} loading={transfer.isPending}
          onSubmit={(id, toBranchId, quantity) => transfer.mutate({ id, toBranchId, quantity })} />
      )}

      {labeling && <LabelDialog open onClose={() => setLabeling(null)} text={labeling.sku} title={labeling.name} subtitle={`SKU ${labeling.sku}`} />}

      <InventoryImportDialog open={importOpen} onClose={() => setImportOpen(false)} branches={branches ?? []} />

      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Deactivate item"
        message={`Deactivate "${deleting?.name}"? It will be hidden from active inventory.`} confirmLabel="Deactivate" loading={remove.isPending}
        onConfirm={async () => { if (deleting) await remove.mutateAsync(deleting.id); setDeleting(null); }} />
    </div>
  );
}

/** Labelled filter dropdown so the toolbar reads as a row of named controls. */
function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  allLabel: string;
}) {
  return (
    <div className="flex w-44 flex-col gap-1">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <Select
        className="h-10 w-full bg-card"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
    </div>
  );
}

function AdjustStockModal({ items, onClose, onSubmit, loading }: { items: InventoryItem[]; onClose: () => void; onSubmit: (id: string, quantity: number, type: string, notes?: string) => void; loading: boolean }) {
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [type, setType] = useState('PURCHASE');
  const [notes, setNotes] = useState('');
  const item = items.find((i) => i.id === itemId);
  const sign = ['SALE', 'CONSUMPTION'].includes(type) ? -1 : 1;
  return (
    <Dialog open onClose={onClose} title="Adjust Stock" className="max-w-md">
      <div className="space-y-4">
        <Field label="Item" required>
          <Select value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Select item…</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.quantity} in stock)</option>)}
          </Select>
        </Field>
        <Field label="Movement type">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="PURCHASE">Purchase (in)</option>
            <option value="RETURN">Return (in)</option>
            <option value="ADJUSTMENT">Adjustment (in)</option>
            <option value="SALE">Sale (out)</option>
            <option value="CONSUMPTION">Consumption (out)</option>
          </Select>
        </Field>
        <Field label="Quantity"><Input type="number" min={1} value={quantity} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQuantity(Number(e.target.value))} /></Field>
        <Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></Field>
        {item && <p className="text-sm text-muted-foreground">New stock will be <strong>{item.quantity + sign * quantity}</strong>.</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => itemId && onSubmit(itemId, sign * quantity, type, notes || undefined)} disabled={loading || !itemId}>{loading ? 'Applying…' : 'Apply'}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function TransferModal({ items, branches, onClose, onSubmit, loading }: { items: InventoryItem[]; branches: { id: string; name: string }[]; onClose: () => void; onSubmit: (id: string, toBranchId: string, quantity: number) => void; loading: boolean }) {
  const [itemId, setItemId] = useState('');
  const [toBranchId, setToBranchId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const item = items.find((i) => i.id === itemId);
  return (
    <Dialog open onClose={onClose} title="Transfer Stock" className="max-w-md">
      <div className="space-y-4">
        <Field label="Item" required>
          <Select value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Select item…</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.quantity} in stock)</option>)}
          </Select>
        </Field>
        <Field label="Destination branch" required>
          <Select value={toBranchId} onChange={(e) => setToBranchId(e.target.value)}>
            <option value="">Select branch…</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label="Quantity"><Input type="number" min={1} max={item?.quantity} value={quantity} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQuantity(Number(e.target.value))} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => itemId && toBranchId && onSubmit(itemId, toBranchId, quantity)} disabled={loading || !itemId || !toBranchId}>{loading ? 'Transferring…' : 'Transfer'}</Button>
        </div>
      </div>
    </Dialog>
  );
}
