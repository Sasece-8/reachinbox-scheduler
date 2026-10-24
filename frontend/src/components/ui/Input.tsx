import type { InputHTMLAttributes } from 'react';

type InputVariant = 'plain' | 'box';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  variant?: InputVariant;
}

const STYLES: Record<InputVariant, string> = {
  plain: 'h-9 bg-transparent text-sm', // underline comes from the surrounding FieldRow
  box: 'h-8 rounded-md bg-surface px-2 text-center text-xs focus:ring-2 focus:ring-brand/40',
};

export function Input({ error, variant = 'plain', className = '', ...rest }: InputProps) {
  return (
    <div className="w-full">
      <input
        {...rest}
        aria-invalid={Boolean(error)}
        className={`w-full outline-none placeholder:text-gray-400 ${STYLES[variant]} ${error ? 'ring-1 ring-red-400' : ''} ${className}`}
      />
      {/* box inputs are too narrow for a message; the page shows it under the row */}
      {error && variant !== 'box' && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}