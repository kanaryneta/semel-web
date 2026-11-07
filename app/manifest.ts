import type { MetadataRoute } from 'next';

/**
 * The name and icon a phone shows when the site is added to the home screen (Android; iPhone uses app/apple-icon.png).
 * The browser tab's icon is app/icon.png.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'מערכת סמ״ל',
    short_name: 'סמ״ל',
    description: 'סיכום · מעקב · למידה',
    lang: 'he',
    dir: 'rtl',
    start_url: '/',
    background_color: '#1B5A68',
    theme_color: '#1B5A68',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
