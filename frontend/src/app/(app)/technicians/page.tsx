'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Pencil, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Select } from '@/components/ui/field';
import { Column, ResourceList } from '@/components/resource-list';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { formatCurrency } from '@/lib/utils';
import type { Paginated } from '@/types';

interface Mechanic {
  id: string;
  employeeCode: string;
  specialty?: string | null;
  hourlyRate?: string | number;
  isAvailable: boolean;
  userId: string;
  user: { firstName: string; lastName: string; email?: string };
  skills?: { name: string; level: number }[];
  _count?: { workOrders: number };
}

interface Productivity {
  completedJobs: number;
  inProgressJobs: number;
  laborHours: number;
  revenueGenerated: number;
}

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
}

const blankForm = { userId: '', employeeCode: '', specialty: '', hourlyRate: 0, isAvailable: true };

export default function TechniciansPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Mechanic | null>(null);
  const [editing, setEditing] = useState<Mechanic | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Mechanic | null>(null);
  const [skillsFor, setSkillsFor] = useState<Mechanic | null>(null);
  const [form, setForm] = useState(blankForm);
  const [skill, setSkill] = useState({ name: '', level: 3 });
  const [error, setError] = useState('');

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mechanics'] });
    qc.invalidateQueries({ queryKey: ['mechanic-detail'] });
  };

  const { data: metrics, isLoading } = useQuery({
    queryKey: ['mechanic-metrics', selected?.id],
    queryFn: () => apiGet<Productivity>(`/mechanics/${selected!.id}/productivity`),
    enabled: !!selected,
  });
  const { data: employees } = useQuery({
    queryKey: ['employees', 'for-mechanic'],
    queryFn: () => apiGet<Paginated<EmployeeOption>>('/employees', { limit: 100 }),
    enabled: formOpen,
  });
  // Used to hide staff who already have a technician profile — userId is one-to-one.
  const { data: allMechanics } = useQuery({
    queryKey: ['mechanics', 'linked-users'],
    queryFn: () => apiGet<Paginated<Mechanic>>('/mechanics', { limit: 100 }),
    enabled: formOpen && !editing,
  });
  const linkedUserIds = new Set((allMechanics?.items ?? []).map((m) => m.userId));
  const availableStaff = (employees?.items ?? []).filter((u) => !linkedUserIds.has(u.id));

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editing ? apiPatch(`/mechanics/${editing.id}`, body) : apiPost('/mechanics', body),
    onSuccess: () => {
      invalidate();
      setFormOpen(false);
    },
    meta: { successMessage: editing ? 'Technician updated' : 'Technician added' },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/mechanics/${id}`),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
    },
    meta: { successMessage: 'Technician removed' },
  });
  const addSkill = useMutation({
    mutationFn: () => apiPost(`/mechanics/${skillsFor!.id}/skills`, skill),
    onSuccess: () => {
      invalidate();
      setSkill({ name: '', level: 3 });
    },
    meta: { successMessage: 'Skill saved' },
  });
  const dropSkill = useMutation({
    mutationFn: (name: string) =>
      apiDelete(`/mechanics/${skillsFor!.id}/skills/${encodeURIComponent(name)}`),
    onSuccess: invalidate,
    meta: { successMessage: 'Skill removed' },
  });

  function openCreate() {
    setEditing(null);
    setForm(blankForm);
    setError('');
    setFormOpen(true);
  }
  function openEdit(m: Mechanic) {
    setEditing(m);
    setForm({
      userId: m.userId,
      employeeCode: m.employeeCode,
      specialty: m.specialty ?? '',
      hourlyRate: Number(m.hourlyRate ?? 0),
      isAvailable: m.isAvailable,
    });
    setError('');
    setFormOpen(true);
  }

  async function submit() {
    setError('');
    if (!editing && !form.userId) {
      setError('Select the staff member this technician profile belongs to.');
      return;
    }
    if (!form.employeeCode.trim()) {
      setError('Employee code is required.');
      return;
    }
    const body: Record<string, unknown> = {
      employeeCode: form.employeeCode.trim(),
      specialty: form.specialty.trim() || undefined,
      hourlyRate: Number(form.hourlyRate) || 0,
    };
    if (editing) body.isAvailable = form.isAvailable;
    else body.userId = form.userId;
    try {
      await save.mutateAsync(body);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  // Read the mechanic back from the server so the dialog reflects skill edits. The list
  // cache cannot be reused: ResourceList keys its query by search/page/params, not by name.
  const { data: skillsDetail } = useQuery({
    queryKey: ['mechanic-detail', skillsFor?.id],
    queryFn: () => apiGet<Mechanic>(`/mechanics/${skillsFor!.id}`),
    enabled: !!skillsFor,
  });
  const skillsTarget = skillsDetail ?? skillsFor;

  const columns: Column<Mechanic>[] = [
    { header: 'Emp Code', cell: (m) => <span className="font-mono text-xs">{m.employeeCode}</span> },
    {
      header: 'Name',
      cell: (m) => (
        <span className="font-medium">
          {m.user.firstName} {m.user.lastName}
        </span>
      ),
    },
    { header: 'Specialty', cell: (m) => m.specialty ?? '—' },
    {
      header: 'Skills',
      cell: (m) => (
        <div className="flex flex-wrap gap-1">
          {(m.skills ?? []).slice(0, 3).map((s) => (
            <Badge key={s.name} tone="info">
              {s.name} · L{s.level}
            </Badge>
          ))}
          {(m.skills ?? []).length === 0 && <span className="text-muted-foreground">—</span>}
        </div>
      ),
    },
    { header: 'Jobs', cell: (m) => m._count?.workOrders ?? 0 },
    {
      header: 'Available',
      cell: (m) =>
        m.isAvailable ? <Badge tone="success">Yes</Badge> : <Badge tone="warning">Busy</Badge>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Technicians"
        description="Technician profiles, skills and performance"
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Technician
          </Button>
        }
      />
      <ResourceList<Mechanic>
        endpoint="/mechanics"
        queryKey="mechanics"
        columns={columns}
        searchPlaceholder="Search technicians…"
        rowActions={(m) => (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setSelected(m)}>
              <BarChart3 className="h-4 w-4" /> Metrics
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSkillsFor(m)}>
              Skills
            </Button>
            <Button variant="ghost" size="sm" onClick={() => openEdit(m)} aria-label="Edit technician">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleting(m)}
              aria-label="Remove technician"
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )}
      />

      {/* Create / edit */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Technician' : 'New Technician'}
        footer={
          <div className="flex items-center justify-end gap-2">
            {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {editing ? 'Save changes' : 'Create technician'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {!editing && (
            <Field label="Staff member" required>
              <Select
                value={form.userId}
                onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
              >
                <option value="">Select employee…</option>
                {availableStaff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName} · {u.role.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
              {employees && availableStaff.length === 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Every staff member already has a technician profile. Add an employee first.
                </p>
              )}
            </Field>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Employee code" required>
              <Input
                value={form.employeeCode}
                onChange={(e) => setForm((f) => ({ ...f, employeeCode: e.target.value }))}
                placeholder="e.g. TECH-004"
              />
            </Field>
            <Field label="Hourly rate (Rs)">
              <Input
                type="number"
                value={form.hourlyRate}
                onChange={(e) => setForm((f) => ({ ...f, hourlyRate: Number(e.target.value) }))}
              />
            </Field>
          </div>
          <Field label="Specialty">
            <Input
              value={form.specialty}
              onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
              placeholder="e.g. Hybrid systems, Diesel engines"
            />
          </Field>
          {editing && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              Available for new jobs
            </label>
          )}
        </div>
      </Dialog>

      {/* Skills */}
      <Dialog
        open={!!skillsFor}
        onClose={() => setSkillsFor(null)}
        title={
          skillsTarget
            ? `Skills — ${skillsTarget.user.firstName} ${skillsTarget.user.lastName}`
            : 'Skills'
        }
        className="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(skillsTarget?.skills ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No skills recorded yet.</p>
            )}
            {(skillsTarget?.skills ?? []).map((s) => (
              <span
                key={s.name}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs"
              >
                {s.name} · L{s.level}
                <button
                  type="button"
                  onClick={() => dropSkill.mutate(s.name)}
                  aria-label={`Remove ${s.name}`}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
            <Field label="Skill">
              <Input
                value={skill.name}
                onChange={(e) => setSkill((s) => ({ ...s, name: e.target.value }))}
                placeholder="e.g. Brake systems"
              />
            </Field>
            <Field label="Level">
              <Select
                value={String(skill.level)}
                onChange={(e) => setSkill((s) => ({ ...s, level: Number(e.target.value) }))}
                className="w-20"
              >
                {[1, 2, 3, 4, 5].map((l) => (
                  <option key={l} value={l}>
                    L{l}
                  </option>
                ))}
              </Select>
            </Field>
            <Button onClick={() => skill.name.trim() && addSkill.mutate()} disabled={addSkill.isPending}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Metrics */}
      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={
          selected ? `${selected.user.firstName} ${selected.user.lastName} — Performance` : ''
        }
        className="max-w-md"
      >
        {isLoading || !metrics ? (
          <p className="text-sm text-muted-foreground">Loading metrics…</p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Completed Jobs" value={metrics.completedJobs} />
            <Metric label="In Progress" value={metrics.inProgressJobs} />
            <Metric label="Labour Hours" value={metrics.laborHours} />
            <Metric label="Revenue Generated" value={formatCurrency(metrics.revenueGenerated)} />
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Remove technician?"
        message={`${deleting?.user.firstName ?? ''} ${deleting?.user.lastName ?? ''} will no longer be assignable to jobs. Their completed work history is kept.`}
        confirmLabel="Remove"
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
