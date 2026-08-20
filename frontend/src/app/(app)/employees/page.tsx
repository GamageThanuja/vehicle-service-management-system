'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Pencil, Percent, Plus, RotateCcw, Trash2, UserCog } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiGet, apiPatch, apiPost, apiDelete } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatCurrency, formatDate } from '@/lib/utils';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  role: string;
  isActive: boolean;
  commissionRate: string;
}
interface Summary {
  presentDays: number;
  totalCommission: number;
  attendance: { date: string; status: string }[];
  shifts: { date: string; startTime: string; endTime: string }[];
}

const ROLES = [
  'SUPER_ADMIN',
  'BRANCH_MANAGER',
  'SERVICE_ADVISOR',
  'MECHANIC',
  'CASHIER',
  'INVENTORY_MANAGER',
];

const blankForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  role: 'SERVICE_ADVISOR',
};

export default function EmployeesPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Employee | null>(null);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [form, setForm] = useState(blankForm);
  const [error, setError] = useState('');

  const [att, setAtt] = useState({ date: new Date().toISOString().slice(0, 10), status: 'PRESENT' });
  const [shift, setShift] = useState({
    date: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '17:00',
  });
  const [rate, setRate] = useState(0);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['employees'] });

  const { data: summary } = useQuery({
    queryKey: ['employee-summary', selected?.id],
    queryFn: () => apiGet<Summary>(`/employees/${selected!.id}/summary`),
    enabled: !!selected,
  });

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editing ? apiPatch(`/users/${editing.id}`, body) : apiPost('/users', body),
    onSuccess: () => {
      invalidate();
      setFormOpen(false);
    },
    meta: { successMessage: editing ? 'Employee updated' : 'Employee created' },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/users/${id}`),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
    },
    meta: { successMessage: 'Employee deactivated' },
  });
  const restore = useMutation({
    mutationFn: (id: string) => apiPatch(`/users/${id}`, { isActive: true }),
    onSuccess: invalidate,
    meta: { successMessage: 'Employee reactivated' },
  });

  const markAtt = useMutation({
    mutationFn: () => apiPost(`/employees/${selected!.id}/attendance`, att),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-summary', selected?.id] }),
    meta: { successMessage: 'Attendance marked' },
  });
  const addShift = useMutation({
    mutationFn: () => apiPost(`/employees/${selected!.id}/shifts`, shift),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-summary', selected?.id] }),
    meta: { successMessage: 'Shift scheduled' },
  });
  const setCommission = useMutation({
    mutationFn: () => apiPatch(`/employees/${selected!.id}/commission-rate`, { commissionRate: rate }),
    onSuccess: invalidate,
    meta: { successMessage: 'Commission rate updated' },
  });

  function openCreate() {
    setEditing(null);
    setForm(blankForm);
    setError('');
    setFormOpen(true);
  }
  function openEdit(e: Employee) {
    setEditing(e);
    setForm({
      firstName: e.firstName,
      lastName: e.lastName,
      email: e.email,
      phone: e.phone ?? '',
      password: '',
      role: e.role,
    });
    setError('');
    setFormOpen(true);
  }

  async function submit() {
    setError('');
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('First and last name are required.');
      return;
    }
    if (!editing && form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    const body: Record<string, unknown> = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || undefined,
      role: form.role,
    };
    // Password is only sent when creating, or when the user typed a new one.
    if (form.password) body.password = form.password;
    try {
      await save.mutateAsync(body);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const columns: Column<Employee>[] = [
    {
      header: 'Name',
      cell: (e) => (
        <span className="font-medium">
          {e.firstName} {e.lastName}
        </span>
      ),
    },
    { header: 'Email', cell: (e) => e.email },
    { header: 'Role', cell: (e) => <Badge tone="info">{e.role.replace(/_/g, ' ')}</Badge> },
    { header: 'Commission', cell: (e) => `${Number(e.commissionRate)}%` },
    {
      header: 'Status',
      cell: (e) =>
        e.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Employees"
        description="Staff records, attendance, shifts and commissions"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Employee
          </Button>
        }
      />
      <ResourceList<Employee>
        endpoint="/employees"
        queryKey="employees"
        columns={columns}
        searchPlaceholder="Search employees…"
        rowActions={(e) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelected(e);
                setRate(Number(e.commissionRate));
              }}
            >
              <UserCog className="h-4 w-4" /> Manage
            </Button>
            <Button variant="ghost" size="sm" onClick={() => openEdit(e)} aria-label="Edit employee">
              <Pencil className="h-4 w-4" />
            </Button>
            {e.isActive ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleting(e)}
                aria-label="Deactivate employee"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => restore.mutate(e.id)}
                aria-label="Reactivate employee"
              >
                <RotateCcw className="h-4 w-4 text-emerald-600" />
              </Button>
            )}
          </div>
        )}
      />

      {/* Create / edit */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Employee' : 'New Employee'}
        footer={
          <div className="flex items-center justify-end gap-2">
            {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {editing ? 'Save changes' : 'Create employee'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name" required>
              <Input
                value={form.firstName}
                onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
              />
            </Field>
            <Field label="Last name" required>
              <Input
                value={form.lastName}
                onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Email" required>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone">
              <Input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </Field>
            <Field label="Role" required>
              <Select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label={editing ? 'New password (leave blank to keep)' : 'Password'}
            required={!editing}
          >
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="At least 8 characters"
            />
          </Field>
        </div>
      </Dialog>

      {/* Manage: attendance / shifts / commission */}
      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.firstName} ${selected.lastName}` : ''}
        description={selected?.role.replace(/_/g, ' ')}
        className="max-w-3xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <Metric label="Present Days (30d)" value={summary?.presentDays ?? 0} />
              <Metric
                label="Total Commission"
                value={formatCurrency(summary?.totalCommission ?? 0)}
              />
              <Metric label="Commission Rate" value={`${Number(selected.commissionRate)}%`} />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 flex items-center gap-1 text-sm font-semibold">
                  <CalendarPlus className="h-4 w-4" /> Attendance
                </p>
                <Field label="Date">
                  <Input
                    type="date"
                    value={att.date}
                    onChange={(e) => setAtt((a) => ({ ...a, date: e.target.value }))}
                  />
                </Field>
                <Field label="Status" className="mt-2">
                  <Select
                    value={att.status}
                    onChange={(e) => setAtt((a) => ({ ...a, status: e.target.value }))}
                  >
                    {['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  className="mt-2 w-full"
                  size="sm"
                  onClick={() => markAtt.mutate()}
                  disabled={markAtt.isPending}
                >
                  Mark
                </Button>
              </div>

              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 flex items-center gap-1 text-sm font-semibold">
                  <CalendarPlus className="h-4 w-4" /> Shift
                </p>
                <Field label="Date">
                  <Input
                    type="date"
                    value={shift.date}
                    onChange={(e) => setShift((s) => ({ ...s, date: e.target.value }))}
                  />
                </Field>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Field label="From">
                    <Input
                      value={shift.startTime}
                      onChange={(e) => setShift((s) => ({ ...s, startTime: e.target.value }))}
                    />
                  </Field>
                  <Field label="To">
                    <Input
                      value={shift.endTime}
                      onChange={(e) => setShift((s) => ({ ...s, endTime: e.target.value }))}
                    />
                  </Field>
                </div>
                <Button
                  className="mt-2 w-full"
                  size="sm"
                  onClick={() => addShift.mutate()}
                  disabled={addShift.isPending}
                >
                  Schedule
                </Button>
              </div>

              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 flex items-center gap-1 text-sm font-semibold">
                  <Percent className="h-4 w-4" /> Commission
                </p>
                <Field label="Rate (% of sales)">
                  <Input
                    type="number"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                  />
                </Field>
                <Button
                  className="mt-2 w-full"
                  size="sm"
                  onClick={() => setCommission.mutate()}
                  disabled={setCommission.isPending}
                >
                  Save rate
                </Button>
              </div>
            </div>

            {summary && summary.shifts.length > 0 && (
              <div className="text-sm">
                <p className="mb-1 font-semibold">Recent shifts</p>
                <div className="flex flex-wrap gap-2">
                  {summary.shifts.slice(0, 6).map((s, i) => (
                    <Badge key={i} tone="default">
                      {formatDate(s.date)} · {s.startTime}–{s.endTime}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Deactivate employee?"
        message={`${deleting?.firstName ?? ''} ${deleting?.lastName ?? ''} will lose access. You can reactivate them later.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );
}
