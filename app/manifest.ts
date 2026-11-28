import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Factura Aqui',
    short_name: 'Factura Aqui',
    description: 'Factura em segundos e cobra no WhatsApp.',
    start_url: '/',
    display: 'standalone',
    background_color: '#12161C',
    theme_color: '#12161C',
    lang: 'pt-AO',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
