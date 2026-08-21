'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  FileText,
  KeyRound,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { apiGet, apiPatch, apiPost, api } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { cn } from '@/lib/utils';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';

type Tab = 'company' | 'invoice' | 'printing' | 'preferences' | 'security';

interface CompanySettings {
  name?: string; legalName?: string; addressLine1?: string; addressLine2?: string;
  city?: string; postalCode?: string; phone?: string; fax?: string; email?: string;
  website?: string; taxId?: string; registrationNo?: string; logoDataUrl?: string;
}
interface BankDetails { bankName?: string; accountName?: string; accountNumber?: string; branch?: string }
interface InvoiceSettings {
  accentColor?: string; defaultTaxRate?: number; dueDays?: number; payableTo?: string;
  thankYouMessage?: string; footerNotes?: string[]; showVehicleInfo?: boolean;
  showPaymentSummary?: boolean; showBankDetails?: boolean; bankDetails?: BankDetails;
}
interface InvoicePrintProfile {
  paperSize?: string; orientation?: string; marginMm?: number; copies?: number;
  printerName?: string; autoPrint?: boolean;
}
interface ReceiptPrintProfile {
  paperWidth?: string; copies?: number; printerName?: string; autoPrint?: boolean;
  headerText?: string; footerText?: string; showPhone?: boolean;
}
interface PrintingSettings { invoice?: InvoicePrintProfile; receipt?: ReceiptPrintProfile }
interface PreferencesSettings {
  dateFormat?: string; currencySymbol?: string; defaultPageSize?: number; defaultReorderLevel?: number;
}
interface AllSettings {
  company: CompanySettings;
  invoice: InvoiceSettings;
  printing: PrintingSettings;
  preferences: PreferencesSettings;
}

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'company', label: 'Company', icon: Building2 },
  { key: 'invoice', label: 'Invoice', icon: FileText },
  { key: 'printing', label: 'Printing', icon: Printer },
  { key: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { key: 'security', label: 'Security', icon: KeyRound },
];

/** Section wrapper — title, optional hint, and a grid of fields. */
function Section({
  title,
  hint,
  children,
  columns = 2,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  columns?: 1 | 2 | 3;
}) {
  return (
    <div className="border-b border-border p-5 last:border-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div
        className={cn(
          'mt-4 grid gap-4',
          columns === 1 && 'grid-cols-1',
          columns === 2 && 'grid-cols-1 sm:grid-cols-2',
          columns === 3 && 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        )}
      >
        {children}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-input bg-background p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('company');
  const [resetting, setResetting] = useState<Tab | null>(null);
  const role = useAuthStore((s) => s.user?.role);
  const canEdit = role === 'SUPER_ADMIN' || role === 'BRANCH_MANAGER';

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiGet<AllSettings>('/settings'),
  });

  const save = useMutation({
    mutationFn: ({ group, body }: { group: string; body: unknown }) =>
      apiPatch(`/settings/${group}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
    meta: { successMessage: 'Settings saved' },
  });

  const reset = useMutation({
    mutationFn: (group: string) => api.delete(`/settings/${group}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
    meta: { successMessage: 'Reset to defaults' },
  });

  if (isLoading || !data) {
    return <Card><div className="p-8 text-sm text-muted-foreground">Loading settings…</div></Card>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab === t.key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
        {tab !== 'security' && canEdit && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto mb-1"
            onClick={() => setResetting(tab)}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset to defaults
          </Button>
        )}
      </div>

      {!canEdit && tab !== 'security' && (
        <p className="mb-4 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          You can view these settings, but only an administrator or branch manager can change them.
        </p>
      )}

      {tab === 'company' && (
        <CompanyTab value={data.company} onSave={(b) => save.mutateAsync({ group: 'company', body: b })} disabled={!canEdit} saving={save.isPending} />
      )}
      {tab === 'invoice' && (
        <InvoiceTab value={data.invoice} onSave={(b) => save.mutateAsync({ group: 'invoice', body: b })} disabled={!canEdit} saving={save.isPending} />
      )}
      {tab === 'printing' && (
        <PrintingTab value={data.printing} onSave={(b) => save.mutateAsync({ group: 'printing', body: b })} disabled={!canEdit} saving={save.isPending} />
      )}
      {tab === 'preferences' && (
        <PreferencesTab value={data.preferences} onSave={(b) => save.mutateAsync({ group: 'preferences', body: b })} disabled={!canEdit} saving={save.isPending} />
      )}
      {tab === 'security' && <SecurityTab />}

      <ConfirmDialog
        open={!!resetting}
        onClose={() => setResetting(null)}
        title="Reset to defaults"
        message={`Discard your saved "${resetting}" settings and return to the shipped defaults?`}
        confirmLabel="Reset"
        loading={reset.isPending}
        onConfirm={async () => {
          if (resetting) await reset.mutateAsync(resetting);
          setResetting(null);
        }}
      />
    </div>
  );
}

