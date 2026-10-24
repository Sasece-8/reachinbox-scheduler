import { useState } from 'react';

interface AvatarProps {
  name: string;
  src: string | null;
  className?: string;
}

export function Avatar({ name, src, className = 'h-9 w-9' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center rounded-full bg-brand text-sm font-semibold text-white ${className}`}>
        {name.charAt(0).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer" // Google avatar URLs reject some referrers
      onError={() => setFailed(true)}
      className={`rounded-full object-cover ${className}`}
    />
  );
}