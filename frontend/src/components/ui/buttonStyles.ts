export type ButtonVariant = 'primary' | 'outline' | 'tint' | 'ghost';
export type ButtonSize = 'sm' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'rounded-md bg-brand text-white hover:bg-brand-dark',
  outline: 'rounded-full border border-brand bg-white text-brand hover:bg-brand-tint',
  tint: 'rounded-md bg-brand-tint text-ink hover:brightness-95',
  ghost: 'rounded-md text-gray-600 hover:bg-gray-100',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-4 text-xs',
  md: 'h-10 px-4 text-sm',
};

export const buttonStyles = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = '') =>
  `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();