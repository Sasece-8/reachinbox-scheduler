import type { ReactNode } from 'react';

interface FieldRowProps {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}

export function FieldRow({ label, htmlFor, children }: FieldRowProps) {
  return (
    <div className="flex items-start gap-4 border-b border-line py-2">
      <label htmlFor={htmlFor} className="w-14 shrink-0 pt-2 text-xs text-gray-500">
        {label}
      </label>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}