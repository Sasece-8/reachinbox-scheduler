import { Clock } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { toLocalInputValue } from '../../utils/date';
import { useDismiss } from '../../utils/useDismiss';

interface SendLaterPopoverProps {
  value: Date | null;
  onChange: (value: Date | null) => void;
}

function tomorrow(hour?: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  if (hour === undefined) date.setSeconds(0, 0);
  else date.setHours(hour, 0, 0, 0);
  return date;
}

const QUICK_OPTIONS = [
  { label: 'Tomorrow', get: () => tomorrow() },
  { label: 'Tomorrow, 10:00 AM', get: () => tomorrow(10) },
  { label: 'Tomorrow, 11:00 AM', get: () => tomorrow(11) },
  { label: 'Tomorrow, 3:00 PM', get: () => tomorrow(15) },
];

export function SendLaterPopover({ value, onChange }: SendLaterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, open, () => setOpen(false));

  const toggle = () => {
    if (!open) setDraft(value ? toLocalInputValue(value) : '');
    setOpen(!open);
  };

  const apply = () => {
    const parsed = draft ? new Date(draft) : null;
    onChange(parsed && !Number.isNaN(parsed.getTime()) ? parsed : null);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="Send later"
        aria-expanded={open}
        className="rounded-full p-2 text-brand hover:bg-brand-tint"
      >
        <Clock className="h-5 w-5" />
      </button>

      {open && (
        <div role="dialog" aria-label="Send later" className="absolute right-0 top-full z-10 mt-2 w-64 rounded-lg border border-line bg-white p-4 shadow-lg">
          <p className="mb-3 text-sm font-semibold">Send Later</p>
          <input
            type="datetime-local"
            value={draft}
            min={toLocalInputValue(new Date())}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Pick date and time"
            className="mb-3 h-9 w-full border-b border-line bg-transparent text-xs outline-none focus:border-brand"
          />
          <ul className="mb-6">
            {QUICK_OPTIONS.map(({ label, get }) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setDraft(toLocalInputValue(get()))}
                  className="w-full rounded px-1 py-2 text-left text-xs hover:bg-gray-50"
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-end gap-4">
            <button type="button" onClick={() => setOpen(false)} className="text-xs font-medium">
              Cancel
            </button>
            <Button variant="outline" size="sm" onClick={apply}>
              Done
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}