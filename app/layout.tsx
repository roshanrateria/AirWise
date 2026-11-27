import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Public_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const publicSans = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AirWise — Urban Air Quality Assistant',
  description:
    'Navigate winter smog and urban air pollution with low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to your family and neighborhood.',
  openGraph: {
    title: 'AirWise — Urban Air Quality Assistant',
    description:
      'Navigate winter smog and urban air pollution with low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to your family and neighborhood.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AirWise — Urban Air Quality Assistant',
    description:
      'Navigate winter smog and urban air pollution with low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to your family and neighborhood.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
