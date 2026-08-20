'use client';

import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api';

/**
 * Shows a printable Code128 barcode + QR code for the given text (e.g. an SKU
 * or invoice code). Codes are generated server-side and returned as data URLs.
 */
export function LabelDialog({
  open,
  onClose,
  text,
  title,
  subtitle,
}: {
  open: boolean;
  onClose: () => void;
  text: string;
  title: string;
  subtitle?: string;
}) {
  const { data: barcode } = useQuery({
    queryKey: ['barcode', text],
    queryFn: () => apiGet<{ dataUrl: string }>('/labels/barcode', { text }),
    enabled: open && !!text,
  });
  const { data: qr } = useQuery({
    queryKey: ['qr', text],
    queryFn: () => apiGet<{ dataUrl: string }>('/labels/qr', { text }),
    enabled: open && !!text,
  });

  function printLabel() {
    const w = window.open('', '_blank', 'width=420,height=520');
    if (!w) return;
    w.document.write(`
      <html><head><title>${title}</title>
      <style>body{font-family:'Times New Roman',serif;text-align:center;padding:24px}
      img{max-width:100%}h3{margin:4px 0}</style></head>
      <body>
        <h3>${title}</h3>
        <p>${subtitle ?? ''}</p>
        ${barcode ? `<img src="${barcode.dataUrl}" /><br/>` : ''}
        ${qr ? `<img src="${qr.dataUrl}" width="160" />` : ''}
        <script>window.onload=function(){window.print();}</script>
      </body></html>`);
    w.document.close();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Label / Barcode" description={title} className="max-w-sm">
      <div className="flex flex-col items-center gap-4">
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        <div className="w-full rounded-lg border border-border bg-white p-4 text-center">
          {barcode ? <img src={barcode.dataUrl} alt="barcode" className="mx-auto max-w-full" /> : <p className="text-sm text-muted-foreground">Generating barcode…</p>}
          {qr && <img src={qr.dataUrl} alt="qr" width={140} className="mx-auto mt-3" />}
        </div>
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={printLabel} disabled={!barcode}><Printer className="h-4 w-4" /> Print</Button>
        </div>
      </div>
    </Dialog>
  );
}
