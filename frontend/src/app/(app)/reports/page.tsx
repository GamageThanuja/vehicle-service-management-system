'use client';

import { Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { toast } from '@/store/toast';

const reports = [
  { type: 'revenue', label: 'Revenue Report', desc: 'Completed payments by method and date' },
  { type: 'services', label: 'Service Report', desc: 'Work orders, status and totals' },
  { type: 'inventory', label: 'Inventory Report', desc: 'Stock levels, cost and reorder points' },
  { type: 'dead-stock', label: 'Dead Stock Report', desc: 'Items with no movement in 90 days' },
  { type: 'customers', label: 'Customer Report', desc: 'Customer base and activity' },
  { type: 'mechanics', label: 'Mechanic Report', desc: 'Workload and availability' },
  { type: 'appointments', label: 'Appointment Report', desc: 'Scheduling history and status' },
];

const formats = ['pdf', 'excel', 'csv'] as const;

async function download(type: string, format: string) {
  try {
    const res = await api.get(`/reports/${type}`, { params: { format }, responseType: 'blob' });
    const ext = format === 'excel' ? 'xlsx' : format;
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-report.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${type} report (${ext.toUpperCase()}) downloaded`);
  } catch {
    toast.error('Failed to generate report');
  }
}

export default function ReportsPage() {
  return (
    <div>
      <PageHeader title="Reports" description="Export operational reports as PDF, Excel or CSV" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reports.map((r) => (
          <Card key={r.type}>
            <CardHeader>
              <CardTitle className="text-base">{r.label}</CardTitle>
              <p className="text-sm text-muted-foreground">{r.desc}</p>
            </CardHeader>
            <CardContent className="flex gap-2">
              {formats.map((f) => (
                <Button key={f} variant="outline" size="sm" onClick={() => download(r.type, f)}>
                  <Download className="h-3.5 w-3.5" />
                  {f.toUpperCase()}
                </Button>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
