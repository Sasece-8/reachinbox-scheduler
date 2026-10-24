import { useState } from 'react';
import { parseEmails, type LeadSummary } from '../../utils/csv';

export function useLeads() {
  const [emails, setEmails] = useState<string[]>([]);
  const [summary, setSummary] = useState<LeadSummary | null>(null);

  /** Parse pasted/typed/uploaded text, merge into the list, remember the summary message. */
  const addFromText = (text: string) => {
    const parsed = parseEmails(text);
    const existing = new Set(emails);
    const fresh = parsed.valid.filter((email) => !existing.has(email));
    setEmails([...emails, ...fresh]);
    setSummary({
      valid: fresh.length,
      invalid: parsed.invalid,
      duplicates: parsed.duplicates + (parsed.valid.length - fresh.length),
    });
  };

  const remove = (email: string) => setEmails(emails.filter((e) => e !== email));

  return { emails, summary, addFromText, remove };
}