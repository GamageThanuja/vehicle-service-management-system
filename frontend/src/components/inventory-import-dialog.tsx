'use client';

import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { toast } from '@/store/toast';

interface ImportRowError {
  row: number;
  column?: string;
  message: string;
}
interface ImportSkippedRow {
  row: number;
  sku: string;
  reason: string;
}
interface ImportPreviewRow {
  row: number;
  sku: string;
  name: string;
  action: 'create' | 'update';
  quantity?: number;
}
interface ImportResult {
  dryRun: boolean;
  totalRows: number;
  created: number;
  updated: number;
  skipped: ImportSkippedRow[];
  errors: ImportRowError[];
  preview: ImportPreviewRow[];
  batchCode?: string;
}

export function InventoryImportDialog({
  open,
  onClose,
  branches,
}: {
  open: boolean;
  onClose: () => void;
  branches: { id: string; name: string }[];
}) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [branchId, setBranchId] = useState('');
  const [updateExisting, setUpdateExisting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setFile(null);
    setResult(null);
    setError('');
    setBusy(false);
    setUpdateExisting(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  function close() {
    reset();
    onClose();
  }

  async function downloadTemplate() {
    try {
      const res = await api.get('/inventory/import/template', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vsms-inventory-template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Template downloaded');
    } catch {
      toast.error('Could not download the template');
    }
  }

  /** One call for both the preview and the commit — only `dryRun` differs. */
  async function send(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setError('');
    const body = new FormData();
    body.append('file', file);
    if (dryRun) body.append('dryRun', 'true');
    if (updateExisting) body.append('updateExisting', 'true');
    if (branchId) body.append('branchId', branchId);

    try {
      // Let the browser set the multipart boundary; the client's JSON default would break it.
      const res = await api.post('/inventory/import', body, {
        headers: { 'Content-Type': undefined },
      });
      const data = res.data.data as ImportResult;
      setResult(data);
      if (!dryRun && data.errors.length === 0) {
        qc.invalidateQueries({ queryKey: ['inventory'] });
        qc.invalidateQueries({ queryKey: ['inventory-picker'] });
        ['item-types', 'item-brands', 'vehicle-types', 'vehicle-brands'].forEach((k) =>
          qc.invalidateQueries({ queryKey: [`inventory-${k}`] }),
        );
        toast.success(
          `Imported ${data.created} new and ${data.updated} updated item${
            data.created + data.updated === 1 ? '' : 's'
          }`,
        );
      }
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const hasErrors = !!result && result.errors.length > 0;
  const validated = !!result && result.dryRun && !hasErrors;
  const committed = !!result && !result.dryRun && !hasErrors;
  const willWrite = result ? result.created + result.updated : 0;

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Import items from Excel"
      description="Download the template, fill in one row per item, then upload it here."
      className="max-w-3xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            {committed ? 'Done' : 'Cancel'}
          </Button>
          {!committed && (
            <>
              <Button variant="outline" onClick={() => send(true)} disabled={!file || busy}>
                {busy && result === null ? 'Checking…' : 'Validate'}
              </Button>
              <Button onClick={() => send(false)} disabled={!file || busy || hasErrors}>
                <Upload className="h-4 w-4" />
                {validated ? `Import ${willWrite} item${willWrite === 1 ? '' : 's'}` : 'Import'}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Step 1 — get the template */}
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Need the format?</p>
            <p className="text-xs text-muted-foreground">
              The template has every column, notes on each one, and three sample rows. Sample
              rows are ignored on import, so you can leave them in place.
            </p>
          </div>
          <Button variant="outline" onClick={downloadTemplate} className="shrink-0">
            <Download className="h-4 w-4" /> Template
          </Button>
        </div>

        {/* Step 2 — choose the file and options */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Excel file" required className="sm:col-span-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
                setError('');
              }}
              className="flex h-10 w-full cursor-pointer rounded-md border border-input bg-background text-sm file:mr-3 file:h-full file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:text-sm file:font-medium"
            />
          </Field>

          <Field label="Assign to branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Leave unassigned</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Existing SKUs">
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => {
                  setUpdateExisting(e.target.checked);
                  setResult(null);
                }}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              Update items that already exist
            </label>
          </Field>
        </div>

        {file && !result && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {file.name} · {(file.size / 1024).toFixed(0)} KB — run <b>Validate</b> to preview
            before anything is saved.
          </p>
        )}

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}

        {/* Step 3 — the outcome */}
        {result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={committed ? 'success' : 'info'}>
                {result.totalRows} row{result.totalRows === 1 ? '' : 's'} read
              </Badge>
              <Badge tone={result.created ? 'success' : 'default'}>
                {result.created} to create
              </Badge>
              <Badge tone={result.updated ? 'info' : 'default'}>{result.updated} to update</Badge>
              {result.skipped.length > 0 && (
                <Badge tone="default">{result.skipped.length} sample rows skipped</Badge>
              )}
              {hasErrors && <Badge tone="danger">{result.errors.length} errors</Badge>}
            </div>

            {hasErrors && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5">
                <p className="flex items-center gap-2 border-b border-destructive/20 px-4 py-2 text-sm font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  Nothing was saved. Fix these rows in your spreadsheet and upload again.
                </p>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-sm">
                    <tbody>
                      {result.errors.map((e, i) => (
                        <tr key={i} className="border-b border-destructive/10 last:border-0">
                          <td className="w-20 px-4 py-1.5 font-mono text-xs text-muted-foreground">
                            Row {e.row}
                          </td>
                          <td className="w-32 px-2 py-1.5 text-xs font-medium">{e.column ?? ''}</td>
                          <td className="px-2 py-1.5">{e.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {committed && (
              <p className="flex items-center gap-2 rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Saved. Stock movements are referenced <b>{result.batchCode}</b>.
              </p>
            )}

            {!hasErrors && result.preview.length > 0 && (
              <div className="rounded-lg border border-border">
                <p className="border-b border-border px-4 py-2 text-sm font-medium">
                  {committed ? 'Imported' : 'Will be imported'}
                  {result.preview.length < willWrite && (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      (first {result.preview.length} of {willWrite})
                    </span>
                  )}
                </p>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-sm">
                    <tbody>
                      {result.preview.map((p) => (
                        <tr key={p.row} className="border-b border-border last:border-0">
                          <td className="w-24 px-4 py-1.5 font-mono text-xs">{p.sku}</td>
                          <td className="px-2 py-1.5">{p.name}</td>
                          <td className="w-20 px-2 py-1.5 text-right text-muted-foreground">
                            {p.quantity ?? '—'}
                          </td>
                          <td className="w-20 px-4 py-1.5 text-right">
                            <Badge tone={p.action === 'create' ? 'success' : 'info'}>
                              {p.action}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {result.skipped.length > 0 && !committed && (
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Skipped the template&apos;s sample rows:{' '}
                {result.skipped.map((s) => s.sku).join(', ')}.
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