/** Save bar shared by every settings tab. */
function SaveBar({ dirty, saving, disabled, onReset }: { dirty: boolean; saving: boolean; disabled: boolean; onReset: () => void }) {
  return (
    <div className="flex items-center justify-end gap-2 bg-muted/30 p-4">
      {dirty && <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>}
      <Button type="button" variant="ghost" onClick={onReset} disabled={!dirty || saving}>
        Discard
      </Button>
      <Button type="submit" disabled={disabled || saving || !dirty}>
        <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save changes'}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ company

function CompanyTab({ value, onSave, disabled, saving }: { value: CompanySettings; onSave: (b: CompanySettings) => Promise<unknown>; disabled: boolean; saving: boolean }) {
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<CompanySettings>({ defaultValues: value });
  const fileRef = useRef<HTMLInputElement>(null);
  const logo = watch('logoDataUrl');
  useEffect(() => reset(value), [value, reset]);

  function pickLogo(file: File) {
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      toast.error('Logo must be a PNG or JPEG');
      return;
    }
    if (file.size > 500 * 1024) {
      toast.error('Logo must be under 500KB');
      return;
    }
    const fr = new FileReader();
    fr.onload = () => setValue('logoDataUrl', String(fr.result), { shouldDirty: true });
    fr.readAsDataURL(file);
  }

  return (
    <form onSubmit={handleSubmit((v) => onSave(v))}>
      <Card className="overflow-hidden">
        <Section title="Identity" hint="Printed at the top of invoices, receipts and reports.">
          <Field label="Trading name"><Input {...register('name')} placeholder="Colombo Auto Care Centre" /></Field>
          <Field label="Registered legal name"><Input {...register('legalName')} placeholder="Colombo Auto Care (Pvt) Ltd" /></Field>
          <Field label="VAT / TIN"><Input {...register('taxId')} placeholder="VAT-114-882-991" /></Field>
          <Field label="Business registration no."><Input {...register('registrationNo')} placeholder="PV-88213" /></Field>
        </Section>

        <Section title="Logo" hint="PNG or JPEG under 500KB. Embedded into every generated PDF." columns={1}>
          <div className="flex flex-wrap items-center gap-4">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Company logo" className="h-16 rounded border border-border bg-white object-contain p-1" />
            ) : (
              <div className="flex h-16 w-32 items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                No logo
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && pickLogo(e.target.files[0])}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" /> {logo ? 'Replace' : 'Upload'} logo
            </Button>
            {logo && (
              <Button type="button" variant="ghost" onClick={() => setValue('logoDataUrl', '', { shouldDirty: true })}>
                <X className="h-4 w-4" /> Remove
              </Button>
            )}
          </div>
        </Section>

        <Section title="Address" hint="A branch with its own address overrides this on that branch's invoices.">
          <Field label="Address line 1"><Input {...register('addressLine1')} placeholder="142 Galle Road" /></Field>
          <Field label="Address line 2"><Input {...register('addressLine2')} /></Field>
          <Field label="City"><Input {...register('city')} placeholder="Colombo 03" /></Field>
          <Field label="Postal code"><Input {...register('postalCode')} placeholder="00300" /></Field>
        </Section>

        <Section title="Contact">
          <Field label="Phone"><Input {...register('phone')} placeholder="+94 11 234 5678" /></Field>
          <Field label="Fax"><Input {...register('fax')} /></Field>
          <Field label="Email"><Input type="email" {...register('email')} placeholder="service@example.lk" /></Field>
          <Field label="Website"><Input {...register('website')} placeholder="example.lk" /></Field>
        </Section>

        <SaveBar dirty={formState.isDirty} saving={saving} disabled={disabled} onReset={() => reset(value)} />
      </Card>
    </form>
  );
}

