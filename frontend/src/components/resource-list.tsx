'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { apiGet } from '@/lib/api';
import type { Paginated } from '@/types';

export interface Column<T> {
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
}

export function ResourceList<T extends { id: string }>({
  endpoint,
  queryKey,
  columns,
  searchPlaceholder = 'Search…',
  headerAction,
  headerFilters,
  params,
  rowActions,
}: {
  endpoint: string;
  queryKey: string;
  columns: Column<T>[];
  searchPlaceholder?: string;
  headerAction?: React.ReactNode;
  headerFilters?: React.ReactNode;
  params?: Record<string, unknown>;
  rowActions?: (row: T) => React.ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const colCount = columns.length + (rowActions ? 1 : 0);
  const paramKey = JSON.stringify(params ?? {});

  const { data, isLoading, isError } = useQuery({
    queryKey: [queryKey, search, page, paramKey],
    queryFn: () => apiGet<Paginated<T>>(endpoint, { search: search || undefined, page, limit: 10, ...params }),
    placeholderData: keepPreviousData,
  });

  return (
    <Card>
      {/* Search and primary actions share the top row; filters get their own band below
          so a long filter set never pushes the action buttons onto a stray line. */}
      <div className="border-b border-border">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search"
            />
          </div>
          {headerAction && <div className="ml-auto flex flex-wrap gap-2">{headerAction}</div>}
        </div>
        {headerFilters && (
          <div className="border-t border-border bg-muted/30 px-4 py-3">{headerFilters}</div>
        )}
      </div>

      <Table>
        <THead>
          <TR>
            {columns.map((c) => (
              <TH key={c.header} className={c.className}>
                {c.header}
              </TH>
            ))}
            {rowActions && <TH className="text-right">Actions</TH>}
          </TR>
        </THead>
        <TBody>
          {isLoading && (
            <TR>
              <TD colSpan={colCount} className="py-10 text-center text-muted-foreground">
                Loading…
              </TD>
            </TR>
          )}
          {isError && (
            <TR>
              <TD colSpan={colCount} className="py-10 text-center text-destructive">
                Failed to load data.
              </TD>
            </TR>
          )}
          {data?.items.length === 0 && !isLoading && (
            <TR>
              <TD colSpan={colCount} className="py-10 text-center text-muted-foreground">
                No records found.
              </TD>
            </TR>
          )}
          {data?.items.map((row) => (
            <TR key={row.id}>
              {columns.map((c) => (
                <TD key={c.header} className={c.className}>
                  {c.cell(row)}
                </TD>
              ))}
              {rowActions && (
                <TD className="text-right">
                  <div className="flex justify-end gap-1">{rowActions(row)}</div>
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>

      {data && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border p-4 text-sm">
          <span className="text-muted-foreground">
            Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} records
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!data.meta.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!data.meta.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
