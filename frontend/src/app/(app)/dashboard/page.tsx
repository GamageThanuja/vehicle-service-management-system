'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  Car,
  ClipboardList,
  DollarSign,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Badge, statusTone } from '@/components/ui/badge';
import { Select } from '@/components/ui/field';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import {
  AreaChart,
  BarChart,
  CHART_COLORS,
  Gauge,
  HBarChart,
  LineChart,
  PieChart,
  ProgressRing,
} from '@/components/charts/mini-charts';
import { apiGet } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import type {
  DashboardKpis,
  Paginated,
  RevenuePoint,
  ThroughputPoint,
  TopMechanicPoint,
  WorkOrderStatusPoint,
} from '@/types';

const kpiCards = [
  { key: 'monthlyRevenue', label: 'Revenue (this month)', icon: DollarSign, money: true, tone: 'green' },
  { key: 'dailyRevenue', label: 'Revenue (today)', icon: Wallet, money: true, tone: 'teal' },
  { key: 'openWorkOrders', label: 'Open job cards', icon: ClipboardList, money: false, tone: 'blue' },
  { key: 'vehiclesServicedThisMonth', label: 'Vehicles serviced', icon: Car, money: false, tone: 'teal' },
  { key: 'newCustomersThisMonth', label: 'New customers', icon: UserPlus, money: false, tone: 'green' },
  {
    key: 'lowStockItems',
    label: 'Low stock',
    icon: AlertTriangle,
    money: false,
    tone: 'red',
    note: 'Needs reordering',
  },
] as const;

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'hsl(var(--chart-1))',
  IN_PROGRESS: 'hsl(var(--chart-3))',
  WAITING_PARTS: 'hsl(var(--chart-4))',
  QUALITY_CHECK: 'hsl(var(--chart-1) / 0.55)',
  COMPLETED: 'hsl(var(--chart-2))',
  DELIVERED: 'hsl(var(--chart-2) / 0.55)',
  CANCELLED: 'hsl(var(--chart-5))',
};

interface Valuation {
  totalItems: number;
  totalUnits: number;
  costValue: number;
  retailValue: number;
  potentialProfit: number;
}
interface AccountingSummary {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  accountsReceivable: number;
  accountsPayable: number;
}
interface Bay {
  id: string;
  code: string;
  isOccupied: boolean;
}
interface PaymentsReport {
  rows: { method: string; amount: number; count: number }[];
  total: number;
}
interface InvoiceRow {
  id: string;
  code: string;
  status: string;
  total: string | number;
  createdAt: string;
  customer?: { firstName: string; lastName: string };
}

