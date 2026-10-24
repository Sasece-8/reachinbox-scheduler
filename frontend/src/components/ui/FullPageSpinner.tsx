import { Spinner } from './Spinner';

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center text-brand">
      <Spinner className="h-8 w-8" />
    </div>
  );
}