import { ChevronDown, LogOut } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../features/auth/authContext';
import { useDismiss } from '../../utils/useDismiss';
import { Avatar } from '../ui/Avatar';

export function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, open, () => setOpen(false));

  if (!user) return null;

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      toast.error('Could not log out. Please try again.');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg bg-surface p-2.5 text-left"
      >
        <Avatar name={user.name} src={user.avatarUrl} className="h-8 w-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold">{user.name}</p>
          <p className="truncate text-[11px] text-gray-500">{user.email}</p>
        </div>
        <ChevronDown className="h-4 w-4 text-gray-400" />
      </button>

      {open && (
        <div role="menu" className="absolute inset-x-0 top-full z-10 mt-1 rounded-lg border border-line bg-white p-1 shadow-lg">
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-gray-50"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}