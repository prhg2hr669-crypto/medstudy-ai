import type { MetadataRoute } from 'next';

/** Web app manifest: MedStudy AI installs as a standalone app on phones, tablets and desktops. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MedStudy AI',
    short_name: 'MedStudy',
    description:
      'Studia Medicina con un Professore AI, il cuore 3D animato da un modello fisiologico, l’ospedale virtuale, quiz, flashcard ed esame orale. Solo uso didattico.',
    lang: 'it',
    dir: 'ltr',
    start_url: '/oggi',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#080d16',
    theme_color: '#080d16',
    categories: ['education', 'medical'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Oggi', short_name: 'Oggi', url: '/oggi', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Professore', short_name: 'Professore', url: '/professore', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Quiz', short_name: 'Quiz', url: '/quiz', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Ospedale virtuale', short_name: 'Ospedale', url: '/ospedale', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
