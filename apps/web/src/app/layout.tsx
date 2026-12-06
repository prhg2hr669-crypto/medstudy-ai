import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './globals.css';
import { ServiceWorker } from '@/components/ServiceWorker';

export const metadata: Metadata = {
  title: { default: 'MedStudy AI', template: '%s · MedStudy AI' },
  description:
    'Piattaforma di apprendimento per studenti di Medicina e Chirurgia: Professore AI, cuore 3D animato da un modello fisiologico, ospedale virtuale, quiz, flashcard ed esame orale simulato. Solo uso didattico.',
  applicationName: 'MedStudy AI',
  appleWebApp: { capable: true, title: 'MedStudy AI', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#080d16',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page is rendered per request, so Next.js can put this request's CSP nonce on its scripts (src/proxy.ts).
  await connection();
  return (
    <html lang="it" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
