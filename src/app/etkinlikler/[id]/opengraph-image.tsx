import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import { ImageResponse } from 'next/og';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { getDb } from '@/lib/data/db';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import { isPublicEventStatus } from '@/lib/data/registrations';

export const runtime = 'nodejs';
export const alt = `${APP_NAME} etkinliği`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const FONT_DIR = join(process.cwd(), 'src/lib/calendar/fonts');

/**
 * Lexend (OFL) shipped with the app: nothing is fetched at runtime. The latin-ext files carry ş, ğ, İ;
 * they get their own family name so each weight falls back to the matching weight.
 */
async function lexendFonts() {
  const [regular, regularExt, bold, boldExt] = await Promise.all([
    readFile(join(FONT_DIR, 'lexend-latin-400-normal.woff')),
    readFile(join(FONT_DIR, 'lexend-latin-ext-400-normal.woff')),
    readFile(join(FONT_DIR, 'lexend-latin-700-normal.woff')),
    readFile(join(FONT_DIR, 'lexend-latin-ext-700-normal.woff')),
  ]);
  return [
    { name: 'Lexend', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Lexend Ext', data: regularExt, weight: 400 as const, style: 'normal' as const },
    { name: 'Lexend', data: bold, weight: 700 as const, style: 'normal' as const },
    { name: 'Lexend Ext', data: boldExt, weight: 700 as const, style: 'normal' as const },
  ];
}

async function appIconDataUrl(): Promise<string | null> {
  try {
    const png = await readFile(join(process.cwd(), 'public/brand/app-icon.png'));
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

// Buluşuruz tokens (tailwind.config.ts): ink, grape, sun, mint, canvas.
const INK = '#221C46';
const INK_SOFT = '#4A4470';
const GRAPE_600 = '#6E56F8';
const GRAPE_100 = '#EFEBFF';
const SUN_300 = '#FFD979';
const MINT_100 = '#DDF8EE';
const CANVAS = '#F7F5FC';

function clamp(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Open Graph preview (WhatsApp, Telegram, …): title, date and place of a public event. */
export default async function EventOpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
  if (!event || !isPublicEventStatus(event)) notFound();

  const when = event.endsAt && event.endsAt !== event.startsAt ? `${event.startsAt} – ${event.endsAt}` : event.startsAt;
  const [fonts, icon] = await Promise.all([lexendFonts(), appIconDataUrl()]);
  const title = clamp(event.title, 90);
  const titleSize = title.length > 50 ? 60 : 76;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background: `linear-gradient(135deg, ${CANVAS} 0%, ${GRAPE_100} 100%)`,
          fontFamily: 'Lexend, "Lexend Ext"',
          color: INK,
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            right: -120,
            top: -120,
            width: 420,
            height: 420,
            borderRadius: 999,
            background: SUN_300,
            opacity: 0.55,
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 140,
            bottom: -160,
            width: 340,
            height: 340,
            borderRadius: 999,
            background: MINT_100,
            display: 'flex',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {icon ? (
            <img src={icon} width={56} height={56} style={{ borderRadius: 16 }} alt="" />
          ) : null}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 34, fontWeight: 700, color: INK }}>{APP_NAME}</span>
            <span style={{ fontSize: 20, color: INK_SOFT }}>{APP_TAGLINE}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, maxWidth: 1000 }}>
          <span style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5, color: INK }}>{title}</span>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {when ? (
              <span
                style={{
                  display: 'flex',
                  padding: '12px 24px',
                  borderRadius: 999,
                  background: GRAPE_600,
                  color: '#FFFFFF',
                  fontSize: 28,
                  fontWeight: 700,
                }}
              >
                {when}
              </span>
            ) : null}
            {event.location ? (
              <span
                style={{
                  display: 'flex',
                  padding: '12px 24px',
                  borderRadius: 999,
                  background: '#FFFFFF',
                  color: INK,
                  fontSize: 28,
                  boxShadow: '0 4px 14px rgba(34, 28, 70, 0.08)',
                }}
              >
                {clamp(event.location, 48)}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts,
      headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
    }
  );
}