function titleCase(s: string) {
  return s
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Card wrapper with a consistent heading + optional subtitle. */
function Panel({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="p-5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {subtitle && <p className="mb-3 mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        {!subtitle && <div className="mb-3" />}
        {children}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [days, setDays] = useState(30);

  const { data: kpis } = useQuery({
    queryKey: ['dashboard', 'kpis'],
    queryFn: () => apiGet<DashboardKpis>('/dashboard/kpis'),
  });
  const { data: throughput } = useQuery({
    queryKey: ['dashboard', 'throughput', days],
    queryFn: () => apiGet<ThroughputPoint[]>('/dashboard/throughput', { days }),
  });
  const { data: revenue } = useQuery({
    queryKey: ['dashboard', 'revenue'],
    queryFn: () => apiGet<RevenuePoint[]>('/dashboard/revenue-trend'),
  });
  const { data: statuses } = useQuery({
    queryKey: ['dashboard', 'wo-status'],
    queryFn: () => apiGet<WorkOrderStatusPoint[]>('/dashboard/work-order-status'),
  });
  const { data: mechanics } = useQuery({
    queryKey: ['dashboard', 'top-mechanics'],
    queryFn: () => apiGet<TopMechanicPoint[]>('/dashboard/top-mechanics'),
  });
  const { data: valuation } = useQuery({
    queryKey: ['dashboard', 'valuation'],
    queryFn: () => apiGet<Valuation>('/inventory/valuation'),
  });
  const { data: accounting } = useQuery({
    queryKey: ['dashboard', 'accounting'],
    queryFn: () => apiGet<AccountingSummary>('/accounting/summary'),
  });
  const { data: bays } = useQuery({
    queryKey: ['dashboard', 'bays'],
    queryFn: () => apiGet<Bay[]>('/bays/occupancy'),
  });
  const { data: payments } = useQuery({
    queryKey: ['dashboard', 'payments-report'],
    queryFn: () => apiGet<PaymentsReport>('/sales/report/payments'),
  });
  const { data: invoices } = useQuery({
    queryKey: ['dashboard', 'recent-invoices'],
    queryFn: () => apiGet<Paginated<InvoiceRow>>('/invoices', { limit: 6, sortBy: 'createdAt' }),
  });

  const points = throughput ?? [];
  const rangeLabel =
    points.length > 0
      ? `${new Date(points[0].date).toLocaleDateString('en-LK', { day: '2-digit', month: 'short' })} – ${new Date(
          points[points.length - 1].date,
        ).toLocaleDateString('en-LK', { day: '2-digit', month: 'short', year: 'numeric' })}`
      : '—';

  const occupied = (bays ?? []).filter((b) => b.isOccupied).length;
  const bayUtilisation = bays && bays.length > 0 ? (occupied / bays.length) * 100 : 0;

  const invoiceRows = invoices?.items ?? [];
  const paidCount = invoiceRows.filter((i) => i.status === 'PAID').length;
  const collectionRate = invoiceRows.length > 0 ? (paidCount / invoiceRows.length) * 100 : 0;

  const money = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={String(days)}
          onChange={(e) => setDays(Number(e.target.value))}
          className="h-10 w-auto min-w-[10rem] rounded-full bg-card"
          aria-label="Reporting period"
        >
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="180">Last 180 days</option>
        </Select>
        <div className="ml-auto flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground">
          <CalendarDays className="h-4 w-4" />
          {rangeLabel}
        </div>
      </div>

      {/* KPI rail cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map(({ key, label, icon, money: isMoney, tone, ...rest }) => {
          const value = kpis?.[key as keyof DashboardKpis];
          return (
            <StatCard
              key={key}
              label={label}
              icon={icon}
              tone={tone}
              note={'note' in rest ? (rest.note as string) : undefined}
              value={
                kpis === undefined
                  ? '—'
                  : isMoney
                    ? formatCurrency(value as number)
                    : (value as number)
              }
            />
          );
        })}
      </div>

      {/* Throughput — line */}
      <Panel
        title="Throughput (started vs completed)"
        subtitle="Job cards opened and closed over the selected period."
      >
        <LineChart
          labels={points.map((p) =>
            new Date(p.date).toLocaleDateString('en-LK', { day: '2-digit', month: 'short' }),
          )}
          series={[
            { name: 'Started', color: 'hsl(var(--chart-1))', values: points.map((p) => p.started) },
            {
              name: 'Completed',
              color: 'hsl(var(--chart-2))',
              values: points.map((p) => p.completed),
            },
          ]}
          height={230}
        />
      </Panel>

      {/* Donut + pie + rings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Job cards by status" subtitle="Share of the current workload.">
          <PieChart
            donut
            centerLabel="job cards"
            data={(statuses ?? []).map((s) => ({
              label: titleCase(s.status),
              value: s.count,
              color: STATUS_COLORS[s.status],
            }))}
          />
        </Panel>

        <Panel title="Revenue by payment method" subtitle="All collected payments.">
          <PieChart
            data={(payments?.rows ?? []).map((r, i) => ({
              label: titleCase(r.method),
              value: r.amount,
              color: CHART_COLORS[i % CHART_COLORS.length],
            }))}
            format={(n) => formatCurrency(n)}
          />
        </Panel>

        <Panel title="Utilisation" subtitle="Bay occupancy and invoice collection.">
          <div className="flex items-center justify-around gap-4 pt-1">
            <ProgressRing
              value={bayUtilisation}
              label={`Bays in use (${occupied}/${bays?.length ?? 0})`}
              color="hsl(var(--chart-3))"
            />
            <ProgressRing
              value={collectionRate}
              label={`Invoices paid (${paidCount}/${invoiceRows.length})`}
              color="hsl(var(--chart-2))"
            />
          </div>
        </Panel>
      </div>

      {/* Area + ranked bars */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Revenue trend" subtitle="Collected payments per month.">
          <AreaChart
            labels={(revenue ?? []).map((r) =>
              new Date(`${r.month}-01`).toLocaleDateString('en-LK', {
                month: 'short',
                year: '2-digit',
              }),
            )}
            series={[
              {
                name: 'Revenue',
                color: 'hsl(var(--chart-3))',
                values: (revenue ?? []).map((r) => r.total),
              },
            ]}
            height={220}
            format={money}
          />
        </Panel>

        <Panel title="Top technicians" subtitle="By completed job cards.">
          <HBarChart data={(mechanics ?? []).map((m) => ({ label: m.name, value: m.completed }))} />
        </Panel>
      </div>

      {/* Columns + gauge */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          title="Income vs expense"
          subtitle="Ledger totals to date."
          className="lg:col-span-2"
        >
          <BarChart
            height={200}
            format={(n) => formatCurrency(n)}
            data={[
              {
                label: 'Income',
                value: accounting?.totalIncome ?? 0,
                color: 'hsl(var(--chart-2))',
              },
              {
                label: 'Expense',
                value: accounting?.totalExpense ?? 0,
                color: 'hsl(var(--chart-5))',
              },
              {
                label: 'Receivable',
                value: accounting?.accountsReceivable ?? 0,
                color: 'hsl(var(--chart-4))',
              },
              {
                label: 'Payable',
                value: accounting?.accountsPayable ?? 0,
                color: 'hsl(var(--chart-1))',
              },
            ]}
          />
        </Panel>

        <Panel title="Stock pressure" subtitle="Items at or below reorder level.">
          <Gauge
            value={kpis?.lowStockItems ?? 0}
            max={valuation?.totalItems ?? 1}
            label={`of ${valuation?.totalItems ?? 0} tracked items`}
          />
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-center">
            <div>
              <p className="text-[11px] text-muted-foreground">Stock at cost</p>
              <p className="tabular text-sm font-semibold">
                {formatCurrency(valuation?.costValue ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Potential profit</p>
              <p className="tabular text-sm font-semibold">
                {formatCurrency(valuation?.potentialProfit ?? 0)}
              </p>
            </div>
          </div>
        </Panel>
      </div>

      {/* Table */}
      <Panel title="Recent invoices" subtitle="Latest billing activity.">
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <TR>
                <TH>Invoice</TH>
                <TH>Customer</TH>
                <TH>Status</TH>
                <TH className="text-right">Total</TH>
                <TH>Date</TH>
              </TR>
            </THead>
            <TBody>
              {invoiceRows.length === 0 && (
                <TR>
                  <TD className="py-6 text-center text-sm text-muted-foreground">
                    No invoices yet.
                  </TD>
                </TR>
              )}
              {invoiceRows.map((i) => (
                <TR key={i.id}>
                  <TD>
                    <span className="font-mono text-xs">{i.code}</span>
                  </TD>
                  <TD>{i.customer ? `${i.customer.firstName} ${i.customer.lastName}` : '—'}</TD>
                  <TD>
                    <Badge tone={statusTone(i.status)}>{titleCase(i.status)}</Badge>
                  </TD>
                  <TD className="tabular text-right">{formatCurrency(i.total)}</TD>
                  <TD>{formatDate(i.createdAt)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      </Panel>
    </div>
  );
}
