'use client';

import { useEffect, useState } from 'react';

/** Başlıkta yumuşakça değişen kelime. Hareket azaltma tercihinde sabit kalır. */
export function RotatingWord({ words, className = '' }: { words: string[]; className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % words.length), 2400);
    return () => window.clearInterval(id);
  }, [words.length]);

  return (
    <span className={`relative inline-grid align-baseline ${className}`}>
      {words.map((word, i) => (
        <span
          key={word}
          aria-hidden={i !== index}
          className={`col-start-1 row-start-1 transition-all duration-500 ease-out ${
            i === index ? 'translate-y-0 opacity-100' : i < index ? '-translate-y-3 opacity-0' : 'translate-y-3 opacity-0'
          }`}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
