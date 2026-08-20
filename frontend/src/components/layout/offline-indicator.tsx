'use client';

import { useEffect, useState } from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { queueCount, syncQueue } from '@/lib/offline';
import { toast } from '@/store/toast';

export function OfflineIndicator() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPending(queueCount());

    const refresh = () => setPending(queueCount());
    const goOnline = async () => {
      setOnline(true);
      await flush();
    };
    const goOffline = () => setOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('vsms-offline-changed', refresh);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('vsms-offline-changed', refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function flush() {
    if (queueCount() === 0) return;
    setSyncing(true);
    const n = await syncQueue();
    setSyncing(false);
    setPending(queueCount());
    if (n > 0) toast.success(`Synced ${n} offline sale${n > 1 ? 's' : ''}`);
  }

  if (online && pending === 0) {
    return (
      <span className="hidden items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-600 sm:inline-flex dark:text-emerald-400" title="Online">
        <Cloud className="h-3.5 w-3.5" /> Online
      </span>
    );
  }

  return (
    <button
      onClick={flush}
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
        online ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      )}
      title={online ? 'Pending sync — click to sync' : 'Offline — changes are queued'}
    >
      {online ? <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} /> : <CloudOff className="h-3.5 w-3.5" />}
      {online ? `Sync ${pending}` : `Offline${pending ? ` · ${pending}` : ''}`}
    </button>
  );
}