// ------------------------------------------------------------------ invoice

function InvoiceTab({ value, onSave, disabled, saving }: { value: InvoiceSettings; onSave: (b: InvoiceSettings) => Promise<unknown>; disabled: boolean; saving: boolean }) {
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<InvoiceSettings & { notesText: string }>({
    defaultValues: { ...value, notesText: (value.footerNotes ?? []).join('\n') },
  });
  useEffect(() => reset({ ...value, notesText: (value.footerNotes ?? []).join('\n') }), [value, reset]);
  const accent = watch('accentColor') || '#0F766E';

  return (
    <form
      onSubmit={handleSubmit(({ notesText, ...v }) =>
        onSave({
          ...v,
          defaultTaxRate: Number(v.defaultTaxRate),
          dueDays: Number(v.dueDays),
          // One term per line is far easier to edit than a JSON array.
          footerNotes: notesText.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        }),
      )}
    >
      <Card className="overflow-hidden">
        <Section title="Appearance" hint="The accent colour fills the invoice masthead and the total bar.">
          <Field label="Accent colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={accent}
                onChange={(e) => setValue('accentColor', e.target.value, { shouldDirty: true })}
                className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <Input {...register('accentColor')} className="font-mono" />
            </div>
          </Field>
          <Field label="Preview">
            <div className="flex h-10 items-center justify-between rounded-md px-3 text-sm font-bold" style={{ background: accent, color: '#fff' }}>
              <span>Your Business</span>
              <span>INVOICE</span>
            </div>
          </Field>
        </Section>

        <Section title="Defaults" hint="Pre-filled when a new invoice is raised.">
          <Field label="Default tax rate (%)"><Input type="number" step="0.01" min={0} max={100} {...register('defaultTaxRate')} /></Field>
          <Field label="Payment due in (days)"><Input type="number" min={0} max={365} {...register('dueDays')} /></Field>
        </Section>

        <Section title="Sections" hint="Choose which blocks appear on the printed invoice." columns={3}>
          <Toggle label="Vehicle panel" hint="Reg. no, make, model, mileage" checked={!!watch('showVehicleInfo')} onChange={(v) => setValue('showVehicleInfo', v, { shouldDirty: true })} />
          <Toggle label="Payment summary" hint="Amount paid and balance due" checked={!!watch('showPaymentSummary')} onChange={(v) => setValue('showPaymentSummary', v, { shouldDirty: true })} />
          <Toggle label="Bank details" hint="Shown under the terms" checked={!!watch('showBankDetails')} onChange={(v) => setValue('showBankDetails', v, { shouldDirty: true })} />
        </Section>

        <Section title="Wording" columns={1}>
          <Field label="Make cheques payable to"><Input {...register('payableTo')} placeholder="Colombo Auto Care (Pvt) Ltd" /></Field>
          <Field label="Closing message"><Input {...register('thankYouMessage')} placeholder="Thank you for your business!" /></Field>
          <Field label="Notes & terms" error={undefined}>
            <Textarea rows={4} {...register('notesText')} placeholder={'One term per line — they print numbered.\nTotal payment is due within 30 days.'} />
          </Field>
        </Section>

        {watch('showBankDetails') && (
          <Section title="Bank details">
            <Field label="Bank"><Input {...register('bankDetails.bankName')} /></Field>
            <Field label="Branch"><Input {...register('bankDetails.branch')} /></Field>
            <Field label="Account name"><Input {...register('bankDetails.accountName')} /></Field>
            <Field label="Account number"><Input {...register('bankDetails.accountNumber')} /></Field>
          </Section>
        )}

        <SaveBar dirty={formState.isDirty} saving={saving} disabled={disabled} onReset={() => reset({ ...value, notesText: (value.footerNotes ?? []).join('\n') })} />
      </Card>
    </form>
  );
}

