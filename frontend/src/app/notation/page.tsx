import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '../../components/Header';

export const metadata: Metadata = {
  title: 'Comment on note la qualité, NutriDeals',
};

export default function NotationPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 text-sm leading-relaxed text-gray-300 [&_h3]:font-semibold [&_h3]:text-white [&_section]:space-y-2 [&_a]:underline [&_a:hover]:text-white">
        <div className="space-y-2">
          <Link href="/">Retour au comparateur</Link>
          <h2 className="text-2xl font-bold text-white">Comment on note la qualité</h2>
          <p>
            La note va de 0 à 100. Elle juge la poudre et ce que la boutique en publie. Le prix et la marque ne comptent pas.
          </p>
        </div>

        <section>
          <h3>Protéines, 40 points</h3>
          <p>
            Le taux de protéines pour 100 g : 0 point à 65 % ou moins, 40 points à 90 % ou plus. Quand les goûts ont des taux
            différents, nous prenons celui du milieu.
          </p>
          <p>
            Une étiquette peut compter les acides aminés et la créatine ajoutés comme des protéines. Quand leur pourcentage est
            publié, nous le retirons. Une whey à 89 % qui contient 15 % de créatine est donc notée bien plus bas.
          </p>
        </section>

        <section>
          <h3>Composition, 30 points</h3>
          <p>
            15 points pour les sucres : tous à 0 g pour 100 g, aucun à 10 g ou plus. 15 points s&apos;il n&apos;y a ni acide aminé,
            ni créatine, ni autre protéine ajoutés, aucun sinon.
          </p>
        </section>

        <section>
          <h3>Transparence, 30 points</h3>
          <p>
            6 points pour chaque information publiée sur la fiche : liste d&apos;ingrédients, type de whey, aminogramme, origine du
            lait, analyses par un laboratoire indépendant. Nous relevons ce que la boutique affirme, sans pouvoir le vérifier.
          </p>
        </section>

        <section>
          <h3>Les mots</h3>
          <p>Excellent à partir de 80, très bon à partir de 65, bon à partir de 50, moyen à partir de 35, faible en dessous.</p>
          <p>
            Le tri « Qualité / prix » divise la note par le prix au kilo.
          </p>
        </section>

        <section>
          <h3>Ce qui manque</h3>
          <p>
            Les données sont lues par un programme, qui peut se tromper : l&apos;étiquette du pot fait foi. Un critère que nous
            n&apos;arrivons pas à lire sort du total, et la note est dite partielle. Sans taux de protéines, il n&apos;y a pas de
            note.
          </p>
          <p>
            Les édulcorants sont affichés et filtrables, mais ne changent pas la note. Le poids de chaque critère est notre choix,
            pas une norme.
          </p>
        </section>

        <section>
          <h3>Sources</h3>
          <p>
            Les fiches des boutiques. À défaut, pour les protéines et les sucres,{' '}
            <a href="https://fr.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, base
            alimentée par des bénévoles et publiée sous{' '}
            <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">licence ODbL</a>.
          </p>
        </section>
      </main>
    </div>
  );
}
