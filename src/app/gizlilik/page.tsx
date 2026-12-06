import Link from 'next/link';
import { APP_DISCLAIMER, APP_NAME } from '@/lib/brand';
import { cardClass } from '@/components/ui/styles';

export default function LegalPage() {
  return (
    <div className="min-h-[100dvh] bz-canvas px-4 py-10">
      <div className={`mx-auto max-w-2xl ${cardClass} p-6 sm:p-8`}>
        <h1 className="bz-heading text-2xl">{APP_NAME}</h1>
        <p className="mt-2 text-sm text-slate-600">
          Yasal metinler yeni ürün için güncellenecek. Bu sayfa geçici bir yer tutucudur.
        </p>
        <p className="mt-4 rounded-2xl bg-grape-50 px-4 py-3 text-sm text-ink-soft">{APP_DISCLAIMER}</p>
        <Link href="/" className="bz-btn-ghost mt-5">
          Ana sayfa
        </Link>
      </div>
    </div>
  );
}
