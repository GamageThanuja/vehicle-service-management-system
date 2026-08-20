'use client';

import { useEffect, useState } from 'react';
import { Clock as ClockIcon } from 'lucide-react';

export function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) {
    // Avoid hydration mismatch: render nothing until mounted on the client.
    return <div className="hidden h-9 md:block" aria-hidden />;
  }

  const date = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const time = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (
    <div
      className="hidden items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-1.5 md:flex"
      aria-label="Current date and time"
    >
      <ClockIcon className="h-4 w-4 text-primary" />
      <div className="leading-tight">
        <div className="text-sm font-semibold tabular-nums">{time}</div>
        <div className="text-[11px] text-muted-foreground">{date}</div>
      </div>
    </div>
  );
}
