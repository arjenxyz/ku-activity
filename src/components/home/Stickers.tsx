/** Sayfaya tatlılık katan küçük, özgün SVG çıkartmalar. */

type StickerProps = { className?: string };

export function BalloonSticker({ className = '' }: StickerProps) {
  return (
    <svg viewBox="0 0 64 80" className={className} aria-hidden>
      <defs>
        <radialGradient id="bz-balloon" cx=".35" cy=".3" r=".75">
          <stop offset="0" stopColor="#FFC2D4" />
          <stop offset=".55" stopColor="#FF8FB1" />
          <stop offset="1" stopColor="#E85F8C" />
        </radialGradient>
      </defs>
      <path d="M32 4C17 4 7 16 7 30c0 16 13 28 25 30 12-2 25-14 25-30C57 16 47 4 32 4z" fill="url(#bz-balloon)" />
      <path d="M28 60l4 6 4-6z" fill="#E85F8C" />
      <path d="M32 66c-4 5 4 8 0 13" stroke="#B9A9E6" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="22" cy="20" rx="5" ry="8" fill="#fff" opacity=".5" transform="rotate(-25 22 20)" />
    </svg>
  );
}

export function TicketSticker({ className = '' }: StickerProps) {
  return (
    <svg viewBox="0 0 96 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="bz-ticket" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="1" stopColor="#F5B12A" />
        </linearGradient>
      </defs>
      <path
        d="M10 6h76a6 6 0 016 6v10a10 10 0 000 20v10a6 6 0 01-6 6H10a6 6 0 01-6-6V42a10 10 0 000-20V12a6 6 0 016-6z"
        fill="url(#bz-ticket)"
      />
      <path d="M64 10v44" stroke="#fff" strokeWidth="2.5" strokeDasharray="4 5" opacity=".8" />
      <path d="M30 22l3.5 7 7.5 1-5.5 5.3 1.4 7.6L30 39.3 23.1 43l1.4-7.6L19 30l7.5-1z" fill="#fff" />
    </svg>
  );
}

export function HeartSticker({ className = '' }: StickerProps) {
  return (
    <svg viewBox="0 0 64 60" className={className} aria-hidden>
      <defs>
        <linearGradient id="bz-heart" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B6A8FF" />
          <stop offset="1" stopColor="#6E56F8" />
        </linearGradient>
      </defs>
      <path d="M32 56S4 40 4 20C4 10 12 4 20 4c6 0 10 3 12 7 2-4 6-7 12-7 8 0 16 6 16 16 0 20-28 36-28 36z" fill="url(#bz-heart)" />
      <ellipse cx="17" cy="16" rx="4" ry="6" fill="#fff" opacity=".45" transform="rotate(-30 17 16)" />
    </svg>
  );
}

export function SparkleSticker({ className = '' }: StickerProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M20 2l4.5 13.5L38 20l-13.5 4.5L20 38l-4.5-13.5L2 20l13.5-4.5z" fill="#FFC94D" />
    </svg>
  );
}

export function PinSticker({ className = '' }: StickerProps) {
  return (
    <svg viewBox="0 0 56 72" className={className} aria-hidden>
      <defs>
        <linearGradient id="bz-pin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7EE8C3" />
          <stop offset="1" stopColor="#16A57A" />
        </linearGradient>
      </defs>
      <path d="M28 2C14 2 4 12 4 26c0 18 24 42 24 42s24-24 24-42C52 12 42 2 28 2z" fill="url(#bz-pin)" />
      <circle cx="28" cy="26" r="9" fill="#fff" />
      <ellipse cx="17" cy="16" rx="4" ry="6" fill="#fff" opacity=".4" transform="rotate(-30 17 16)" />
    </svg>
  );
}
