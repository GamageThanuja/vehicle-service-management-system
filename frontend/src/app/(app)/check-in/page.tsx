'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Fuel, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Checklist, ChecklistItem } from '@/components/ui/checklist';
import {
  AckState,
  Acknowledgement,
  emptyAck,
  renderTypedSignature,
  validateAck,
} from '@/components/ui/acknowledgement';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { cn, formatDate } from '@/lib/utils';
import type { Paginated, Vehicle } from '@/types';

interface CheckIn {
  id: string;
  code: string;
  fuelLevel: number;
  odometer?: number | null;
  signatureData?: string | null;
  acknowledgementMethod?: string | null;
  createdAt: string;
  vehicle?: { registrationNumber: string; make: string; model: string };
}

/** These six map to dedicated columns on VehicleCheckIn. */
const CORE_ACCESSORIES = [
  { key: 'spareWheel', label: 'Spare wheel' },
  { key: 'jack', label: 'Jack' },
  { key: 'toolKit', label: 'Tool kit' },
  { key: 'audioSystem', label: 'Audio system' },
  { key: 'dashCamera', label: 'Dash camera' },
  { key: 'floorMats', label: 'Floor mats' },
] as const;

type AccessoryKey = (typeof CORE_ACCESSORIES)[number]['key'];

/** Everything else is stored as JSON, so the list can grow per workshop. */
const EXTRA_ACCESSORY_DEFAULTS = [
  'Wheel spanner',
  'Wheel caps',
  'Warning triangle',
  'First aid kit',
  'Fire extinguisher',
  'Jumper cables',
  'Owner’s manual',
  'Service book',
  'Parcel shelf',
  'Boot cover',
  'Phone charger',
  'Sun shade',
];

const DAMAGE_DEFAULTS = [
  'Front bumper scratch',
  'Rear bumper scratch',
  'Door dent',
  'Windscreen chip',
  'Headlight crack',
  'Tail light crack',
  'Wing mirror damage',
  'Alloy wheel kerb rash',
  'Bonnet scratch',
  'Roof dent',
  'Underbody scrape',
  'Paint fade / peel',
];

const STEPS = ['Vehicle', 'Accessories', 'Damages', 'Acknowledgement'];

const blankCore = (): Record<AccessoryKey, boolean> => ({
  spareWheel: false,
  jack: false,
  toolKit: false,
  audioSystem: false,
  dashCamera: false,
  floorMats: false,
});
const blankList = (labels: string[]): ChecklistItem[] =>
  labels.map((label) => ({ label, present: false }));

