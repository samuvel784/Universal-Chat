import { useEffect, useState } from 'react';
import { cn } from '../../lib/utils';

interface AvatarProps {
  name: string;
  url?: string | null;
  color?: string;
  size?: number;
  className?: string;
}

/** Profile picture with an initial-letter fallback. Decorative: the name is always rendered next to it. */
export default function Avatar({ name, url, color = '#6366f1', size = 40, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  // A new picture should get a fresh chance even if the previous URL failed to load.
  useEffect(() => { setFailed(false); }, [url]);
  const style = { width: size, height: size };
  if (url && !failed) {
    return <img src={url} alt="" width={size} height={size} style={style} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={cn('shrink-0 rounded-full object-cover', className)} />;
  }
  return (
    <span aria-hidden="true" style={{ ...style, backgroundColor: color, fontSize: size * 0.4 }} className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white', className)}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
