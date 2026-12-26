import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

// Alamat situs dipakai untuk pratinjau tautan (WhatsApp, Facebook). Ubah di sini bila domain berganti.
const SITUS = 'https://laporan-penjualan-aj.vercel.app';
const JUDUL = 'ANUGRAH JAYA – Laporan Penjualan', KET = 'Sistem Informasi Laporan Penjualan Distributor Minyak Kelapa: Bandung, Cikoneng, dan Tasikmalaya.';

export const metadata: Metadata = {
  metadataBase: new URL(SITUS),
  title: JUDUL,
  description: KET,
  openGraph: { type: 'website', locale: 'id_ID', url: '/', siteName: 'ANUGRAH JAYA', title: JUDUL, description: KET, images: [{ url: '/pratinjau.jpg', width: 1200, height: 630, type: 'image/jpeg', alt: 'Logo ANUGRAH JAYA 22' }] },
  twitter: { card: 'summary_large_image', title: JUDUL, description: KET, images: ['/pratinjau.jpg'] },
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#001f54', interactiveWidget: 'resizes-content' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
