'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { FiCalendar, FiChevronDown, FiDownload } from 'react-icons/fi';
import { calendarLinks, type CalendarLinkInput } from '@/lib/calendar/links';

type Props = {
  event: CalendarLinkInput;
  /** Absolute URL of the public event page. */
  pageUrl: string;
};

/** "Takvime ekle" menu: Google, Outlook and an .ics file for Apple Calendar and the rest. */
export function AddToCalendar({ event, pageUrl }: Props) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const links = calendarLinks(event, pageUrl);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-grape-50 focus:bg-grape-50 focus:outline-none';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="bz-btn-ghost"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <FiCalendar className="h-4 w-4 text-grape-600" aria-hidden />
        Takvime ekle
        <FiChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-30 mt-2 w-60 rounded-2xl border border-grape-100 bg-white p-1.5 shadow-xl shadow-ink/10"
        >
          {links.google ? (
            <a role="menuitem" className={itemClass} href={links.google} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
              Google Takvim
            </a>
          ) : null}
          {links.outlook ? (
            <a role="menuitem" className={itemClass} href={links.outlook} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
              Outlook
            </a>
          ) : null}
          <a role="menuitem" className={itemClass} href={links.ics} download onClick={() => setOpen(false)}>
            <span className="flex-1">Apple Takvim / diğer (.ics)</span>
            <FiDownload className="h-4 w-4 text-ink-muted" aria-hidden />
          </a>
        </div>
      ) : null}
    </div>
  );
}
