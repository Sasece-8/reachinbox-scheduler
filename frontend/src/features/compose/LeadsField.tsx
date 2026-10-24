import { Upload, X } from 'lucide-react';
import { useState } from 'react';
import { formatLeadSummary, type LeadSummary } from '../../utils/csv';

interface LeadsFieldProps {
  emails: string[];
  summary: LeadSummary | null;
  error?: string;
  onAdd: (text: string) => void;
  onRemove: (email: string) => void;
  onUpload: () => void;
}

const COLLAPSED_COUNT = 3;

export function LeadsField({ emails, summary, error, onAdd, onRemove, onUpload }: LeadsFieldProps) {
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(false);

  const commit = () => {
    if (!draft.trim()) return;
    onAdd(draft);
    setDraft('');
  };

  const visible = expanded ? emails : emails.slice(0, COLLAPSED_COUNT);
  const hidden = emails.length - visible.length;

  return (
    <div>
      <div className="flex min-h-10 flex-wrap items-center gap-2">
        {visible.map((email) => (
          <span
            key={email}
            className="inline-flex items-center gap-1 rounded-full border border-brand/60 bg-brand-tint px-2.5 py-0.5 text-xs"
          >
            {email}
            <button type="button" onClick={() => onRemove(email)} aria-label={`Remove ${email}`}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="rounded-full border border-brand/60 bg-brand-tint px-2.5 py-0.5 text-xs text-brand-dark"
          >
            +{hidden}
          </button>
        )}
        {expanded && emails.length > COLLAPSED_COUNT && (
          <button type="button" onClick={() => setExpanded(false)} className="text-xs text-gray-500 underline">
            Show less
          </button>
        )}
        <input
          id="recipients"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (['Enter', ',', ';'].includes(event.key)) {
              event.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
          placeholder="recipient@example.com"
          className="min-w-48 flex-1 bg-transparent py-1.5 text-sm outline-none placeholder:text-gray-400"
        />
        <button type="button" onClick={onUpload} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
          <Upload className="h-3.5 w-3.5" /> Upload List
        </button>
      </div>
      {summary && <p className="mt-1 text-xs text-gray-600">{formatLeadSummary(summary)}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}