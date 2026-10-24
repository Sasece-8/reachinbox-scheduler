import { Clock } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import type { Email } from '../../types/email';
import type { Column } from '../../types/table';
import { formatDateTime } from '../../utils/date';

const recipientColumn: Column<Email> = {
  key: 'recipient',
  header: 'Email',
  className: 'w-56',
  render: (row) => <span>To: {row.recipient}</span>,
};

const subjectColumn: Column<Email> = {
  key: 'subject',
  header: 'Subject',
  render: (row) => (
    <span>
      <span className="font-semibold">{row.subject}</span>
      <span className="text-gray-400"> - {row.preview}</span>
    </span>
  ),
};

const statusColumn = (className: string): Column<Email> => ({
  key: 'status',
  header: 'Status',
  className,
  render: (row) => <StatusBadge status={row.status} title={row.failureReason ?? undefined} />,
});

export const scheduledColumns: Column<Email>[] = [
  recipientColumn,
  {
    key: 'scheduledAt',
    header: 'Scheduled time',
    className: 'w-44',
    render: (row) => (
      <span className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs text-orange-600">
        <Clock className="h-3 w-3" />
        {formatDateTime(row.scheduledAt)}
      </span>
    ),
  },
  subjectColumn,
  statusColumn('w-28 text-right'),
];

export const sentColumns: Column<Email>[] = [
  recipientColumn,
  statusColumn('w-28'),
  subjectColumn,
  {
    key: 'sentAt',
    header: 'Sent time',
    className: 'w-44 text-right',
    // failed rows never got a sentAt, so show when they failed
    render: (row) => <span className="text-xs text-gray-500">{formatDateTime(row.sentAt ?? row.updatedAt)}</span>,
  },
  {
    key: 'preview',
    header: 'Preview',
    className: 'w-24 text-right',
    render: (row) =>
      row.previewUrl ? (
        <a href={row.previewUrl} target="_blank" rel="noreferrer" className="text-xs text-brand hover:underline">
          Preview
        </a>
      ) : null,
  },
];