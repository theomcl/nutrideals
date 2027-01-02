import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="contenu" className="mx-auto max-w-2xl px-4 py-12 text-center">
      <h1 className="text-xl font-extrabold">Page introuvable</h1>
      <p className="mt-2 text-gray-300">Cette whey n&apos;est peut-être plus vendue.</p>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-control px-4 hover:bg-raised">
        Voir toutes les whey
      </Link>
    </main>
  );
}
