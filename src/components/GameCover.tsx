import { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface GameCoverProps {
  src: string;
  alt: string;
  className?: string;
}

export function GameCover({ src, alt, className = '' }: GameCoverProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#161F30] via-[#101623] to-[#0B0F17] flex flex-col items-center justify-center p-4 text-center select-none ${className}`}
        aria-label={alt}
      >
        <Gamepad2 className="w-9 h-9 text-amber-500/70 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-400 line-clamp-2 max-w-[16ch]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
