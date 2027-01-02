import type { Metadata } from 'next';
import { Catalogue, type SearchParams } from '../../../components/Catalogue';
import { formatPrice, groupProducts, stockPrice } from '../../../lib/catalogue';
import { readProducts } from '../../../lib/products';

interface WheyPageProps {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}

export async function generateMetadata({ params }: WheyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const family = groupProducts(await readProducts()).find(({ key }) => key === slug);
  if (!family) return { title: 'Whey introuvable, NutriDeals' };
  const price = stockPrice(family);
  return {
    title: `${family.name}, ${family.brand}, NutriDeals`,
    description: [
      price ? `${formatPrice(price)} le kilo de protéines.` : '',
      family.quality ? `Qualité notée ${family.quality.score}/100.` : '',
      'Formats, goûts et évolution du prix.',
    ].filter(Boolean).join(' '),
  };
}

export default async function WheyPage({ params, searchParams }: WheyPageProps) {
  return <Catalogue searchParams={searchParams} slug={(await params).slug} />;
}