// ----------------------------------------------------------------- printing

function PrintingTab({ value, onSave, disabled, saving }: { value: PrintingSettings; onSave: (b: PrintingSettings) => Promise<unknown>; disabled: boolean; saving: boolean }) {
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<PrintingSettings>({ defaultValues: value });
  useEffect(() => reset(value), [value, reset]);

  return (
    <form
      onSubmit={handleSubmit((v) =>
        onSave({
          invoice: { ...v.invoice, marginMm: Number(v.invoice?.marginMm), copies: Number(v.invoice?.copies) },
          receipt: { ...v.receipt, copies: Number(v.receipt?.copies) },
        }),
      )}
    >
      <Card className="overflow-hidden">
        <div className="border-b border-border bg-sky-500/5 px-5 py-3 text-xs text-muted-foreground">
          <b className="text-foreground">How printing works.</b> Paper size, orientation and margins
          shape the PDF the server generates. A web page cannot choose a printer for you, so the
          printer name here is a label reminding staff which device to pick in the browser&apos;s
          print dialog — and &quot;copies&quot; is a reminder of how many to run off.
        </div>

        <Section title="Invoice printing" hint="Applies to the A4 invoice PDF.">
          <Field label="Paper size">
            <Select {...register('invoice.paperSize')}>
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="LETTER">Letter (8.5 × 11 in)</option>
              <option value="LEGAL">Legal (8.5 × 14 in)</option>
            </Select>
          </Field>
          <Field label="Orientation">
            <Select {...register('invoice.orientation')}>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </Select>
          </Field>
          <Field label="Page margin (mm)"><Input type="number" min={0} max={40} {...register('invoice.marginMm')} /></Field>
          <Field label="Copies to print"><Input type="number" min={1} max={5} {...register('invoice.copies')} /></Field>
          <Field label="Printer name"><Input {...register('invoice.printerName')} placeholder="Front desk HP LaserJet" /></Field>
          <Toggle label="Open print dialog automatically" hint="After the invoice PDF is generated" checked={!!watch('invoice.autoPrint')} onChange={(v) => setValue('invoice.autoPrint', v, { shouldDirty: true })} />
        </Section>

        <Section title="Receipt printing" hint="Applies to POS sale receipts on a thermal roll.">
          <Field label="Roll width">
            <Select {...register('receipt.paperWidth')}>
              <option value="58">58 mm</option>
              <option value="80">80 mm</option>
            </Select>
          </Field>
          <Field label="Copies to print"><Input type="number" min={1} max={5} {...register('receipt.copies')} /></Field>
          <Field label="Printer name"><Input {...register('receipt.printerName')} placeholder="Counter thermal printer" /></Field>
          <Toggle label="Open print dialog automatically" hint="Straight after checkout" checked={!!watch('receipt.autoPrint')} onChange={(v) => setValue('receipt.autoPrint', v, { shouldDirty: true })} />
          <Field label="Header line"><Input {...register('receipt.headerText')} placeholder="Shown above the receipt body" /></Field>
          <Field label="Footer line"><Input {...register('receipt.footerText')} placeholder="Thank you — please come again!" /></Field>
          <Toggle label="Show branch phone" checked={!!watch('receipt.showPhone')} onChange={(v) => setValue('receipt.showPhone', v, { shouldDirty: true })} />
        </Section>

        <SaveBar dirty={formState.isDirty} saving={saving} disabled={disabled} onReset={() => reset(value)} />
      </Card>
    </form>
  );
}

// -------------------------------------------------------------- preferences

