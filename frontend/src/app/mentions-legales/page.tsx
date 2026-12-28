import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '../../components/Header';

export const metadata: Metadata = {
  title: 'Mentions légales, NutriDeals',
};

export default function LegalPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 text-sm leading-relaxed text-gray-300 [&_h3]:font-semibold [&_h3]:text-white [&_section]:space-y-2 [&_a]:underline [&_a:hover]:text-white">
        <div className="space-y-2">
          <Link href="/">Retour au comparateur</Link>
          <h2 className="text-2xl font-bold text-white">Mentions légales</h2>
        </div>

        <section>
          <h3>Éditeur</h3>
          <p>
            NutriDeals est un site personnel, édité à titre non professionnel par un particulier. Il ne vend rien, n&apos;affiche
            pas de publicité et ne touche aucune commission sur les achats. Comme le permet l&apos;article 1-1 de la loi
            n° 2004-575 du 21 juin 2004, l&apos;éditeur a choisi de rester anonyme.
          </p>
        </section>

        <section>
          <h3>Hébergeur</h3>
          <p>
            Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis.{' '}
            <a href="https://vercel.com" target="_blank" rel="noopener noreferrer">vercel.com</a>
          </p>
          <p>Une demande de droit de réponse peut être adressée à l&apos;hébergeur, qui la transmet à l&apos;éditeur.</p>
        </section>

        <section>
          <h3>Prix et informations</h3>
          <p>
            Les prix, les stocks et les étiquettes sont relevés sur les sites des boutiques. Ils peuvent avoir changé depuis, ou
            contenir une erreur : seuls le prix affiché par la boutique et l&apos;étiquette du produit font foi. La note de qualité
            est un avis, dont le calcul est expliqué sur la page{' '}
            <Link href="/notation">Comment on note la qualité</Link>. Elle ne remplace pas un conseil médical ou diététique.
          </p>
        </section>

        <section>
          <h3>Marques et images</h3>
          <p>
            Les marques, les noms et les photos des produits appartiennent à leurs propriétaires. NutriDeals n&apos;est lié à aucune
            des boutiques comparées.
          </p>
        </section>

        <section>
          <h3>Données personnelles</h3>
          <p>
            Le site n&apos;a ni compte, ni formulaire, ni cookie, ni mesure d&apos;audience. Pour afficher les pages et les protéger,
            l&apos;hébergeur traite des données techniques, dont l&apos;adresse IP (voir sa{' '}
            <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer">politique de confidentialité</a>
            ). Les photos viennent des serveurs des boutiques, qui reçoivent donc aussi cette adresse.
          </p>
        </section>
      </main>
    </div>
  );
}
