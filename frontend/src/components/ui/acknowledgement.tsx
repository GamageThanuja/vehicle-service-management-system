'use client';

import { PenLine, Keyboard, UserX } from 'lucide-react';
import { Field, Select, Textarea } from './field';
import { Input } from './input';
import { SignaturePad } from './signature-pad';
import { cn } from '@/lib/utils';

export type AckMethod = 'SIGNATURE' | 'TYPED' | 'NOT_PRESENT';

export interface AckState {
  method: AckMethod;
  customerName: string;
  signature: string;
  typedConsent: boolean;
  reason: string;
}

export const emptyAck: AckState = {
  method: 'SIGNATURE',
  customerName: '',
  signature: '',
  typedConsent: false,
  reason: '',
};

/**
 * Renders a typed name as a signature image, so a typed acknowledgement is stored
 * and printed exactly like a drawn one.
 */
export function renderTypedSignature(name: string): string {
  if (typeof document === 'undefined' || !name.trim()) return '';
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 40px Georgia, "Times New Roman", serif';
  ctx.fillText(name.trim(), canvas.width / 2, canvas.height / 2 - 8, canvas.width - 40);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(40, canvas.height / 2 + 26);
  ctx.lineTo(canvas.width - 40, canvas.height / 2 + 26);
  ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.font = '13px Helvetica, Arial, sans-serif';
  ctx.fillText('Typed acknowledgement', canvas.width / 2, canvas.height / 2 + 44);
  return canvas.toDataURL('image/png');
}

const NOT_PRESENT_REASONS = [
  'Vehicle dropped off after hours',
  'Key handed over by a third party',
  'Customer declined to sign',
  'Vehicle towed in',
  'Remote / phone authorisation',
  'Other',
];

const METHODS: { key: AckMethod; label: string; hint: string; icon: typeof PenLine }[] = [
  { key: 'SIGNATURE', label: 'Signature', hint: 'Customer signs on screen', icon: PenLine },
  { key: 'TYPED', label: 'Typed name', hint: 'Customer types their name', icon: Keyboard },
  { key: 'NOT_PRESENT', label: 'Not present', hint: 'Staff records why', icon: UserX },
];

/**
 * Customer acknowledgement with three interchangeable methods, because a drawn
 * signature is often impossible (after-hours drop-off, towed vehicle, phone approval).
 */
export function Acknowledgement({
  value,
  onChange,
}: {
  value: AckState;
  onChange: (next: AckState) => void;
}) {
  const set = (patch: Partial<AckState>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {METHODS.map(({ key, label, hint, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => set({ method: key })}
            aria-pressed={value.method === key}
            className={cn(
              'flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors',
              value.method === key
                ? 'border-primary bg-primary/5'
                : 'border-border hover:bg-muted/60',
            )}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <Icon
                className={cn(
                  'h-4 w-4',
                  value.method === key ? 'text-primary' : 'text-muted-foreground',
                )}
              />
              {label}
            </span>
            <span className="text-[11px] text-muted-foreground">{hint}</span>
          </button>
        ))}
      </div>

      <Field label="Customer name" required={value.method !== 'NOT_PRESENT'}>
        <Input
          value={value.customerName}
          onChange={(e) => set({ customerName: e.target.value })}
          placeholder="Full name as on the job card"
        />
      </Field>

      {value.method === 'SIGNATURE' && (
        <div>
          <p className="mb-1.5 text-sm font-medium">Signature</p>
          <SignaturePad onChange={(dataUrl) => set({ signature: dataUrl })} />
        </div>
      )}

      {value.method === 'TYPED' && (
        <div className="space-y-3">
          {value.customerName.trim() ? (
            <div className="rounded-md border border-input bg-white p-3 text-center">
              <p
                className="text-3xl text-slate-900"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic' }}
              >
                {value.customerName}
              </p>
              <p className="mt-1 border-t border-slate-200 pt-1 text-[11px] text-slate-500">
                Typed acknowledgement
              </p>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              Enter the customer name above to preview the acknowledgement.
            </p>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={value.typedConsent}
              onChange={(e) => set({ typedConsent: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
            />
            <span>
              The customer confirms the recorded condition, accessories and damages are correct.
            </span>
          </label>
        </div>
      )}

      {value.method === 'NOT_PRESENT' && (
        <div className="space-y-3">
          <Field label="Why is the customer not acknowledging?" required>
            <Select value={value.reason} onChange={(e) => set({ reason: e.target.value })}>
              <option value="">Select a reason…</option>
              {NOT_PRESENT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>
          {value.reason === 'Other' && (
            <Field label="Details" required>
              <Textarea
                value={value.customerName}
                onChange={(e) => set({ customerName: e.target.value })}
                placeholder="Describe the circumstances…"
              />
            </Field>
          )}
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-100">
            This check-in will be recorded as staff-attested. The reason is saved with the notes for
            audit.
          </p>
        </div>
      )}
    </div>
  );
}

/** Validates the acknowledgement step; returns an error message or null. */
export function validateAck(ack: AckState): string | null {
  if (ack.method === 'SIGNATURE') {
    if (!ack.customerName.trim()) return 'Enter the customer name.';
    if (!ack.signature) return 'Ask the customer to sign, or choose another acknowledgement method.';
  }
  if (ack.method === 'TYPED') {
    if (!ack.customerName.trim()) return 'Enter the customer name.';
    if (!ack.typedConsent) return 'The customer must confirm the recorded condition.';
  }
  if (ack.method === 'NOT_PRESENT' && !ack.reason) {
    return 'Select why the customer is not acknowledging.';
  }
  return null;
}
