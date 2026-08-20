'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, MessageSquarePlus, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge, statusTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatDate } from '@/lib/utils';
import type { Customer, Paginated } from '@/types';

interface Reminder {
  id: string;
  title: string;
  dueDate: string;
  status: string;
  customer?: { firstName: string; lastName: string; phone: string };
}
interface Comm {
  id: string;
  channel: string;
  direction: string;
  subject?: string | null;
  body: string;
  createdAt: string;
  customer?: { firstName: string; lastName: string };
}

const CHANNELS = ['CALL', 'EMAIL', 'SMS', 'WHATSAPP', 'IN_PERSON'];

export default function EngagementPage() {
  const qc = useQueryClient();
  const [reminderOpen, setReminderOpen] = useState(false);
  const [commOpen, setCommOpen] = useState(false);
  const [error, setError] = useState('');
  const [rForm, setRForm] = useState({ customerId: '', title: '', dueDate: '', notes: '' });
  const [cForm, setCForm] = useState({ customerId: '', channel: 'CALL', direction: 'OUTBOUND', subject: '', body: '' });

  const { data: customers } = useQuery({
    queryKey: ['customers', 'all-for-select'],
    queryFn: () => apiGet<Paginated<Customer>>('/customers', { limit: 100 }),
  });

  const createReminder = useMutation({
    mutationFn: (b: { customerId: string; body: Record<string, unknown> }) => apiPost(`/customers/${b.customerId}/reminders`, b.body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['reminders'] }); setReminderOpen(false); },
    meta: { successMessage: 'Reminder added' },
  });
  const reminderStatus = useMutation({
    mutationFn: (b: { id: string; status: string }) => apiPatch(`/customers/reminders/${b.id}/status`, { status: b.status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reminders'] }),
    meta: { successMessage: 'Reminder updated' },
  });
  const createComm = useMutation({
    mutationFn: (b: { customerId: string; body: Record<string, unknown> }) => apiPost(`/customers/${b.customerId}/communications`, b.body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['communications'] }); setCommOpen(false); },
    meta: { successMessage: 'Communication logged' },
  });

  async function submitReminder() {
    setError('');
    if (!rForm.customerId || !rForm.title || !rForm.dueDate) { setError('Customer, title and due date are required.'); return; }
    try {
      await createReminder.mutateAsync({ customerId: rForm.customerId, body: { title: rForm.title, notes: rForm.notes || undefined, dueDate: new Date(rForm.dueDate).toISOString() } });
    } catch (e) { setError(apiErrorMessage(e)); }
  }
  async function submitComm() {
    setError('');
    if (!cForm.customerId || !cForm.body) { setError('Customer and message are required.'); return; }
    try {
      await createComm.mutateAsync({ customerId: cForm.customerId, body: { channel: cForm.channel, direction: cForm.direction, subject: cForm.subject || undefined, body: cForm.body } });
    } catch (e) { setError(apiErrorMessage(e)); }
  }

  const reminderCols: Column<Reminder>[] = [
    { header: 'Customer', cell: (r) => (r.customer ? `${r.customer.firstName} ${r.customer.lastName}` : '—') },
    { header: 'Title', cell: (r) => <span className="font-medium">{r.title}</span> },
    { header: 'Due', cell: (r) => formatDate(r.dueDate) },
    { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];
  const commCols: Column<Comm>[] = [
    { header: 'Customer', cell: (c) => (c.customer ? `${c.customer.firstName} ${c.customer.lastName}` : '—') },
    { header: 'Channel', cell: (c) => <Badge tone="info">{c.channel}</Badge> },
    { header: 'Dir', cell: (c) => c.direction },
    { header: 'Message', cell: (c) => <span className="text-sm">{c.subject ? `${c.subject}: ` : ''}{c.body}</span> },
    { header: 'When', cell: (c) => formatDate(c.createdAt) },
  ];

  return (
    <div className="space-y-8">
      <div>
        <PageHeader
          title="Reminders"
          description="Follow-ups and service reminders"
          action={<Button onClick={() => { setRForm({ customerId: '', title: '', dueDate: '', notes: '' }); setError(''); setReminderOpen(true); }}><Bell className="h-4 w-4" /> Add Reminder</Button>}
        />
        <ResourceList<Reminder>
          endpoint="/customers/engagement/reminders"
          queryKey="reminders"
          columns={reminderCols}
          searchPlaceholder="Search reminders…"
          rowActions={(r) =>
            r.status === 'PENDING' ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => reminderStatus.mutate({ id: r.id, status: 'DONE' })}>
                  <Check className="h-4 w-4 text-emerald-600" /> Done
                </Button>
                <Button variant="ghost" size="sm" onClick={() => reminderStatus.mutate({ id: r.id, status: 'DISMISSED' })}>
                  Dismiss
                </Button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )
          }
        />
      </div>

      <div>
        <PageHeader
          title="Communication Logs"
          description="Record of calls, emails and messages"
          action={<Button onClick={() => { setCForm({ customerId: '', channel: 'CALL', direction: 'OUTBOUND', subject: '', body: '' }); setError(''); setCommOpen(true); }}><MessageSquarePlus className="h-4 w-4" /> Log Communication</Button>}
        />
        <ResourceList<Comm>
          endpoint="/customers/engagement/communications"
          queryKey="communications"
          columns={commCols}
          searchPlaceholder="Search communications…"
        />
      </div>

      {/* Reminder modal */}
      <Dialog open={reminderOpen} onClose={() => setReminderOpen(false)} title="Add Reminder">
        <div className="space-y-4">
          <Field label="Customer" required>
            <Select value={rForm.customerId} onChange={(e) => setRForm((f) => ({ ...f, customerId: e.target.value }))}>
              <option value="">Select customer…</option>
              {customers?.items.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
            </Select>
          </Field>
          <Field label="Title" required><Input value={rForm.title} onChange={(e) => setRForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Service due reminder call" /></Field>
          <Field label="Due date" required><Input type="date" value={rForm.dueDate} onChange={(e) => setRForm((f) => ({ ...f, dueDate: e.target.value }))} /></Field>
          <Field label="Notes"><Input value={rForm.notes} onChange={(e) => setRForm((f) => ({ ...f, notes: e.target.value }))} /></Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReminderOpen(false)}>Cancel</Button>
            <Button onClick={submitReminder} disabled={createReminder.isPending}>Add reminder</Button>
          </div>
        </div>
      </Dialog>

      {/* Communication modal */}
      <Dialog open={commOpen} onClose={() => setCommOpen(false)} title="Log Communication">
        <div className="space-y-4">
          <Field label="Customer" required>
            <Select value={cForm.customerId} onChange={(e) => setCForm((f) => ({ ...f, customerId: e.target.value }))}>
              <option value="">Select customer…</option>
              {customers?.items.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Channel">
              <Select value={cForm.channel} onChange={(e) => setCForm((f) => ({ ...f, channel: e.target.value }))}>
                {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Direction">
              <Select value={cForm.direction} onChange={(e) => setCForm((f) => ({ ...f, direction: e.target.value }))}>
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
              </Select>
            </Field>
          </div>
          <Field label="Subject"><Input value={cForm.subject} onChange={(e) => setCForm((f) => ({ ...f, subject: e.target.value }))} /></Field>
          <Field label="Message" required><Textarea value={cForm.body} onChange={(e) => setCForm((f) => ({ ...f, body: e.target.value }))} /></Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCommOpen(false)}>Cancel</Button>
            <Button onClick={submitComm} disabled={createComm.isPending}>Save log</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
