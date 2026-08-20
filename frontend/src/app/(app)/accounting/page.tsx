'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, Ban, Plus, RotateCcw, TrendingUp } from 'lucide-react';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Field, Select } from '@/components/ui/field';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

interface Summary { totalIncome: number; totalExpense: number; netProfit: number; accountsReceivable: number; accountsPayable: number }
interface LedgerEntry { id: string; type: string; category: string; description: string; amount: string; voided: boolean; date: string }
interface Receivable { code: string; customer: string; total: number; paid: number; balance: number; dueDate?: string | null; status: string }
interface Payable { code: string; name: string; billed: number; paid: number; outstanding: number }

type Tab = 'income' | 'expenses' | 'receivables' | 'payables';

export default function AccountingPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('expenses');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ type: 'EXPENSE', category: '', description: '', amount: 0 });

  const { data: summary } = useQuery({ queryKey: ['accounting-summary'], queryFn: () => apiGet<Summary>('/accounting/summary') });
  const { data: receivables } = useQuery({ queryKey: ['receivables'], queryFn: () => apiGet<Receivable[]>('/accounting/receivables'), enabled: tab === 'receivables' });
  const { data: payables } = useQuery({ queryKey: ['payables'], queryFn: () => apiGet<Payable[]>('/accounting/payables'), enabled: tab === 'payables' });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['ledger'] });
    qc.invalidateQueries({ queryKey: ['accounting-summary'] });
  };
  const create = useMutation({
    mutationFn: () => apiPost('/accounting/ledger', { ...form, amount: Number(form.amount) }),
    onSuccess: () => { invalidate(); setOpen(false); },
    meta: { successMessage: 'Ledger entry added' },
  });
  const voidEntry = useMutation({ mutationFn: (id: string) => apiPatch(`/accounting/ledger/${id}/void`), onSuccess: invalidate, meta: { successMessage: 'Entry voided' } });
  const unvoidEntry = useMutation({ mutationFn: (id: string) => apiPatch(`/accounting/ledger/${id}/unvoid`), onSuccess: invalidate, meta: { successMessage: 'Entry recalled' } });

  async function submit() {
    setError('');
    if (!form.category || !form.description || form.amount <= 0) { setError('Category, description and amount are required.'); return; }
    try { await create.mutateAsync(); } catch (e) { setError(apiErrorMessage(e)); }
  }
  function openAdd(type: 'INCOME' | 'EXPENSE') {
    setForm({ type, category: '', description: '', amount: 0 }); setError(''); setOpen(true);
  }

  const cards = [
    { label: 'Total Income', value: summary?.totalIncome, icon: ArrowUpRight, tone: 'green' },
    { label: 'Total Expense', value: summary?.totalExpense, icon: ArrowDownRight, tone: 'red' },
    { label: 'Net Profit', value: summary?.netProfit, icon: TrendingUp, tone: 'teal' },
    { label: 'Receivable (AR)', value: summary?.accountsReceivable, icon: ArrowUpRight, tone: 'amber' },
    { label: 'Payable (AP)', value: summary?.accountsPayable, icon: ArrowDownRight, tone: 'blue' },
  ] as const;

  const ledgerColumns: Column<LedgerEntry>[] = [
    { header: 'Date', cell: (e) => formatDate(e.date) },
    { header: 'Category', cell: (e) => e.category },
    { header: 'Description', cell: (e) => e.description },
    { header: 'Amount', cell: (e) => <span className={cn(e.voided && 'text-muted-foreground line-through', !e.voided && (e.type === 'INCOME' ? 'text-emerald-600' : 'text-rose-600'))}>{formatCurrency(e.amount)}</span> },
    { header: 'Status', cell: (e) => (e.voided ? <Badge tone="danger">Voided</Badge> : <Badge tone="success">Posted</Badge>) },
  ];

  const tabs: { key: Tab; label: string }[] = [
    { key: 'income', label: 'Income' },
    { key: 'expenses', label: 'Expenses' },
    { key: 'receivables', label: 'Receivables (AR)' },
    { key: 'payables', label: 'Payables (AP)' },
  ];

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <StatCard
            key={c.label}
            label={c.label}
            icon={c.icon}
            tone={c.tone}
            value={c.value != null ? formatCurrency(c.value) : '—'}
          />
        ))}
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn('border-b-2 px-4 py-2 text-sm font-medium transition-colors', tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'income' || tab === 'expenses') && (
        <ResourceList<LedgerEntry>
          endpoint="/accounting/ledger"
          queryKey="ledger"
          columns={ledgerColumns}
          params={{ type: tab === 'income' ? 'INCOME' : 'EXPENSE' }}
          searchPlaceholder={`Search ${tab}…`}
          headerAction={<Button onClick={() => openAdd(tab === 'income' ? 'INCOME' : 'EXPENSE')}><Plus className="h-4 w-4" /> Add {tab === 'income' ? 'Income' : 'Expense'}</Button>}
          rowActions={(e) =>
            e.voided ? (
              <Button variant="ghost" size="sm" onClick={() => unvoidEntry.mutate(e.id)}><RotateCcw className="h-4 w-4 text-emerald-600" /> Recall</Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => voidEntry.mutate(e.id)}><Ban className="h-4 w-4 text-destructive" /> Void</Button>
            )
          }
        />
      )}

      {tab === 'receivables' && (
        <Card>
          <div className="border-b border-border px-4 py-3 text-sm font-semibold">Unpaid customer invoices</div>
          <Table>
            <THead><TR><TH>Invoice</TH><TH>Customer</TH><TH>Status</TH><TH className="text-right">Total</TH><TH className="text-right">Paid</TH><TH className="text-right">Balance</TH><TH>Due</TH></TR></THead>
            <TBody>
              {receivables?.length === 0 && <TR><TD colSpan={7} className="py-8 text-center text-muted-foreground">No outstanding receivables.</TD></TR>}
              {receivables?.map((r) => (
                <TR key={r.code}>
                  <TD className="font-mono text-xs">{r.code}</TD>
                  <TD>{r.customer}</TD>
                  <TD><Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge></TD>
                  <TD className="text-right">{formatCurrency(r.total)}</TD>
                  <TD className="text-right">{formatCurrency(r.paid)}</TD>
                  <TD className="text-right font-semibold text-amber-600">{formatCurrency(r.balance)}</TD>
                  <TD>{r.dueDate ? formatDate(r.dueDate) : '—'}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      {tab === 'payables' && (
        <Card>
          <div className="border-b border-border px-4 py-3 text-sm font-semibold">Supplier outstanding balances</div>
          <Table>
            <THead><TR><TH>Supplier</TH><TH className="text-right">Billed</TH><TH className="text-right">Paid</TH><TH className="text-right">Outstanding</TH></TR></THead>
            <TBody>
              {payables?.length === 0 && <TR><TD colSpan={4} className="py-8 text-center text-muted-foreground">No outstanding payables.</TD></TR>}
              {payables?.map((p) => (
                <TR key={p.code}>
                  <TD className="font-medium">{p.name}</TD>
                  <TD className="text-right">{formatCurrency(p.billed)}</TD>
                  <TD className="text-right">{formatCurrency(p.paid)}</TD>
                  <TD className="text-right font-semibold text-sky-600">{formatCurrency(p.outstanding)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title={`New ${form.type === 'INCOME' ? 'Income' : 'Expense'} Entry`}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </Select>
            </Field>
            <Field label="Amount (Rs)"><Input type="number" value={form.amount} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setForm((f) => ({ ...f, amount: Number(e.target.value) }))} /></Field>
          </div>
          <Field label="Category"><Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="e.g. Rent, Utilities, Salaries" /></Field>
          <Field label="Description"><Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={create.isPending}>Add entry</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
