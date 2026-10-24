import type { ReactNode } from 'react';
import type { Column } from '../types/table';
import { EmptyState } from './ui/EmptyState';
import { ErrorState } from './ui/ErrorState';
import { Skeleton } from './ui/Skeleton';

interface EmailTableProps<T extends { id: string }> {
  columns: Column<T>[];
  rows: T[];
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  empty: { title: string; hint?: string; action?: ReactNode };
}

export function EmailTable<T extends { id: string }>({
  columns,
  rows,
  isLoading,
  errorMessage,
  onRetry,
  empty,
}: EmailTableProps<T>) {
  if (errorMessage) return <ErrorState message={errorMessage} onRetry={onRetry} />;
  if (!isLoading && rows.length === 0) return <EmptyState {...empty} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed text-sm">
        {/* the Figma shows no header row; keep it for screen readers */}
        <thead className="sr-only">
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {isLoading
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  {columns.map((column) => (
                    <td key={column.key} className={`px-3 py-4 ${column.className ?? ''}`}>
                      <Skeleton className="h-4 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50">
                  {columns.map((column) => (
                    <td key={column.key} className={`truncate px-3 py-3.5 ${column.className ?? ''}`}>
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}