'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus, PackagePlus, Plus, Search, ShoppingCart, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field, Select } from '@/components/ui/field';
import { api, apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/use-crud';
import { cn } from '@/lib/utils';
import { enqueueSale } from '@/lib/offline';
import { fetchPdf } from '@/lib/print';
import { toast } from '@/store/toast';
import { formatCurrency } from '@/lib/utils';
import type { InventoryItem, Paginated } from '@/types';

interface CartLine { inventoryItemId?: string; description: string; quantity: number; unitPrice: number; stock?: number }
interface HeldSale {
  id: string;
  code: string;
  subtotal: string;
  discountAmount?: string | null;
  taxRate?: string | null;
  promotionCode?: string | null;
  items: { inventoryItemId?: string | null; description: string; quantity: string; unitPrice: string }[];
}
interface Payment { method: string; amount: number }

const PAYMENT_METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_PAYMENT', 'WALLET'];
const DENOMS = [5000, 1000, 500, 100, 50, 20];

/** Selects all text on focus so a leading 0 is replaced by typing. */
const selectOnFocus = (e: React.FocusEvent<HTMLInputElement>) => e.currentTarget.select();

export default function PosPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [itemType, setItemType] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [coupon, setCoupon] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponName, setCouponName] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [taxRate, setTaxRate] = useState(0);
  const [payments, setPayments] = useState<Payment[]>([{ method: 'CASH', amount: 0 }]);
  const [error, setError] = useState('');

  const { data: itemTypes } = useQuery({
    queryKey: ['inventory-item-types'],
    queryFn: () => apiGet<string[]>('/inventory/item-types'),
  });
  const { data: products } = useQuery({
    queryKey: ['pos-products', search, itemType],
    queryFn: () => apiGet<Paginated<InventoryItem>>('/inventory', { search: search || undefined, itemType: search ? undefined : itemType || undefined, limit: 24 }),
    enabled: search.length > 0 || !!itemType,
  });
  const { data: printing } = useQuery({
    queryKey: ['settings-printing'],
    queryFn: () => apiGet<{ receipt?: { autoPrint?: boolean } }>('/settings/printing'),
    staleTime: 5 * 60_000,
  });
  const receiptAutoPrint = !!printing?.receipt?.autoPrint;

  const { data: held } = useQuery({
    queryKey: ['held-sales'],
    queryFn: () => apiGet<HeldSale[]>('/sales/held'),
  });

  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0), [cart]);
  const totalDiscount = Number(discount) + couponDiscount;
  const taxable = Math.max(subtotal - totalDiscount, 0);
  const tax = (taxable * Number(taxRate)) / 100;
  const total = taxable + tax;
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const change = Math.max(totalPaid - total, 0);

  function addToCart(item: InventoryItem) {
    setCart((c) => {
      const existing = c.find((l) => l.inventoryItemId === item.id);
      if (existing) return c.map((l) => (l.inventoryItemId === item.id ? { ...l, quantity: l.quantity + 1 } : l));
      return [...c, { inventoryItemId: item.id, description: item.name, quantity: 1, unitPrice: Number(item.sellPrice), stock: item.quantity }];
    });
  }
  function addOpenItem() {
    setCart((c) => [...c, { description: '', quantity: 1, unitPrice: 0 }]);
  }
  function patchLine(i: number, patch: Partial<CartLine>) {
    setCart((c) => c.map((l, x) => (x === i ? { ...l, ...patch } : l)));
  }
  function clearSale() {
    setCart([]); setDiscount(0); setCoupon(''); setCouponDiscount(0); setCouponName(''); setAppliedCode(''); setTaxRate(0);
    setPayments([{ method: 'CASH', amount: 0 }]); setError('');
  }

  // Payment helpers
  function addDenom(v: number) {
    setPayments((p) => { const n = [...p]; const i = n.length - 1; n[i] = { ...n[i], amount: Number(n[i].amount) + v }; return n; });
  }
  function exactPay() {
    setPayments((p) => {
      const n = [...p];
      const others = n.slice(0, -1).reduce((s, x) => s + Number(x.amount), 0);
      const i = n.length - 1;
      n[i] = { ...n[i], amount: Math.max(total - others, 0) };
      return n;
    });
  }
  function clearPaid() {
    setPayments((p) => p.map((x) => ({ ...x, amount: 0 })));
  }

  const applyCoupon = useMutation({
    mutationFn: () => apiPost<{ discount: number; name: string }>('/promotions/validate', { code: coupon, amount: Math.max(subtotal - Number(discount), 0) }),
    onSuccess: (r) => {
      setCouponDiscount(r.discount); setCouponName(r.name); setAppliedCode(coupon.toUpperCase());
      toast.success(`${r.name} applied: −${formatCurrency(r.discount)}`);
    },
    onError: (e) => { setCouponDiscount(0); setCouponName(''); setAppliedCode(''); toast.error(apiErrorMessage(e)); },
    meta: { successMessage: null, errorMessage: '' },
  });

  function buildPayload() {
    return {
      items: cart.map((l) => ({ inventoryItemId: l.inventoryItemId, description: l.description || 'Item', quantity: l.quantity, unitPrice: l.unitPrice })),
      discountAmount: Number(discount),
      taxRate: Number(taxRate),
      promotionCode: coupon || undefined,
      payments: payments.filter((p) => Number(p.amount) > 0).map((p) => ({ method: p.method, amount: Number(p.amount) })),
    };
  }

  const checkout = useMutation({
    mutationFn: () => apiPost<{ id: string; code: string }>('/sales/checkout', buildPayload()),
    onSuccess: async (sale) => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      toast.success(`Sale ${sale.code} completed`);
      try {
        // Auto-print sends it straight to the dialog; otherwise the slip is saved.
        await fetchPdf(`/sales/${sale.id}/receipt`, `${sale.code}.pdf`, { autoPrint: receiptAutoPrint });
      } catch { /* the sale is already committed — a failed slip must not undo it */ }
      clearSale();
    },
    onError: (e) => setError(apiErrorMessage(e)),
    meta: { successMessage: null },
  });

  const hold = useMutation({
    mutationFn: () => apiPost('/sales/hold', {
      items: cart.map((l) => ({ inventoryItemId: l.inventoryItemId, description: l.description || 'Item', quantity: l.quantity, unitPrice: l.unitPrice })),
      discountAmount: Number(discount),
      taxRate: Number(taxRate),
      promotionCode: appliedCode || undefined,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['held-sales'] }); clearSale(); },
    meta: { successMessage: 'Sale held' },
  });
  const removeHeld = useMutation({
    mutationFn: (id: string) => api.delete(`/sales/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['held-sales'] }),
    meta: { successMessage: 'Held sale removed' },
  });

  /**
   * Restores a parked sale exactly as it was left: lines, manual discount, tax and the
   * coupon. The coupon amount is re-validated rather than restored from the held row,
   * so a sale parked before a price change resumes with a correct figure (or surfaces
   * the coupon as no longer valid) instead of a stale one.
   */
  async function resumeHeld(s: HeldSale) {
    const lines = s.items.map((i) => ({
      inventoryItemId: i.inventoryItemId ?? undefined,
      description: i.description,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice),
    }));
    const manual = Number(s.discountAmount ?? 0);
    setCart(lines);
    setDiscount(manual);
    setTaxRate(Number(s.taxRate ?? 0));
    setPayments([{ method: 'CASH', amount: 0 }]);
    setError('');

    const code = s.promotionCode ?? '';
    setCoupon(code);
    setCouponDiscount(0); setCouponName(''); setAppliedCode('');
    if (code) {
      const base = Math.max(lines.reduce((t, l) => t + l.quantity * l.unitPrice, 0) - manual, 0);
      try {
        const r = await apiPost<{ discount: number; name: string }>('/promotions/validate', { code, amount: base });
        setCouponDiscount(r.discount); setCouponName(r.name); setAppliedCode(code.toUpperCase());
      } catch (e) {
        toast.error(`Coupon ${code} is no longer valid — ${apiErrorMessage(e)}`);
      }
    }
    removeHeld.mutate(s.id);
  }

  function removeCoupon() {
    setCoupon(''); setCouponDiscount(0); setCouponName(''); setAppliedCode('');
  }

  function doCheckout() {
    setError('');
    if (cart.length === 0) { setError('Cart is empty.'); return; }
    if (totalPaid < total) { setError('Amount paid is less than total.'); return; }
    // buildPayload drops zero-value tenders, so a cart with nothing entered would
    // otherwise reach the server as an empty payments array and fail there.
    if (payments.every((p) => Number(p.amount) <= 0)) { setError('Enter a payment amount.'); return; }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueSale(buildPayload());
      toast.info('Offline — sale queued and will sync when back online');
      clearSale();
      return;
    }
    checkout.mutate();
  }

  return (
    <div className="-m-4 md:-m-6">
      <div className="grid grid-cols-1 gap-4 p-4 md:p-6 lg:grid-cols-5">
        {/* Products */}
        <div className="lg:col-span-3">
          <Card className="p-4">
            <div className="mb-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search products by name, SKU, barcode…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Button variant="outline" onClick={addOpenItem}><PackagePlus className="h-4 w-4" /> Open Item</Button>
            </div>

            {/* Category chips */}
            {!search && (
              <div className="mb-3 flex flex-wrap gap-2">
                {(itemTypes ?? []).map((c) => (
                  <button key={c} onClick={() => setItemType(itemType === c ? null : c)}
                    className={cn('rounded-full border px-3 py-1 text-sm transition', itemType === c ? 'brand-gradient border-transparent text-white' : 'border-border hover:bg-muted')}>
                    {c}
                  </button>
                ))}
              </div>
            )}

            <div className="grid max-h-[52vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {products?.items.map((p) => (
                <button key={p.id} onClick={() => addToCart(p)} disabled={p.quantity <= 0}
                  className="rounded-lg border border-border p-3 text-left transition hover:border-primary hover:bg-muted disabled:opacity-50">
                  <div className="text-sm font-medium leading-tight">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.sku} · {p.quantity} in stock</div>
                  <div className="mt-1 font-semibold text-primary">{formatCurrency(p.sellPrice)}</div>
                </button>
              ))}
              {(search || itemType) && products?.items.length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">No products found.</p>}
              {!search && !itemType && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Pick an item type or search to find products.</p>}
            </div>
          </Card>

          {held && held.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-semibold">Held Sales</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {held.map((s) => (
                  <Card key={s.id} className="relative p-3">
                    <button onClick={() => removeHeld.mutate(s.id)} className="absolute right-2 top-2 opacity-60 hover:opacity-100" aria-label="Remove held sale">
                      <X className="h-4 w-4 text-muted-foreground" />
                    </button>
                    <div className="font-mono text-xs text-muted-foreground">{s.code}</div>
                    <div className="mt-1 text-base font-semibold">{formatCurrency(s.subtotal)}</div>
                    <div className="text-xs text-muted-foreground">{s.items.length} item{s.items.length > 1 ? 's' : ''}</div>
                    {(Number(s.discountAmount ?? 0) > 0 || s.promotionCode) && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Number(s.discountAmount ?? 0) > 0 && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            Disc {formatCurrency(s.discountAmount ?? 0)}
                          </span>
                        )}
                        {s.promotionCode && (
                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            {s.promotionCode}
                          </span>
                        )}
                      </div>
                    )}
                    <Button variant="outline" size="sm" className="mt-2 w-full" onClick={() => resumeHeld(s)}>Resume</Button>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cart */}
        <div className="lg:col-span-2">
          <Card className="flex max-h-[calc(100vh-8rem)] flex-col p-4 lg:sticky lg:top-4">
            <div className="mb-3 flex items-center gap-2 font-semibold"><ShoppingCart className="h-5 w-5" /> Cart ({cart.length})</div>
            <div className="mb-3 max-h-[38vh] flex-1 space-y-2 overflow-y-auto pr-1">
              {cart.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Cart is empty.</p>}
              {cart.map((l, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <div className="flex-1">
                    {l.inventoryItemId ? (
                      <>
                        <div className="font-medium">{l.description}</div>
                        <div className="text-xs text-muted-foreground">{formatCurrency(l.unitPrice)} each</div>
                      </>
                    ) : (
                      <div className="space-y-1">
                        <Input className="h-7 text-sm" placeholder="Item description" value={l.description} onChange={(e) => patchLine(i, { description: e.target.value })} />
                        <Input className="h-7 text-sm" type="number" placeholder="Price" value={l.unitPrice} onFocus={selectOnFocus} onChange={(e) => patchLine(i, { unitPrice: Number(e.target.value) })} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => patchLine(i, { quantity: Math.max(1, l.quantity - 1) })}><Minus className="h-3 w-3" /></Button>
                    <Input className="h-7 w-12 text-center" type="number" value={l.quantity} onFocus={selectOnFocus} onChange={(e) => patchLine(i, { quantity: Math.max(1, Number(e.target.value)) })} />
                    <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => patchLine(i, { quantity: l.quantity + 1 })}><Plus className="h-3 w-3" /></Button>
                  </div>
                  <span className="w-20 text-right font-medium">{formatCurrency(l.quantity * l.unitPrice)}</span>
                  <button onClick={() => setCart((c) => c.filter((_, x) => x !== i))} aria-label="Remove"><Trash2 className="h-4 w-4 text-destructive" /></button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <Input placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value)} className="uppercase" />
                <Button variant="outline" onClick={() => coupon && applyCoupon.mutate()} disabled={applyCoupon.isPending}>
                  {applyCoupon.isPending ? 'Checking…' : 'Apply'}
                </Button>
              </div>
              {couponDiscount > 0 && (
                <div className="flex items-center justify-between rounded-md bg-emerald-500/10 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-400">
                  <span>
                    <span className="font-semibold">{couponName || appliedCode}</span>
                    {couponName && appliedCode ? ` · ${appliedCode}` : ''} applied — saving {formatCurrency(couponDiscount)}
                  </span>
                  <button onClick={removeCoupon} aria-label="Remove coupon" className="opacity-70 hover:opacity-100">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Field label="Discount (Rs)"><Input type="number" value={discount} onFocus={selectOnFocus} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>
                <Field label="Tax (%)"><Input type="number" value={taxRate} onFocus={selectOnFocus} onChange={(e) => setTaxRate(Number(e.target.value))} /></Field>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-sm">
                <Row label="Subtotal" value={formatCurrency(subtotal)} />
                {Number(discount) > 0 && <Row label="Discount" value={`- ${formatCurrency(Number(discount))}`} />}
                {couponDiscount > 0 && (
                  <Row label={appliedCode || couponName} value={`- ${formatCurrency(couponDiscount)}`} />
                )}
                {totalDiscount > 0 && (
                  <Row label="Net after savings" value={formatCurrency(taxable)} />
                )}
                <Row label={`Tax (${taxRate}%)`} value={formatCurrency(tax)} />
                <div className="mt-1 flex justify-between border-t border-border pt-1 text-base font-bold"><span>Total</span><span>{formatCurrency(total)}</span></div>
                {totalDiscount > 0 && (
                  <p className="mt-1 text-right text-xs text-muted-foreground">You saved {formatCurrency(totalDiscount)}</p>
                )}
              </div>

              {/* Payments (split) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Payments</span>
                  <Button variant="ghost" size="sm" onClick={() => setPayments((p) => [...p, { method: 'CARD', amount: 0 }])}><Plus className="h-3.5 w-3.5" /> Add method</Button>
                </div>
                {payments.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Select className="h-9 flex-1" value={p.method} onChange={(e) => setPayments((prev) => prev.map((x, y) => (y === i ? { ...x, method: e.target.value } : x)))}>
                      {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
                    </Select>
                    <Input className="h-9 w-28" type="number" value={p.amount} onFocus={selectOnFocus} onChange={(e) => setPayments((prev) => prev.map((x, y) => (y === i ? { ...x, amount: Number(e.target.value) } : x)))} />
                    {payments.length > 1 && <button onClick={() => setPayments((prev) => prev.filter((_, y) => y !== i))} aria-label="Remove"><X className="h-4 w-4 text-muted-foreground" /></button>}
                  </div>
                ))}
                {/* Quick tender */}
                <div className="flex flex-wrap gap-1">
                  <Button variant="outline" size="sm" onClick={exactPay}>Exact</Button>
                  {DENOMS.map((d) => (
                    <Button key={d} variant="outline" size="sm" onClick={() => addDenom(d)}>{d.toLocaleString()}</Button>
                  ))}
                  <Button variant="ghost" size="sm" onClick={clearPaid}>C</Button>
                </div>
              </div>

              <div className="rounded-lg bg-muted/40 p-2 text-sm">
                <Row label="Paid" value={formatCurrency(totalPaid)} />
                <Row label="Change" value={formatCurrency(change)} />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <Button variant="outline" onClick={clearSale}>Clear</Button>
                <Button variant="outline" onClick={() => cart.length && hold.mutate()} disabled={cart.length === 0}>Hold</Button>
                <Button onClick={doCheckout} disabled={checkout.isPending || cart.length === 0}>Checkout</Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span>{value}</span></div>;
}
