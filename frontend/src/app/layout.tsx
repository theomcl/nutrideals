import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NutriDeals, comparateur de whey : prix au kilo et qualité',
  description: 'Comparez les whey vendues en France : prix au kilo relevé chaque jour et qualité notée sur 100 à partir des étiquettes.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className="bg-canvas text-gray-100 antialiased">{children}</body>
    </html>
  );
}
