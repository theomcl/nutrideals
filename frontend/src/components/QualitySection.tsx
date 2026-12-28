import React from 'react';
import Link from 'next/link';
import type { Quality } from '../lib/supabase';
import { Family, formatNumber, isPartial, scoreWord } from '../lib/catalogue';

const FACTS: Record<keyof NonNullable<Quality['transparency']>, string> = {
  ingredients: "liste d'ingrédients",
  whey_type: 'type de whey (isolat, concentré ou hydrolysat)',
  aminogram: 'aminogramme',
  milk_origin: 'origine du lait',
  lab_tests: 'analyses par un laboratoire indépendant',
};

function proteinDetail({ protein }: Quality): string {
  const flavours = protein.min < protein.max ? `, de ${formatNumber(protein.min)} à ${formatNumber(protein.max)} % selon le goût` : '';
  const label = `${formatNumber(protein.label)} % sur l'étiquette${flavours}.`;
  return protein.value < protein.label
    ? `${label} ${formatNumber(protein.value)} % sans les acides aminés et la créatine ajoutés.`
    : label;
}

function compositionDetail({ sugars, added }: Quality): string {
  return [
    sugars === null ? 'Sucres non trouvés.' : `${formatNumber(sugars)} g de sucres pour 100 g.`,
    added === null ? "Liste d'ingrédients non lue." : added.length ? `Ajouts : ${added.join(', ')}.` : 'Ni acide aminé ni autre protéine ajoutés.',
  ].join(' ');
}

function transparencyDetail({ transparency }: Quality): string {
  if (!transparency) return "Non jugée : nous n'arrivons pas à lire l'étiquette sur la fiche de la boutique.";
  const names = (published: boolean) =>
    (Object.keys(FACTS) as (keyof typeof FACTS)[]).filter((fact) => transparency[fact] === published).map((fact) => FACTS[fact]);
  const [found, missing] = [names(true), names(false)];
  return [found.length && `Publié : ${found.join(', ')}.`, missing.length && `Non trouvé : ${missing.join(', ')}.`]
    .filter(Boolean)
    .join(' ');
}

const Criterion: React.FC<{ name: string; points: [number, number] | null; detail: string }> = ({ name, points, detail }) => (
  <li>
    <p className="flex justify-between text-sm text-gray-200">
      <span>{name}</span>
      <span>{points ? `${formatNumber(points[0])} sur ${points[1]}` : 'Non jugé'}</span>
    </p>
    <div className="my-1 h-1.5 rounded-full bg-raised" aria-hidden>
      {points && <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(100 * points[0]) / points[1]}%` }} />}
    </div>
    <p className="text-xs text-gray-400">{detail}</p>
  </li>
);

export const QualitySection: React.FC<{ family: Family; ratedCount: number }> = ({ family, ratedCount }) => {
  const { quality, rank } = family;
  const howLink = (
    <Link href="/notation" className="underline hover:text-white">
      Comment on note
    </Link>
  );

  if (!quality) {
    return (
      <section className="rounded-lg bg-canvas p-3">
        <h3 className="flex justify-between text-sm font-semibold text-gray-200 mb-1">
          <span>Qualité</span>
          <span>Non noté</span>
        </h3>
        <p className="text-xs text-gray-400">
          Nous n&apos;avons pas trouvé l&apos;étiquette de cette whey sous une forme lisible. Cela ne dit rien de sa qualité. {howLink}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-lg bg-canvas p-3 space-y-3">
      <div>
        <h3 className="flex justify-between text-sm font-semibold text-gray-200">
          <span>Qualité</span>
          <span>
            {quality.score}/100, {scoreWord(quality.score).toLowerCase()}
          </span>
        </h3>
        <p className="text-xs text-gray-400">
          {rank === 1 ? '1re' : `${rank}e`} sur {ratedCount} whey notées. {quality.facts_read} données sur 7
          {isPartial(quality) && ', note partielle'}.
        </p>
      </div>

      <ul className="space-y-3">
        <Criterion name="Protéines" points={quality.points.protein} detail={proteinDetail(quality)} />
        <Criterion name="Composition" points={quality.points.composition} detail={compositionDetail(quality)} />
        <Criterion name="Transparence" points={quality.points.transparency} detail={transparencyDetail(quality)} />
      </ul>

      <p className="text-xs text-gray-400">
        Édulcorants (hors note) :{' '}
        {quality.sweeteners === null ? 'non trouvés' : quality.sweeteners.length ? quality.sweeteners.join(', ') : 'aucun'}.
        {' '}Protéines et sucres :{' '}
        {quality.source === 'shop' ? (
          'fiche de la boutique'
        ) : (
          <a href="https://fr.openfoodfacts.org" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            Open Food Facts
          </a>
        )}
        , le {new Date(quality.read_on).toLocaleDateString('fr-FR')}. {howLink}
      </p>
    </section>
  );
};