export default function CheckInPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');

  const [vehicleId, setVehicleId] = useState('');
  const [odometer, setOdometer] = useState('');
  const [fuelLevel, setFuelLevel] = useState(50);
  const [core, setCore] = useState<Record<AccessoryKey, boolean>>(blankCore);
  const [extras, setExtras] = useState<ChecklistItem[]>(() => blankList(EXTRA_ACCESSORY_DEFAULTS));
  const [damageItems, setDamageItems] = useState<ChecklistItem[]>(() => blankList(DAMAGE_DEFAULTS));
  const [damages, setDamages] = useState('');
  const [notes, setNotes] = useState('');
  const [ack, setAck] = useState<AckState>(emptyAck);

  const { data: vehicles } = useQuery({
    queryKey: ['vehicles', 'for-checkin'],
    queryFn: () => apiGet<Paginated<Vehicle>>('/vehicles', { limit: 100 }),
  });

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiPost('/check-ins', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['check-ins'] });
      setOpen(false);
    },
    meta: { successMessage: 'Vehicle checked in' },
  });

  function reset() {
    setStep(0);
    setVehicleId('');
    setOdometer('');
    setFuelLevel(50);
    setCore(blankCore());
    setExtras(blankList(EXTRA_ACCESSORY_DEFAULTS));
    setDamageItems(blankList(DAMAGE_DEFAULTS));
    setDamages('');
    setNotes('');
    setAck(emptyAck);
    setError('');
  }

  /** Returns an error for the given step, or null when it is complete. */
  function stepError(index: number): string | null {
    if (index === 0 && !vehicleId) return 'Please select a vehicle.';
    if (index === 3) return validateAck(ack);
    return null;
  }

  function next() {
    const err = stepError(step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setError('');
    setStep((s) => Math.max(s - 1, 0));
  }

  async function submit() {
    for (let i = 0; i < STEPS.length; i++) {
      const err = stepError(i);
      if (err) {
        setStep(i);
        setError(err);
        return;
      }
    }
    setError('');

    const checkedExtras = extras.filter((e) => e.present).map((e) => ({ label: e.label, present: true }));
    const checkedDamages = damageItems
      .filter((d) => d.present)
      .map((d) => ({ label: d.label, present: true }));

    // Typed acknowledgements are rendered to an image so they print like a signature.
    const signatureData =
      ack.method === 'SIGNATURE'
        ? ack.signature || undefined
        : ack.method === 'TYPED'
          ? renderTypedSignature(ack.customerName) || undefined
          : undefined;

    // There is no dedicated column for the attestation reason, so it is folded into notes.
    const noteParts = [
      notes.trim(),
      ack.method === 'NOT_PRESENT' ? `Customer not present — ${ack.reason}` : '',
    ].filter(Boolean);

    try {
      await create.mutateAsync({
        vehicleId,
        odometer: odometer ? Number(odometer) : undefined,
        fuelLevel,
        ...core,
        extraAccessories: checkedExtras.length ? checkedExtras : undefined,
        existingDamages: damages.trim() || undefined,
        damageItems: checkedDamages.length ? checkedDamages : undefined,
        notes: noteParts.length ? noteParts.join(' · ') : undefined,
        customerName: ack.customerName.trim() || undefined,
        signatureData,
        acknowledgementMethod: ack.method,
      });
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const damageCount = damageItems.filter((d) => d.present).length;
  const accessoryCount =
    Object.values(core).filter(Boolean).length + extras.filter((e) => e.present).length;

  const columns: Column<CheckIn>[] = [
    { header: 'Code', cell: (c) => <span className="font-mono text-xs">{c.code}</span> },
    {
      header: 'Vehicle',
      cell: (c) =>
        c.vehicle ? `${c.vehicle.registrationNumber} · ${c.vehicle.make} ${c.vehicle.model}` : '—',
    },
    {
      header: 'Fuel',
      cell: (c) => (
        <span className="inline-flex items-center gap-1">
          <Fuel className="h-3.5 w-3.5" />
          {c.fuelLevel}%
        </span>
      ),
    },
    { header: 'Odometer', cell: (c) => (c.odometer ? `${c.odometer.toLocaleString()} km` : '—') },
    {
      header: 'Acknowledged',
      cell: (c) =>
        c.acknowledgementMethod === 'NOT_PRESENT' ? (
          <Badge tone="warning">Staff attested</Badge>
        ) : c.signatureData ? (
          <Badge tone="success">
            {c.acknowledgementMethod === 'TYPED' ? 'Typed' : 'Signed'}
          </Badge>
        ) : (
          <Badge tone="warning">No</Badge>
        ),
    },
    { header: 'Date', cell: (c) => formatDate(c.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        title="Vehicle Check-In"
        description="Record condition, accessories and customer acknowledgment"
        action={
          <Button
            onClick={() => {
              reset();
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> New Check-In
          </Button>
        }
      />
      <ResourceList<CheckIn>
        endpoint="/check-ins"
        queryKey="check-ins"
        columns={columns}
        searchPlaceholder="Search check-ins…"
      />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Vehicle Check-In"
        description={`Step ${step + 1} of ${STEPS.length} — ${STEPS[step]}`}
        className="max-w-4xl"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            {step > 0 && (
              <Button variant="outline" onClick={back}>
                Back
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button onClick={next}>Next</Button>
            ) : (
              <Button onClick={submit} disabled={create.isPending}>
                {create.isPending ? 'Saving…' : 'Save check-in'}
              </Button>
            )}
          </div>
        }
      >
        {/* Step indicator */}
        <ol className="mb-6 flex items-center gap-2">
          {STEPS.map((label, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <li key={label} className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  // Only allow jumping back, so steps cannot be skipped forward unvalidated.
                  onClick={() => i < step && (setError(''), setStep(i))}
                  disabled={i > step}
                  className={cn(
                    'flex items-center gap-2 whitespace-nowrap text-xs font-medium',
                    active
                      ? 'text-foreground'
                      : done
                        ? 'text-primary hover:underline'
                        : 'text-muted-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px]',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : done
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground',
                    )}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className="hidden sm:inline">{label}</span>
                </button>
                {i < STEPS.length - 1 && (
                  <span
                    className={cn('h-px flex-1', done ? 'bg-primary/40' : 'bg-border')}
                    aria-hidden
                  />
                )}
              </li>
            );
          })}
        </ol>

        {/* Step 1 — vehicle & condition */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vehicle" required>
                <Select
                  value={vehicleId}
                  onChange={(e) => {
                    setVehicleId(e.target.value);
                    if (error) setError('');
                  }}
                >
                  <option value="">Select vehicle…</option>
                  {vehicles?.items.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} · {v.make} {v.model}
                    </option>
                  ))}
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

            <Field label={`Fuel level — ${fuelLevel}%`}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={fuelLevel}
                onChange={(e) => setFuelLevel(Number(e.target.value))}
                className="w-full accent-[hsl(var(--primary))]"
                aria-label="Fuel level"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>Empty</span>
                <span>Half</span>
                <span>Full</span>
              </div>
            </Field>

            <Field label="Notes">
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything the technician should know before starting…"
              />
            </Field>
          </div>
        )}

        {/* Step 2 — accessories */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium">Standard accessories</p>
              <Checklist
                allowAdd={false}
                items={CORE_ACCESSORIES.map((a) => ({ label: a.label, present: core[a.key] }))}
                onChange={(next) =>
                  setCore(
                    CORE_ACCESSORIES.reduce(
                      (acc, a, i) => ({ ...acc, [a.key]: next[i]?.present ?? false }),
                      {} as Record<AccessoryKey, boolean>,
                    ),
                  )
                }
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Additional items</p>
              <Checklist items={extras} onChange={setExtras} addLabel="Add accessory" />
            </div>
            <p className="text-xs text-muted-foreground">
              {accessoryCount} item{accessoryCount === 1 ? '' : 's'} recorded as present.
            </p>
          </div>
        )}

        {/* Step 3 — damages */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium">Existing damage</p>
              <Checklist
                items={damageItems}
                onChange={setDamageItems}
                addLabel="Add damage"
                tone="danger"
              />
            </div>
            <Field label="Further detail">
              <Textarea
                value={damages}
                onChange={(e) => setDamages(e.target.value)}
                placeholder="e.g. Scratch on rear bumper approx. 10cm, dent on left rear door…"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              {damageCount === 0
                ? 'No pre-existing damage ticked.'
                : `${damageCount} damage point${damageCount === 1 ? '' : 's'} recorded.`}
            </p>
          </div>
        )}

        {/* Step 4 — acknowledgement */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <p className="font-medium">Summary</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {vehicles?.items.find((v) => v.id === vehicleId)?.registrationNumber ?? 'Vehicle'} ·
                fuel {fuelLevel}%
                {odometer ? ` · ${Number(odometer).toLocaleString()} km` : ''} · {accessoryCount}{' '}
                accessories · {damageCount} damage point{damageCount === 1 ? '' : 's'}
              </p>
            </div>
            <Acknowledgement
              value={ack}
              onChange={(next) => {
                setAck(next);
                // Drop a stale validation message as soon as the user acts on it.
                if (error) setError('');
              }}
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}
