'use client';

import { useEffect, useState } from 'react';
import { FiCalendar, FiCheckCircle, FiCreditCard, FiMapPin, FiUploadCloud } from 'react-icons/fi';
import { btnPrimary } from '@/components/ui/styles';

const EVENT_NAME = 'Kariyer atölyesi';

type DemoStep = 'event' | 'join' | 'payment' | 'success';

function RegisterPreview({
  compact = false,
  step,
}: {
  compact?: boolean;
  step: DemoStep;
}) {
  return (
    <div className={`relative ${compact ? 'p-5' : 'p-6'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0A59F7]">Etkinlik kaydı</p>
        <span className="text-[10px] font-medium text-slate-400">Demo akışı</span>
      </div>
      <h3 className={`mt-1 font-bold text-[#16181D] ${compact ? 'text-base' : 'text-xl'}`}>
        {step === 'event'
          ? 'Etkinlik detaylarını keşfet'
          : step === 'join'
            ? 'Katılımını tamamla'
            : step === 'payment'
              ? 'Katılım ücretini tamamla'
              : 'Hazırsın, görüşürüz!'}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        {step === 'payment'
          ? 'Ödemeni güvenli şekilde tamamla, dekontunu yükle.'
          : step === 'success'
            ? 'Kaydın alındı. Etkinlik detaylarını profilinden takip edebilirsin.'
            : 'Etkinliği seç, detayları incele ve yerini ayır.'}
      </p>
      {step === 'payment' ? (
        <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50/70 p-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-amber-600 shadow-sm">
              <FiCreditCard className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700">Katılım ücreti</p>
              <p className="mt-0.5 text-lg font-bold text-[#16181D]">₺150,00</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-amber-200 bg-white px-3 py-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><FiUploadCloud className="h-3.5 w-3.5 text-amber-600" aria-hidden /> Dekont yükle</span>
            <span className="font-medium text-amber-700">Bekleniyor</span>
          </div>
        </div>
      ) : step === 'success' ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-3.5">
          <FiCheckCircle className="h-7 w-7 shrink-0 text-emerald-600" aria-hidden />
          <div>
            <p className="text-sm font-bold text-emerald-900">Katılımın onaylandı</p>
            <p className="mt-0.5 text-xs text-emerald-700">Biletin ve etkinlik bilgilerin hazır.</p>
          </div>
        </div>
      ) : step === 'event' ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-grape-100 bg-white shadow-soft">
          <div className="h-16 bg-gradient-to-br from-grape-100 via-grape-50 to-slate-100" />
          <div className="p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A59F7]">Etkinlik detayları</p>
                <p className="mt-1 truncate text-sm font-bold text-[#16181D]">{EVENT_NAME}</p>
              </div>
              <span className="shrink-0 rounded-full bg-grape-50 px-2 py-1 text-[10px] font-semibold text-[#0A59F7]">Gezi</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Yeni insanlarla tanış, birlikte keyifli bir gün geçir ve topluluğa katıl.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5"><FiCalendar className="h-3.5 w-3.5 text-[#0A59F7]" aria-hidden /> 18 Mayıs, 14:00</span>
              <span className="inline-flex items-center gap-1.5"><FiMapPin className="h-3.5 w-3.5 text-[#0A59F7]" aria-hidden /> Şehir parkı</span>
            </div>
          </div>
        </div>
      ) : step === 'join' ? (
        <div className="mt-4 rounded-2xl border border-grape-100 bg-white p-3.5 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A59F7]">Katılım özeti</p>
              <p className="mt-1 truncate text-sm font-bold text-[#16181D]">{EVENT_NAME}</p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Uygun</span>
          </div>
          <div className="mt-3 space-y-2 text-xs text-slate-500">
            <span className="flex items-center justify-between"><span>Katılımcı</span><strong className="font-semibold text-slate-700">Ayşe Yılmaz</strong></span>
            <span className="flex items-center justify-between"><span>Kontenjan</span><strong className="font-semibold text-slate-700">24 kişilik yer</strong></span>
            <span className="flex items-center justify-between"><span>Ücret</span><strong className="font-semibold text-slate-700">₺150,00</strong></span>
          </div>
        </div>
      ) : null}
      <div className={`${btnPrimary} pointer-events-none mt-4 !w-full gap-2 ${step === 'payment' ? '!from-sun-400 !to-sun-500' : ''} ${step === 'success' ? '!from-mint-400 !to-mint-600' : ''}`}>
        <span>
          {step === 'event' ? 'Etkinlik detayını gör' : step === 'join' ? 'Etkinliğe katıl' : step === 'payment' ? 'Ödemeyi tamamla' : 'Etkinlik biletini görüntüle'}
        </span>
      </div>
    </div>
  );
}

export function RegistrationPreview() {
  const [step, setStep] = useState<DemoStep>('event');

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) {
      return;
    }

    let cancelled = false;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    async function play() {
      while (!cancelled) {
        for (const nextStep of ['event', 'join', 'payment', 'success'] as DemoStep[]) {
          setStep(nextStep);
          await wait(nextStep === 'payment' ? 4500 : 3500);
          if (cancelled) return;
        }
      }
    }

    void play();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-[22rem]" aria-hidden>
      <div className="rounded-[2.6rem] bg-white p-2.5 shadow-card ring-1 ring-grape-100/70">
        <div className="overflow-hidden rounded-[2.1rem] bg-gradient-to-b from-grape-50 to-white">
          <div className="flex justify-center pt-3">
            <span className="h-1.5 w-16 rounded-full bg-grape-100" />
          </div>
          <RegisterPreview compact step={step} />
        </div>
      </div>
    </div>
  );
}
