import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Lexend, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { PWARegister } from '@/components/pwa/PWARegister';
import { ContentProtection } from '@/components/ContentProtection';
import { DeveloperBar } from '@/components/dev/DeveloperBar';
import { LocaleShell } from '@/components/i18n/LocaleShell';
import { CookieNotice } from '@/components/legal/CookieNotice';
import { APP_NAME, APP_ICON, APP_TAGLINE_TR } from '@/lib/brand';
import { PWA_ASSET_VERSION } from '@/lib/pwa-manifest';

const bodyFont = Lexend({
  variable: '--font-body',
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
});

const displayFont = Plus_Jakarta_Sans({
  variable: '--font-display',
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE_TR,
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APP_NAME,
  },
  icons: {
    icon: [{ url: `${APP_ICON}?v=${PWA_ASSET_VERSION}`, sizes: '512x512', type: 'image/png' }],
    apple: [{ url: `${APP_ICON}?v=${PWA_ASSET_VERSION}`, sizes: '512x512', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#221C46' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" translate="no" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body
        className={`${bodyFont.variable} ${displayFont.variable} ${geistMono.variable} antialiased bg-canvas text-ink`}
        suppressHydrationWarning
      >
        <PWARegister />
        <ContentProtection />
        <LocaleShell initialLocale="tr">
          {children}
          <CookieNotice />
        </LocaleShell>
        <DeveloperBar />
      </body>
    </html>
  );
}
