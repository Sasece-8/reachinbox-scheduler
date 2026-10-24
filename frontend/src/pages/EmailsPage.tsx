import { RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmailTable } from '../components/EmailTable';
import { Pagination } from '../components/Pagination';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/buttonStyles';
import { scheduledColumns, sentColumns } from '../features/emails/columns';
import { PAGE_SIZE, useEmails } from '../features/emails/useEmails';
import type { EmailListKind } from '../types/email';
import { useDebouncedValue } from '../utils/useDebouncedValue';

const VIEWS = {
  scheduled: {
    title: 'Scheduled Emails',
    columns: scheduledColumns,
    empty: {
      title: 'No scheduled emails',
      hint: 'Emails you schedule stay here until they are sent.',
      action: (
        <Link to="/compose" className={buttonStyles('outline', 'sm', 'mt-2')}>
          Compose New Email
        </Link>
      ),
    },
  },
  sent: {
    title: 'Sent Emails',
    columns: sentColumns,
    empty: { title: 'No sent emails yet', hint: 'Emails appear here after they have been sent.' },
  },
} as const;

export function EmailsPage({ kind }: { kind: EmailListKind }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const view = VIEWS[kind];
  const { data, isPending, isError, error, refetch, isFetching } = useEmails(kind, page, PAGE_SIZE, query);

  // The list can shrink while the user is on the last page (emails move to Sent).
  if (data && data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
    setPage(data.pagination.totalPages);
  }

  const empty = query ? { title: 'No matching emails', hint: `Nothing matches "${query}".` } : view.empty;

  return (
    <section>
      <h1 className="sr-only">{view.title}</h1>
      <div className="mb-4 flex items-center gap-3">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search"
            aria-label="Search emails"
            className="h-9 w-full rounded-full border border-line bg-surface pl-9 pr-4 text-sm outline-none placeholder:text-gray-400 focus:border-brand"
          />
        </label>
        <Button variant="ghost" size="sm" aria-label="Refresh" onClick={() => void refetch()}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <EmailTable
        columns={view.columns}
        rows={data?.data ?? []}
        isLoading={isPending}
        errorMessage={isError ? (error instanceof Error ? error.message : 'Something went wrong') : null}
        onRetry={() => void refetch()}
        empty={empty}
      />

      {data && (
        <Pagination page={page} totalPages={data.pagination.totalPages} total={data.pagination.total} onChange={setPage} />
      )}
    </section>
  );
}