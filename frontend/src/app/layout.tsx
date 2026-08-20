import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';

import './globals.css';
import { Providers } from '@/shared/components/Providers';
import { Sidebar } from '@/shared/components/Sidebar';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Document Processing | CarbonBox',
  description: 'Carga y procesamiento asincrono de datos de actividad en CSV.',
};

const RootLayout = ({ children }: { children: React.ReactNode }) => (
  // Tema unico oscuro: color-scheme fijo, sin toggle (Art. 11).
  <html lang="es" style={{ colorScheme: 'dark' }}>
    <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <Providers>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="min-w-0 flex-1 px-5 py-8 md:px-10">
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </main>
        </div>
      </Providers>
    </body>
  </html>
);

export default RootLayout;
