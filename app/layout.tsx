import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui';

export const metadata: Metadata = {
  title: { default: 'Factura Aqui', template: '%s · Factura Aqui' },
  description: 'Factura em segundos e cobra no WhatsApp. Facturação simples para negócios angolanos, em Kwanzas e com IVA.',
  applicationName: 'Factura Aqui',
};
export const viewport: Viewport = { themeColor: '#12161C', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-AO">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
