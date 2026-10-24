import type { TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

export function Textarea({ error, className = '', ...rest }: TextareaProps) {
  return (
    <div className="w-full">
      <textarea
        {...rest}
        aria-invalid={Boolean(error)}
        className={`w-full resize-y rounded-lg bg-surface p-5 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-brand/40 ${
          error ? 'ring-1 ring-red-400' : ''
        } ${className}`}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}