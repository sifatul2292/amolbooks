import type { MetadataRoute } from 'next';
import { SLOGAN } from '@/lib/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'আমল বুকস', short_name: 'আমল বুকস', description: SLOGAN,
    lang: 'bn', id: '/', start_url: '/', display: 'browser', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
