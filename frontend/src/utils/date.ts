const formatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

// API times are UTC ISO strings; Intl renders them in the viewer's local time zone.
export const formatDateTime = (value: string | Date): string =>
  formatter.format(typeof value === 'string' ? new Date(value) : value);

const pad = (n: number) => String(n).padStart(2, '0');

// Value for <input type="datetime-local"> (local time, minute precision). 
export function toLocalInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}