import React from 'react';
import Link from 'next/link';
import type { Quality } from '../lib/supabase';
import { Family, formatNumber, isPartial, scoreWord } from '../lib/catalogue';

const FACTS: Record<keyof Quality['transparency'], string> = {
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
    ? `${label} ${formatNumber(protein.value)} % sans les ajouts dont la part est publiée.`
    : label;
}

function compositionDetail({ sugars, added }: Quality): string {
  return [
    sugars === null ? 'Sucres non trouvés.' : `${formatNumber(sugars)} g de sucres pour 100 g.`,
    added === null ? "Liste d'ingrédients non lue." : added.length ? `Ajouts : ${added.join(', ')}.` : 'Ni acide aminé ni autre protéine ajoutés.',
  ].join(' ');
}

function transparencyDetail({ transparency }: Quality): string {
  const names = (published: boolean) =>
    (Object.keys(FACTS) as (keyof typeof FACTS)[]).filter((fact) => transparency[fact] === published).map((fact) => FACTS[fact]);
  const [found, missing] = [names(true), names(false)];
  return [found.length && `Publié : ${found.join(', ')}.`, missing.length && `Non trouvé : ${missing.join(', ')}.`]
    .filter(Boolean)
    .join(' ');
}

const Criterion: React.FC<{ name: string; points: [number, number] | null }> = ({ name, points }) => (
  <li className="grid grid-cols-[6.5rem_1fr_4rem] items-center gap-2 leading-7">
    <span className="text-gray-300">{name}</span>
    <span className="h-2 rounded-full bg-line" aria-hidden>
      {points && <span className="block h-full rounded-full bg-gray-300" style={{ width: `${(100 * points[0]) / points[1]}%` }} />}
    </span>
    <span className="text-right tabular-nums">{points ? `${formatNumber(points[0])}/${points[1]}` : 'Non jugé'}</span>
  </li>
);

const howLink = (
  <Link href="/notation" className="inline-flex min-h-11 items-center underline hover:text-white">
    Comment on note
  </Link>
);

export const QualitySection: React.FC<{ family: Family; ratedCount: number }> = ({ family, ratedCount }) => {
  const { quality, rank } = family;

  if (!quality) {
    return (
      <section className="bg-panel p-4 text-sm text-gray-300">
        <h2 className="mb-1 text-base font-bold text-gray-100">Qualité non notée</h2>
        <p>Nous n&apos;avons pas trouvé l&apos;étiquette de cette whey sous une forme lisible. Cela ne dit rien de sa qualité.</p>
        {howLink}
      </section>
    );
  }

  const { sweeteners, transparency } = quality;
  return (
    <section className="bg-panel p-4 text-sm text-gray-300">
      <h2 className="text-base font-bold text-gray-100">
        Pourquoi {quality.score}/100, {scoreWord(quality.score).toLowerCase()}
      </h2>
      <p className="mb-2">
        {rank === 1 ? '1re' : `${rank}e`} note sur {ratedCount}
        {isPartial(quality) && ', note partielle'}
      </p>
      <ul>
        <Criterion name="Protéines" points={quality.points.protein} />
        <Criterion name="Composition" points={quality.points.composition} />
        <Criterion name="Transparence" points={quality.points.transparency} />
      </ul>
      <p className="mt-2">
        {transparency.lab_tests ? 'Analyses de laboratoire publiées.' : 'Analyses de laboratoire non trouvées.'} Édulcorants :{' '}
        {sweeteners === null ? 'non trouvés' : sweeteners.length ? sweeteners.join(', ') : 'aucun'}.
      </p>
      <details className="mt-1">
        <summary className="flex min-h-11 cursor-pointer items-center underline hover:text-white">Le détail de la note</summary>
        <dl className="space-y-2 [&_dt]:font-semibold [&_dt]:text-gray-100">
          <div><dt>Protéines</dt><dd>{proteinDetail(quality)}</dd></div>
          <div><dt>Composition</dt><dd>{compositionDetail(quality)}</dd></div>
          <div><dt>Transparence</dt><dd>{transparencyDetail(quality)}</dd></div>
        </dl>
        <p className="mt-2">
          {quality.facts_read} données trouvées sur 7. Étiquette lue sur le site de la boutique le{' '}
          {new Date(quality.read_on).toLocaleDateString('fr-FR')}. Les édulcorants ne changent pas la note.
        </p>
        {howLink}
      </details>
    </section>
  );
};
