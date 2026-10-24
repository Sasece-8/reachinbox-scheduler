import { Clock, Send } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useEmails } from '../../features/emails/useEmails';
import type { EmailListKind } from '../../types/email';
import { buttonStyles } from '../ui/buttonStyles';
import { Logo } from '../ui/Logo';
import { UserMenu } from './UserMenu';

const NAV = [
  { to: '/dashboard/scheduled', label: 'Scheduled', kind: 'scheduled', Icon: Clock },
  { to: '/dashboard/sent', label: 'Sent', kind: 'sent', Icon: Send },
] as const;

function NavCount({ kind }: { kind: EmailListKind }) {
  const { data } = useEmails(kind, 1, 1); // limit 1: we only need pagination.total
  return <span className="text-xs text-gray-500">{data?.pagination.total ?? ''}</span>;
}

export function Sidebar() {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 border-b border-line p-4 md:min-h-screen md:w-60 md:border-b-0">
      <Logo />
      <UserMenu />

      <Link to="/compose" className={buttonStyles('outline', 'md', 'w-full')}>
        Compose
      </Link>

      <nav aria-label="Mailboxes">
        <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Core</p>
        {NAV.map(({ to, label, kind, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-md px-2 py-2 text-sm ${isActive ? 'bg-brand-tint font-semibold' : 'hover:bg-gray-50'}`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            <NavCount kind={kind} />
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}