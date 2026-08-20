'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatCurrency, formatDate } from '@/lib/utils';

interface Movement { id: string; type: string; amount: string; reason?: string | null; createdAt: string }
interface Session {
  id: string;
  code: string;
  openingFloat: string;
  openedAt: string;
  branch?: { name: string } | null;
  movements: Movement[];
}
interface CurrentState { open: boolean; session?: Session; balance?: number }

interface HistorySession {
  id: string;
  code: string;
  status: string;
  openingFloat: string;
  closingCounted?: string | null;
  variance?: string | null;
  openedAt: string;
  closedAt?: string | null;
  _count?: { movements: number };
}

const MOVE_LABEL: Record<string, string> = {
  CASH_IN: 'Cash In', CASH_OUT: 'Cash Out', SALE: 'Sale', REFUND: 'Refund',
};

export default function CashRegisterPage() {
  const qc = useQueryClient();
  const [openDrawerOpen, setOpenDrawerOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [error, setError] = useState('');
  const [openingFloat, setOpeningFloat] = useState(0);
  const [move, setMove] = useState({ type: 'CASH_IN', amount: 0, reason: '' });
  const [counted, setCounted] = useState(0);

  const { data: current } = useQuery({
    queryKey: ['cash-current'],
    queryFn: () => apiGet<CurrentState>('/cash-register/current'),
    refetchInterval: 20000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['cash-current'] });
    qc.invalidateQueries({ queryKey: ['cash-history'] });
  };

  const openDrawer = useMutation({
    mutationFn: (b: Record<string, unknown>) => apiPost('/cash-register/open', b),
    onSuccess: () => { invalidate(); setOpenDrawerOpen(false); },
    meta: { successMessage: 'Cash drawer opened' },
  });
  const addMovement = useMutation({
    mutationFn: (b: Record<string, unknown>) => apiPost('/cash-register/movements', b),
    onSuccess: () => { invalidate(); setMoveOpen(false); },
    meta: { successMessage: 'Cash movement recorded' },
  });
  const closeDrawer = useMutation({
    mutationFn: (b: Record<string, unknown>) => apiPost('/cash-register/close', b),
    onSuccess: () => { invalidate(); setCloseOpen(false); },
    meta: { successMessage: 'Cash drawer closed & reconciled' },
  });

  const isOpen = current?.open;
  const balance = current?.balance ?? 0;
  const expectedVariance = counted - balance;

  const historyCols: Column<HistorySession>[] = [
    { header: 'Code', cell: (s) => <span className="font-mono text-xs">{s.code}</span> },
    { header: 'Status', cell: (s) => <Badge tone={statusTone(s.status)}>{s.status}</Badge> },
    { header: 'Opening', cell: (s) => formatCurrency(s.openingFloat) },
    { header: 'Counted', cell: (s) => (s.closingCounted != null ? formatCurrency(s.closingCounted) : '—') },
    {
      header: 'Variance',
      cell: (s) =>
        s.variance == null ? '—' : (
          <span className={Number(s.variance) === 0 ? '' : Number(s.variance) < 0 ? 'text-destructive' : 'text-emerald-600'}>
            {formatCurrency(s.variance)}
          </span>
        ),
    },
    { header: 'Opened', cell: (s) => formatDate(s.openedAt) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cash Register"
        description="Open/close the drawer, track cash movements and reconcile shifts"
        action={
          isOpen ? (
            <Button variant="outline" onClick={() => { setCounted(0); setError(''); setCloseOpen(true); }}>
              <Lock className="h-4 w-4" /> Close Drawer
            </Button>
          ) : (
            <Button onClick={() => { setOpeningFloat(0); setError(''); setOpenDrawerOpen(true); }}>
              <Unlock className="h-4 w-4" /> Open Drawer
            </Button>
          )
        }
      />

      {isOpen && current?.session ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Current Balance"
              value={formatCurrency(balance)}
              icon={Wallet}
              tone="green"
            />
            <StatCard
              label="Opening Float"
              value={formatCurrency(current.session.openingFloat)}
              tone="teal"
            />
            <StatCard
              label="Session"
              value={<span className="font-mono text-lg">{current.session.code}</span>}
              tone="blue"
              note={`Opened ${formatDate(current.session.openedAt)}`}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(['CASH_IN', 'CASH_OUT', 'SALE', 'REFUND'] as const).map((t) => (
              <Button key={t} variant="outline" onClick={() => { setMove({ type: t, amount: 0, reason: '' }); setError(''); setMoveOpen(true); }}>
                {['CASH_IN', 'SALE'].includes(t) ? <ArrowDownCircle className="h-4 w-4 text-emerald-600" /> : <ArrowUpCircle className="h-4 w-4 text-destructive" />}
                {MOVE_LABEL[t]}
              </Button>
            ))}
          </div>

          <Card>
            <div className="border-b border-border p-4 text-sm font-semibold">Drawer Ledger</div>
            <div className="divide-y divide-border">
              {current.session.movements.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No movements yet.</p>}
              {current.session.movements.map((m) => {
                const isIn = ['CASH_IN', 'SALE'].includes(m.type);
                return (
                  <div key={m.id} className="flex items-center justify-between p-4">
                    <div>
                      <span className="font-medium">{MOVE_LABEL[m.type]}</span>
                      {m.reason && <span className="ml-2 text-sm text-muted-foreground">— {m.reason}</span>}
                      <div className="text-xs text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</div>
                    </div>
                    <span className={isIn ? 'font-semibold text-emerald-600' : 'font-semibold text-destructive'}>
                      {isIn ? '+' : '−'} {formatCurrency(m.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted"><Wallet className="h-6 w-6 text-muted-foreground" /></div>
            <p className="font-medium">The cash drawer is closed</p>
            <p className="text-sm text-muted-foreground">Open the drawer with a starting float to begin a shift.</p>
          </CardContent>
        </Card>
      )}

      <div>
        <h2 className="mb-2 text-lg font-semibold">Shift History</h2>
        <ResourceList<HistorySession>
          endpoint="/cash-register/history"
          queryKey="cash-history"
          columns={historyCols}
          searchPlaceholder="Search sessions…"
        />
      </div>

      {/* Open drawer */}
      <Dialog open={openDrawerOpen} onClose={() => setOpenDrawerOpen(false)} title="Open Cash Drawer" className="max-w-md">
        <div className="space-y-4">
          <Field label="Opening float (Rs)" required>
            <Input type="number" value={openingFloat} onChange={(e) => setOpeningFloat(Number(e.target.value))} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenDrawerOpen(false)}>Cancel</Button>
            <Button onClick={async () => { setError(''); try { await openDrawer.mutateAsync({ openingFloat }); } catch (e) { setError(apiErrorMessage(e)); } }} disabled={openDrawer.isPending}>
              Open drawer
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Movement */}
      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} title="Record Cash Movement" className="max-w-md">
        <div className="space-y-4">
          <Field label="Type">
            <Select value={move.type} onChange={(e) => setMove((m) => ({ ...m, type: e.target.value }))}>
              <option value="CASH_IN">Cash In</option>
              <option value="CASH_OUT">Cash Out</option>
              <option value="SALE">Sale</option>
              <option value="REFUND">Refund</option>
            </Select>
          </Field>
          <Field label="Amount (Rs)" required><Input type="number" value={move.amount} onChange={(e) => setMove((m) => ({ ...m, amount: Number(e.target.value) }))} /></Field>
          <Field label="Reason"><Input value={move.reason} onChange={(e) => setMove((m) => ({ ...m, reason: e.target.value }))} placeholder="Optional" /></Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setMoveOpen(false)}>Cancel</Button>
            <Button onClick={async () => { setError(''); if (move.amount <= 0) { setError('Enter an amount.'); return; } try { await addMovement.mutateAsync({ type: move.type, amount: move.amount, reason: move.reason || undefined }); } catch (e) { setError(apiErrorMessage(e)); } }} disabled={addMovement.isPending}>
              Record
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Close drawer */}
      <Dialog open={closeOpen} onClose={() => setCloseOpen(false)} title="Close & Reconcile Drawer" className="max-w-md">
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Expected in drawer</span><span className="font-semibold">{formatCurrency(balance)}</span></div>
          </div>
          <Field label="Counted cash (Rs)" required>
            <Input type="number" value={counted} onChange={(e) => setCounted(Number(e.target.value))} />
          </Field>
          <div className="rounded-lg border border-border p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Variance</span>
              <span className={expectedVariance === 0 ? 'font-semibold' : expectedVariance < 0 ? 'font-semibold text-destructive' : 'font-semibold text-emerald-600'}>
                {formatCurrency(expectedVariance)} {expectedVariance < 0 ? '(short)' : expectedVariance > 0 ? '(over)' : ''}
              </span>
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCloseOpen(false)}>Cancel</Button>
            <Button onClick={async () => { setError(''); try { await closeDrawer.mutateAsync({ countedAmount: counted }); } catch (e) { setError(apiErrorMessage(e)); } }} disabled={closeDrawer.isPending}>
              Close drawer
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
