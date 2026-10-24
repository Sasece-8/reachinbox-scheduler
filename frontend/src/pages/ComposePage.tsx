import { ArrowLeft } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/TextArea';
import { FieldRow } from '../features/compose/FieldRow';
import { LeadsField } from '../features/compose/LeadsField';
import { SendLaterPopover } from '../features/compose/SendLaterPopover';
import { useLeads } from '../features/compose/useLeads';
import { buildScheduleRequest, validateCompose, type ComposeErrors } from '../features/compose/validate';
import { useScheduleEmails } from '../features/emails/useEmails';
import { formatDateTime } from '../utils/date';

const MAX_FILE_BYTES = 1_000_000;

export function ComposePage() {
  const navigate = useNavigate();
  const leads = useLeads();
  const schedule = useScheduleEmails();
  const fileInput = useRef<HTMLInputElement>(null);

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [delaySeconds, setDelaySeconds] = useState('2');
  const [hourlyLimit, setHourlyLimit] = useState('50');
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const values = { subject, body, recipients: leads.emails, startTime, delaySeconds, hourlyLimit };
  const errors: ComposeErrors = submitted ? validateCompose(values) : {};
  const rulesError = errors.delaySeconds ?? errors.hourlyLimit;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error('That file is too large (max 1 MB).');
      return;
    }
    try {
      leads.addFromText(await file.text());
    } catch {
      toast.error('Could not read that file.');
    }
  };

  const handleSend = () => {
    const now = new Date();
    if (Object.keys(validateCompose(values, now)).length > 0) {
      setSubmitted(true);
      toast.error('Please fix the highlighted fields.');
      return;
    }
    schedule.mutate(buildScheduleRequest(values, now), {
      onSuccess: (result) => {
        const extra = result.duplicatesRemoved > 0 ? ` (${result.duplicatesRemoved} duplicates removed)` : '';
        toast.success(`${result.scheduledCount} emails scheduled${extra}`);
        navigate('/dashboard/scheduled');
      },
      onError: (error) => toast.error(error.message),
    });
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate('/dashboard')} aria-label="Back to dashboard" className="rounded p-1.5 hover:bg-gray-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1>Compose New Email</h1>
        </div>
        <div className="flex items-center gap-2">
          {startTime && <span className="hidden text-xs text-gray-500 sm:inline">Starts {formatDateTime(startTime)}</span>}
          <SendLaterPopover value={startTime} onChange={setStartTime} />
          {/* disabled while the request runs, so a double click cannot double-submit */}
          <Button variant="outline" size="sm" loading={schedule.isPending} onClick={handleSend}>
            {startTime ? 'Send Later' : 'Send'}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-10">
        {errors.startTime && <p className="mb-2 text-sm text-red-600">{errors.startTime}</p>}

        <FieldRow label="From">
          <span className="inline-block rounded-md bg-surface px-3 py-1.5 text-xs">Rotating across configured senders</span>
        </FieldRow>

        <FieldRow label="To" htmlFor="recipients">
          <LeadsField
            emails={leads.emails}
            summary={leads.summary}
            error={errors.recipients}
            onAdd={leads.addFromText}
            onRemove={leads.remove}
            onUpload={() => fileInput.current?.click()}
          />
          <input ref={fileInput} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={handleFile} className="hidden" />
        </FieldRow>

        <FieldRow label="Subject" htmlFor="subject">
          <Input id="subject" value={subject} maxLength={200} placeholder="Subject" error={errors.subject} onChange={(e) => setSubject(e.target.value)} />
        </FieldRow>

        <div className="flex flex-wrap items-start gap-x-8 gap-y-3 py-4">
          <div className="flex items-start gap-2">
            <label htmlFor="delay" className="pt-1.5 text-xs text-gray-500">Delay between 2 emails</label>
            <div className="w-14">
              <Input id="delay" variant="box" type="number" min={0} value={delaySeconds} error={errors.delaySeconds} onChange={(e) => setDelaySeconds(e.target.value)} />
            </div>
            <span className="pt-1.5 text-xs text-gray-400">sec</span>
          </div>
          <div className="flex items-start gap-2">
            <label htmlFor="hourly" className="pt-1.5 text-xs text-gray-500">Hourly Limit</label>
            <div className="w-14">
              <Input id="hourly" variant="box" type="number" min={1} value={hourlyLimit} error={errors.hourlyLimit} onChange={(e) => setHourlyLimit(e.target.value)} />
            </div>
            <span className="pt-1.5 text-xs text-gray-400">per sender</span>
          </div>
          {rulesError && <p className="w-full text-xs text-red-600">{rulesError}</p>}
        </div>

        <Textarea aria-label="Message body" rows={16} value={body} placeholder="Type Your Reply…" error={errors.body} onChange={(e) => setBody(e.target.value)} />
      </main>
    </div>
  );
}