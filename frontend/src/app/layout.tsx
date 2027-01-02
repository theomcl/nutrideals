import type { Metadata } from 'next';
import { Header } from '../components/Header';
import './globals.css';

export const metadata: Metadata = {
  title: 'NutriDeals, comparateur de whey : prix des protéines et qualité',
  description: 'Comparez les whey vendues en France : prix du kilo de protéines et qualité notée sur 100 à partir des étiquettes.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className="bg-canvas text-gray-100 antialiased">
        <a href="#contenu" className="sr-only z-10 rounded-lg bg-emerald-400 px-4 py-3 font-bold text-canvas focus:not-sr-only focus:absolute">
          Aller au contenu
        </a>
        <Header />
        {children}
      </body>
    </html>
  );
}
