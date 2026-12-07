'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { FiCopy, FiDownload, FiMessageCircle, FiShare2, FiX } from 'react-icons/fi';
import { BsQrCode } from 'react-icons/bs';
import { whatsappShareUrl } from '@/lib/calendar/links';

type Props = {
  title: string;
  /** Short public text, e.g. "12 Mayıs 2027 · Abana". */
  text: string;
  /** Absolute URL of the public event page. */
  url: string;
  /** File name stem for the poster QR download. */
  slug: string;
};

/**
 * Paylaş: the system share sheet when the browser has one, otherwise a menu with copy link,
 * WhatsApp and a QR code of the event URL for posters.
 */
export function ShareEvent({ title, text, url, slug }: Props) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  const shareText = `${title}${text ? ` · ${text}` : ''}`;

  async function onShareClick() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: shareText, url });
        return;
      } catch (error) {
        // The user closed the sheet: do nothing. Any other failure falls back to the menu.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    setOpen((value) => !value);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setToast('Bağlantı kopyalandı');
    } catch {
      setToast('Kopyalanamadı, bağlantıyı adres çubuğundan alabilirsin');
    }
    setOpen(false);
  }

  async function showQr() {
    setOpen(false);
    if (!qr) {
      try {
        const QRCode = (await import('qrcode')).default;
        setQr(await QRCode.toDataURL(url, { margin: 2, width: 640, errorCorrectionLevel: 'M' }));
      } catch {
        setToast('QR kod oluşturulamadı');
        return;
      }
    }
    setQrOpen(true);
  }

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
        onClick={onShareClick}
      >
        <FiShare2 className="h-4 w-4 text-grape-600" aria-hidden />
        Paylaş
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-30 mt-2 w-60 rounded-2xl border border-grape-100 bg-white p-1.5 shadow-xl shadow-ink/10"
        >
          <button type="button" role="menuitem" className={itemClass} onClick={copyLink}>
            <FiCopy className="h-4 w-4 text-ink-muted" aria-hidden />
            Bağlantıyı kopyala
          </button>
          <a
            role="menuitem"
            className={itemClass}
            href={whatsappShareUrl(`${shareText}\n${url}`)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <FiMessageCircle className="h-4 w-4 text-ink-muted" aria-hidden />
            WhatsApp ile gönder
          </a>
          <button type="button" role="menuitem" className={itemClass} onClick={showQr}>
            <BsQrCode className="h-4 w-4 text-ink-muted" aria-hidden />
            Afiş için QR kod
          </button>
        </div>
      ) : null}

      {qrOpen && qr ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Etkinlik QR kodu"
          onClick={() => setQrOpen(false)}
        >
          <div className="bz-card w-full max-w-xs p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-left text-sm font-semibold text-ink">{title}</p>
              <button type="button" aria-label="Kapat" className="text-ink-muted hover:text-ink" onClick={() => setQrOpen(false)}>
                <FiX className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Etkinlik sayfasının QR kodu" className="mx-auto mt-3 aspect-square w-full rounded-xl" />
            <p className="mt-2 break-all text-xs text-ink-muted">{url}</p>
            <a href={qr} download={`${slug || 'etkinlik'}-qr.png`} className="bz-btn mt-4 w-full">
              <FiDownload className="h-4 w-4" aria-hidden />
              PNG indir
            </a>
          </div>
        </div>
      ) : null}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        {toast ? (
          <span className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lg">{toast}</span>
        ) : null}
      </div>
    </div>
  );
}
