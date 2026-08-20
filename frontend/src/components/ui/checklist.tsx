'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from './button';
import { Input } from './input';
import { cn } from '@/lib/utils';

export interface ChecklistItem {
  label: string;
  present: boolean;
  /** Custom entries were added by the user and can be removed again. */
  custom?: boolean;
}

/**
 * A grid of tick boxes with an inline "add your own" row. Used for the check-in
 * accessories and damage lists, where the standard set never covers every vehicle.
 */
export function Checklist({
  items,
  onChange,
  addLabel = 'Add item',
  columns = 3,
  tone = 'default',
  allowAdd = true,
}: {
  items: ChecklistItem[];
  onChange: (next: ChecklistItem[]) => void;
  addLabel?: string;
  columns?: 2 | 3;
  /** `danger` tints ticked boxes red — right for damage, wrong for accessories. */
  tone?: 'default' | 'danger';
  /** Off for fixed lists backed by dedicated columns, where extra rows have nowhere to go. */
  allowAdd?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const toggle = (index: number) =>
    onChange(items.map((it, i) => (i === index ? { ...it, present: !it.present } : it)));

  const remove = (index: number) => onChange(items.filter((_, i) => i !== index));

  function commit() {
    const label = draft.trim();
    if (!label) {
      setAdding(false);
      setDraft('');
      return;
    }
    // Ticking a newly added item is almost always the intent.
    if (!items.some((i) => i.label.toLowerCase() === label.toLowerCase())) {
      onChange([...items, { label, present: true, custom: true }]);
    }
    setDraft('');
    setAdding(false);
  }

  const checkedClasses =
    tone === 'danger'
      ? 'border-destructive/40 bg-destructive/5'
      : 'border-primary/40 bg-primary/5';

  return (
    <div className="space-y-2">
      <div className={cn('grid gap-2', columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {items.map((item, i) => (
          <div
            key={`${item.label}-${i}`}
            className={cn(
              'flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
              item.present ? checkedClasses : 'border-border',
            )}
          >
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={item.present}
                onChange={() => toggle(i)}
                className={cn(
                  'h-4 w-4 shrink-0',
                  tone === 'danger'
                    ? 'accent-[hsl(var(--destructive))]'
                    : 'accent-[hsl(var(--primary))]',
                )}
              />
              <span className="truncate" title={item.label}>
                {item.label}
              </span>
            </label>
            {item.custom && (
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove ${item.label}`}
                className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {!allowAdd ? null : adding ? (
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              }
              if (e.key === 'Escape') {
                setDraft('');
                setAdding(false);
              }
            }}
            placeholder={`${addLabel}…`}
            className="h-9"
          />
          <Button type="button" size="sm" onClick={commit}>
            Add
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft('');
              setAdding(false);
            }}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> {addLabel}
        </Button>
      )}
    </div>
  );
}
