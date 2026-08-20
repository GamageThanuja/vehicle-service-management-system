import { apiPost } from './api';

const KEY = 'vsms-offline-sales';

export interface QueuedSale {
  id: string;
  payload: Record<string, unknown>;
  queuedAt: string;
}

export function getQueue(): QueuedSale[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

function setQueue(q: QueuedSale[]) {
  localStorage.setItem(KEY, JSON.stringify(q));
  window.dispatchEvent(new Event('vsms-offline-changed'));
}

export function enqueueSale(payload: Record<string, unknown>): void {
  const q = getQueue();
  q.push({ id: Math.random().toString(36).slice(2), payload, queuedAt: new Date().toISOString() });
  setQueue(q);
}

export function queueCount(): number {
  return getQueue().length;
}

/**
 * Flushes queued sales to the server. Append-only, so conflicts are minimal;
 * a failed item stays in the queue for the next attempt.
 */
export async function syncQueue(): Promise<number> {
  const q = getQueue();
  if (q.length === 0) return 0;
  const remaining: QueuedSale[] = [];
  let synced = 0;
  for (const item of q) {
    try {
      await apiPost('/sales/checkout', item.payload);
      synced += 1;
    } catch {
      remaining.push(item);
    }
  }
  setQueue(remaining);
  return synced;
}
