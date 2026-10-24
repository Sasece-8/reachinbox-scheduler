const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface LeadSummary {
  valid: number;
  invalid: number;
  duplicates: number;
}

export interface ParsedEmails {
  valid: string[];
  invalid: number;
  duplicates: number;
}

const clean = (token: string) => token.replace(/^["'<(]+|["'>),.]+$/g, '').toLowerCase();

/*
 Defensive parse for CSV/TXT: split on whitespace, commas and semicolons.
 Tokens without "@" (headers, names) are ignored; tokens WITH "@" that fail
 validation count as invalid; repeats count as duplicates.
*/
export function parseEmails(text: string): ParsedEmails {
  const candidates = text
    .split(/[\s,;]+/)
    .map(clean)
    .filter((token) => token.includes('@'));

  const seen = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  for (const token of candidates) {
    if (!EMAIL_PATTERN.test(token)) invalid++;
    else if (seen.has(token)) duplicates++;
    else seen.add(token);
  }
  return { valid: [...seen], invalid, duplicates };
}

export function formatLeadSummary({ valid, invalid, duplicates }: LeadSummary): string {
  const s = (n: number) => (n === 1 ? '' : 's');
  return `${valid} valid email${s(valid)} found, ${invalid} invalid skipped, ${duplicates} duplicate${s(duplicates)} removed.`;
}