function PreferencesTab({ value, onSave, disabled, saving }: { value: PreferencesSettings; onSave: (b: PreferencesSettings) => Promise<unknown>; disabled: boolean; saving: boolean }) {
  const { register, handleSubmit, reset, formState } = useForm<PreferencesSettings>({ defaultValues: value });
  useEffect(() => reset(value), [value, reset]);

  return (
    <form
      onSubmit={handleSubmit((v) =>
        onSave({
          ...v,
          defaultPageSize: Number(v.defaultPageSize),
          defaultReorderLevel: Number(v.defaultReorderLevel),
        }),
      )}
    >
      <Card className="overflow-hidden">
        <Section title="Display" hint="How dates and amounts are shown on printed documents.">
          <Field label="Date format">
            <Select {...register('dateFormat')}>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </Select>
          </Field>
          <Field label="Currency symbol"><Input {...register('currencySymbol')} placeholder="Rs" /></Field>
        </Section>

        <Section title="Operational defaults">
          <Field label="Rows per page"><Input type="number" min={5} max={100} {...register('defaultPageSize')} /></Field>
          <Field label="Default reorder level"><Input type="number" min={0} max={1000} {...register('defaultReorderLevel')} /></Field>
        </Section>

        <SaveBar dirty={formState.isDirty} saving={saving} disabled={disabled} onReset={() => reset(value)} />
      </Card>
    </form>
  );
}

// ----------------------------------------------------------------- security

function SecurityTab() {
  const user = useAuthStore((s) => s.user);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, formState } = useForm<{
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }>();

  const change = useMutation({
    mutationFn: (b: { currentPassword: string; newPassword: string }) =>
      apiPost('/auth/change-password', b),
    meta: { successMessage: 'Password changed' },
  });

  const newPassword = watch('newPassword') ?? '';
  const strength = [
    newPassword.length >= 8,
    /[A-Z]/.test(newPassword),
    /[a-z]/.test(newPassword),
    /\d/.test(newPassword),
    /[^A-Za-z0-9]/.test(newPassword),
  ].filter(Boolean).length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <form
          onSubmit={handleSubmit(async (v) => {
            setError('');
            if (v.newPassword !== v.confirmPassword) {
              setError('The two new passwords do not match.');
              return;
            }
            try {
              await change.mutateAsync({ currentPassword: v.currentPassword, newPassword: v.newPassword });
              reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
            } catch (e) {
              setError(apiErrorMessage(e));
            }
          })}
        >
          <Section title="Change password" hint="You will stay signed in on this device." columns={1}>
            <Field label="Current password" required>
              <Input type="password" autoComplete="current-password" {...register('currentPassword', { required: true })} />
            </Field>
            <Field label="New password" required>
              <Input type="password" autoComplete="new-password" {...register('newPassword', { required: true, minLength: 8 })} />
              {newPassword.length > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full transition-all',
                        strength <= 2 ? 'bg-rose-500' : strength <= 3 ? 'bg-amber-500' : 'bg-emerald-500',
                      )}
                      style={{ width: `${(strength / 5) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {strength <= 2 ? 'Weak' : strength <= 3 ? 'Fair' : 'Strong'}
                  </span>
                </div>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                At least 8 characters. Mixing case, digits and symbols makes it stronger.
              </p>
            </Field>
            <Field label="Confirm new password" required>
              <Input type="password" autoComplete="new-password" {...register('confirmPassword', { required: true })} />
            </Field>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </Section>
          <div className="flex justify-end bg-muted/30 p-4">
            <Button type="submit" disabled={change.isPending || !formState.isDirty}>
              <KeyRound className="h-4 w-4" /> {change.isPending ? 'Changing…' : 'Change password'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <Section title="Signed-in account" columns={1}>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{user ? `${user.firstName} ${user.lastName}` : '—'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{user?.email ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Role</span>
              <Badge tone="info">{(user?.role ?? '').replace(/_/g, ' ')}</Badge>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Roles and other staff accounts are managed under Management → Employees.
          </p>
        </Section>
      </Card>
    </div>
  );
}
