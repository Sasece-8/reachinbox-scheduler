import { CircleAlert, CircleCheck, Clock, LoaderCircle, type LucideIcon } from 'lucide-react';
import type { EmailStatus } from '../types/email';

const CONFIG: Record<EmailStatus, { label: string; className: string; Icon: LucideIcon }> = {
  scheduled: { label: 'Scheduled', className: 'bg-orange-50 text-orange-600', Icon: Clock },
  processing: { label: 'Sending', className: 'bg-blue-50 text-blue-600', Icon: LoaderCircle },
  sent: { label: 'Sent', className: 'bg-gray-100 text-gray-600', Icon: CircleCheck },
  failed: { label: 'Failed', className: 'bg-red-50 text-red-600', Icon: CircleAlert },
};

export function StatusBadge({ status, title }: { status: EmailStatus; title?: string }) {
  const { label, className, Icon } = CONFIG[status];
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${className}`}>
      <Icon className={`h-3 w-3 ${status === 'processing' ? 'animate-spin' : ''}`} />
      {label}
    </span>
  );
}