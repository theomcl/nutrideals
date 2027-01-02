# Refonte de NutriDeals : audit et direction

Mesures du 02/01/2027 sur le site en ligne (390 puis 1 440 px) et sur `/api/products` : 49 whey, 6 marques, 407 offres. « €/kg prot. » = prix du kilo de protéines. « Fiche » = panneau qui s'ouvre au toucher d'une whey.

## A. Verdict

1. **L'interface mène près du prix le plus bas, sans dire à quoi il correspond.** La première whey de la liste coûte 2,4 % de plus par kilo de protéines que la moins chère, mais elle est notée 29/100 (créatine, collagène et protéines de lait ajoutés).
2. **L'acheteur ne peut pas comprendre pourquoi une offre est bonne** : sur téléphone, le prix des protéines et la raison de la note ne sont que dans la fiche.
3. **Trois informations trompent ou manquent** : des prix de 5 jours annoncés comme quotidiens, des prix barrés sans verdict, des frais de port jamais évoqués.
4. **La base technique est saine** (0 erreur axe, Lighthouse 89 à 99) : il faut refondre l'organisation, pas changer d'outils.
5. **Recommandation : direction 1, « le classement expliqué »**, avec une vraie page par whey.

## B. Constats

Quatre tâches, tirées des citations en annexe : **T1** payer ses protéines le moins cher ; **T2** savoir si une promo est vraie ; **T3** connaître le total à payer ; **T4** trouver une composition et un goût qui conviennent. Gravité de Nielsen : 0 (aucune) à 4 (bloquant). Effort : S (petit), M (moyen).

| # | Constat et preuve | Effet sur l'acheteur | Correctif | Grav. / eff. |
|---|---|---|---|---|
| 1 | **Le tri par défaut porte sur le kilo de poudre** ([page.tsx:33](frontend/src/app/page.tsx#L33)) et le prix des protéines est masqué sur téléphone ([ProductList.tsx:87](frontend/src/components/ProductList.tsx#L87)). 44 whey sur 47 changent de rang, jusqu'à 18 places. | T1 : deux whey Nutrimuscle à 57 €/kg coûtent 227 et 70 €/kg prot. Il faut ouvrir 16 fiches pour trancher. | Trier et afficher en €/kg prot. | 4 / S |
| 2 | **« Prix relevés chaque jour » est faux pour 20 whey sur 49** ([Header.tsx:12](frontend/src/components/Header.tsx#L12)) : Prozis date du 28/12 et occupe 5 des 10 premières places. Aucune date dans la liste. | T1, T3 : il choisit sur un prix peut-être périmé. | Dater chaque prix, signaler ceux de plus de 24 h | 3 / S |
| 3 | **La raison de la note est absente de la liste** : « Faible, 29/100 » sans explication ([ProductList.tsx:62](frontend/src/components/ProductList.tsx#L62)). Dans la fiche, elle est à 465 px du haut. | T1, T4 : il prend la moins chère sans voir les ajouts. | Une raison en clair par ligne, en tête de fiche | 3 / S |
| 4 | **Les promos sont invisibles dans la liste** : 21 prix barrés, visibles seulement dans les fiches, et 21 verdicts « trop tôt pour juger ». | T2 : jusqu'à 49 fiches à ouvrir, sans réponse au bout. | Verdict dans la liste vers le 20/01 (25 jours de relevés) ; avant, « non vérifié » | 3 / M |
| 5 | **Les frais de port ne sont ni relevés ni signalés.** Les seuils lus chez 4 marques vont de 49 à 100 € ; 13 de leurs 22 offres affichées sont en dessous. | T3 : le prix affiché n'est pas le prix payé. | Afficher le seuil par marque, ou « port non relevé » | 3 / M |
| 6 | **Aucune URL** : la fiche, le tri et les filtres vivent dans `useState` ([page.tsx:29-36](frontend/src/app/page.tsx#L29-L36)). Le HTML servi ne contient aucun « € ». | Toutes : le bouton Retour quitte le site, recharger efface la recherche, une whey ne se partage pas. | Une page par whey, filtres dans l'URL, rendu serveur | 3 / M |
| 7 | **La fiche ne dit pas ce que le prix couvre.** Formats sans prix ([ProductSheet.tsx:91-106](frontend/src/components/ProductSheet.tsx#L91-L106)) : écart médian de 25 %, 71 % au plus. Dans 8 familles, il ne vaut que pour certains goûts. « Voir l'offre » reste vert en rupture. | T3, T4 : Isoclear à 44,18 € ne vaut que pour 1 goût, non nommé ; un autre pot de 0,9 kg coûte 58,90 €. | Prix par format, goûts concernés nommés, bouton neutre en rupture | 2 / S |
| 8 | **La recherche écarte sans prévenir** ([page.tsx:72-75](frontend/src/app/page.tsx#L72-L75)) : « vanille » donne 14 whey, « vanilla » 5, « prozis real » 0. 23 whey aux goûts inconnus disparaissent. | T4 : il croit que la whey n'existe pas. | Chercher mot par mot, avec synonymes ; écrire « 23 whey aux goûts non relevés » | 2 / S |
| 9 | **Le vert sert à tout** : prix, bouton, sélection, barres de note (même faibles), courbe. 45 tailles de texte déclarées sur 55 font 12 ou 14 px. Les pots noirs se perdent sur le fond. | Toutes : rien ne ressort, une mauvaise note paraît positive. | Un rôle par couleur, 4 tailles, vignette claire | 2 / S |
| 10 | **Confort tactile et visuel** : 19 cibles sur 20 sous 44 px dans la fiche, bordures à 1,72:1, animation de chargement malgré le mouvement réduit, 12 tabulations avant la première whey, 1,65 Mo d'images. | Toutes : touches ratées, attente en 4G. | Cibles de 44 px, lien d'évitement, images redimensionnées | 2 / S |

**Offre trouvée et meilleure offre**

| Parcours à 390 px | Offre trouvée | Meilleure offre calculée | Gestes |
|---|---|---|---|
| T1, tri par défaut | Whey Protein Fusion, 47,60 €/kg prot., 29/100 | Xtreme Whey, 46,47 €, 53/100 (prix du 28/12) | 1, ou ≈ 32 pour être sûr |
| T1, « Qualité / prix » | Basic Whey, 47,23 €, 60/100 | à 1,6 % du prix le plus bas | 2 |
| T2 ; T3 | aucune réponse ; prix sans port | historique trop court ; port inconnu | 49 fiches ; impossible |
| T4, sans édulcorant | la bonne, parmi 2 résultats | la même | 1 |

## C. Ce qui marche et doit rester

- Le regroupement des formats et goûts d'une même whey, et le prix au kilo (à côté du prix des protéines).
- Le tri « Qualité / prix » et le filtre « Sans édulcorant » : bonne réponse en 1 ou 2 gestes.
- L'honnêteté : « trop tôt pour juger », « non noté », méthode de note publique et découpée en trois parts.
- L'accessibilité : 0 erreur axe, focus visible et rendu à la fermeture, courbe lisible au clavier et en texte. La rapidité (liste visible en 0,6 s), l'absence de compte et de traceur, le thème sombre (aucun constat ne justifie d'en changer).

## D. Trois directions

**1. Le classement expliqué (recommandée).** Une liste triée par prix des protéines. Chaque ligne dit pourquoi. La fiche devient une page.

```
┌──────────────────────────────────┐  ┌──────────────────────────────────┐
│ NutriDeals            [Chercher] │  │ ‹ Liste                [Partager]│
│ 49 whey, 6 marques, rien de payé │  │ [pot]  ESN                       │
│ Tri : prix des protéines       ▾ │  │        Basic Whey                │
│ [Sans édulcorant] [80 %+] [ESN]  │  │ 47,23 € le kilo de protéines     │
├──────────────────────────────────┤  │ 2ᵉ sur 47, à 1,6 % du 1ᵉʳ        │
│ 1 [pot] Xtreme Whey · Prozis     │  │ 69,90 € les 2 kg, port non relevé│
│   46,47 € /kg de protéines       │  │ [      Voir l'offre chez ESN    ]│
│   62,39 € les 1,8 kg             │  ├──────────────────────────────────┤
│   53 Bon · rien d'ajouté         │  │ 60 Bon : rien d'ajouté, analyses │
│   ! Prix du 28/12                │  │ publiées, 74 % de protéines      │
├──────────────────────────────────┤  ├──────────────────────────────────┤
│ 2 [pot] Basic Whey · ESN         │  │ (•) 2 kg   69,90 €   47,23 €/kg p│
│   47,23 € /kg de protéines       │  │ ( ) 1 kg   37,90 €   51,22 €/kg p│
│   69,90 € les 2 kg · 60 Bon      │  ├──────────────────────────────────┤
│   Rien d'ajouté · 74 % de prot.  │  │ Promo · Goûts · Historique       │
└──────────────────────────────────┘  └──────────────────────────────────┘
```

**2. Le conseiller.** Trois questions, puis une réponse et deux alternatives. La liste complète passe au second plan.

```
┌──────────────────────────────────┐  ┌──────────────────────────────────┐
│ Trouver ma whey            (2/3) │  │ ‹ Mes réponses                   │
│ Édulcorants ?                    │  │ NOTRE RÉPONSE                    │
│ [ Peu importe                  ] │  │ [pot] Basic Whey · ESN           │
│ [ Sans édulcorant              ] │  │ 69,90 € les 2 kg                 │
│                                  │  │ Parce que : 2ᵉ prix des protéines│
│ 49 whey possibles                │  │ et rien d'ajouté  [Voir l'offre] │
│                                  │  │ Moins cher : Xtreme Whey       › │
│ Voir toute la liste ›            │  │ Mieux noté : Real Whey Isolate › │
└──────────────────────────────────┘  └──────────────────────────────────┘
```

**3. Le face-à-face.** La liste sert à choisir 2 à 4 whey. La décision se prend dans un tableau ; la fiche est une colonne (* : le meilleur).

```
┌──────────────────────────────────┐  ┌──────────────────────────────────┐
│ Choisis 2 à 4 whey               │  │ ‹ Liste    Comparer 2 whey       │
│ [x] Whey Shake          38,90 €  │  │            Whey Shake  Pure Nat. │
│ [x] Pure Whey Natural   44,95 €  │  │ €/kg prot.   63,05      56,19 *  │
│ [ ] Basic Whey          34,95 €  │  │ €/kg         38,90 *    44,95    │
│ [ ] Xtreme Whey         34,39 €  │  │ Note         24         54 *     │
│                                  │  │ Ajouts       4          aucun *  │
│ [      Comparer (2)             ]│  │ [Voir]       [Voir]              │
└──────────────────────────────────┘  └──────────────────────────────────┘
```

| Gestes estimés, non testés | Site actuel | 1. Classement | 2. Conseiller | 3. Face-à-face |
|---|---|---|---|---|
| T1 : moins cher, avec la raison | 32 | 0 à 1 | 4 | 3 à 5 |
| T2 : vraie promo, après le 20/01 | 49 fiches | 1 (filtre) | non prévu | 3 à 5 |
| T3 : total à payer | impossible | 1 | 4 | 3 à 5 |
| T4 : sans édulcorant | 1 | 1 | 2 | 1, puis sélection |
| Constats traités d'office | | 1, 2, 3, 4, 6, 7 | 1, 3, 6 | 1, 3, 6, 7 |
| Coût et risque | | moyen ; lignes plus hautes | élevé ; paraître orienté en cas d'affiliation | moyen ; suppose de savoir quoi comparer |

**Pourquoi la 1 :** les acheteurs cités arrivent avec un prix au kilo en tête et le discutent. Elle répond dès la liste, avec les données présentes. **Ce qu'elle sacrifie :** le débutant n'est pas guidé, deux whey ne se voient pas côte à côte, et un écran montre environ 3 lignes au lieu de 5.

## E. Direction 1 en détail

**Navigation et URL** (constats 2, 6, 8)
- `/` : liste. Paramètres : `?tri=&marque=&q=&sans-edulcorant=1&proteines=80`.
- `/whey/[marque-nom]?format=2` : une vraie page, pas une fenêtre. Retour ramène à la liste filtrée.
- `/notation` et `/mentions-legales` restent ; `/fonctionnement` s'ajoute (voir les mentions plus bas).
- Rendu serveur avec le `lib/db.ts` existant. **Aucune nouvelle dépendance.**

**Hiérarchie**
- *Ligne de liste* : nom et marque ; €/kg prot. (1) ; prix et format (7) ; note et raison (3) ; puis, seulement s'il y a lieu, prix ancien (2) ou verdict promo (4). La raison vient d'une règle fixe : d'abord un ajout, sinon « rien d'ajouté » et le taux de protéines.
- *Page whey* : prix des protéines et rang ; total et port (5) ; bouton ; raison de la note (3) ; formats avec prix (7) ; promo et courbe (4) ; goûts, avec ceux que le prix couvre (7).
- Une whey en rupture ou sans taux de protéines passe en fin de liste, avec la raison écrite. La règle des formats de plus de 4 kg passe du pied de page à `/fonctionnement`.

**Tokens** (constats 9, 10)

| Rôle | Couleur | Contraste calculé |
|---|---|---|
| Fond / panneau / relief | `#0B0F17` / `#111827` / `#1F2937` | sans objet |
| Texte, prix, barres de note | `#F3F4F6` | 17,43 / 16,12 / 13,34 |
| Texte secondaire (`#D1D5DB` sur relief) | `#9CA3AF` | 7,55 / 6,99 ; 9,96 sur relief |
| Action, lien, sélection : seul usage du vert | `#34D399` | 9,23 sur panneau ; 9,98 pour le texte `#0B0F17` posé dessus |
| Alerte : prix ancien, promo douteuse | `#FBBF24` | 10,63 sur panneau ; 8,79 sur relief |
| Bord de contrôle (minimum 3) | `#7B8494` | 5,09 / 4,71 / 3,89 |
| Vignette des pots | `#F3F4F6` | sans objet |

Police du système. Tailles 14, 16, 20, 28 px (le 12 disparaît). Espacements 4, 8, 12, 16, 24, 32 px. Rayons 8 px (contrôles) et 16 px (cartes). Cibles de 44 px au moins. Une alerte porte toujours un mot, jamais la couleur seule.

**Composants**

| Composant | Décision | États à prévoir |
|---|---|---|
| `ProductList` | modifier (1, 2, 3, 4) | normal, prix ancien, rupture, non noté, sans taux de protéines |
| `ProductSheet` | supprimer, remplacé par la page whey (6, 7) | normal, rupture, format absent, whey retirée (404 avec retour à la liste) |
| `PriceHistory` | garder, courbe en couleur neutre (9) | trop tôt, vraie promo, prix gonflé, jamais vendu à ce prix |
| `QualitySection` ; `Header` | modifier : raison d'abord, barres neutres (3, 9) ; date réelle, lien d'évitement (2, 10) | notée, non notée ; à jour, relevé ancien |
| Barre de filtres | créer, sortie de `page.tsx` (6, 8) | vide, active, aucun résultat avec le filtre à retirer, goûts non relevés |
| Choix du format ; ligne « total et port » | créer (7 ; 5) | choisi, disponible, rupture ; port offert, à ajouter, non relevé |
| Squelette animé | supprimer : la liste arrive dans le HTML (6, 10) | erreur de lecture avec « Réessayer » |

**Animations** (constat 10) : changement de couleur d'un bouton ou filtre en 120 ms, pour confirmer le geste ; fondu de 180 ms entre liste et page, pour situer l'acheteur. En mouvement réduit, les deux sont immédiats. Rien d'autre : ni apparition au défilement, ni compteur de prix.

**Références** : [idealo](https://www.idealo.fr/prechcat.html?q=whey+protein) pour comparer (reprendre le nombre de résultats par filtre et le taux de protéines dans la ligne ; éviter le prix au kilo de poudre, parfois absent, et le port non inclus). [Yuka](https://help.yuka.io/l/fr/article/ijzgfvi1jq-notation-produits-alimentaires) pour expliquer une note (reprendre les parts chiffrées et la règle de plafond lisible ; éviter la méthode loin du produit). [CamelCamelCamel](https://camelcamelcamel.com/product/B000QSNYGI) pour prouver une promo (reprendre le plus bas, le plus haut datés et le prix moyen ; éviter les extrêmes anciens qui faussent la lecture).

**Mentions à afficher** (Code de la consommation, [Bercy](https://www.economie.gouv.fr/particuliers/comparateurs-ligne-obligations-information) et [INC](https://www.inc-conso.fr/content/1er-juillet-2016-plus-de-transparence-sur-les-sites-comparateurs)). Ces règles visent l'opérateur professionnel : leur application au site actuel est incertaine, probable avec l'affiliation, et à faire confirmer.
- *Avant les résultats* (D. 111-12) : critère de tri défini, liste exhaustive ou non, nombre de marques, référencement payé ou non.
- *Près de chaque offre* (D. 111-13) : caractéristiques essentielles, prix total avec livraison ou, à défaut, base de calcul du prix annoncé, garanties commerciales.
- *Depuis toutes les pages* (D. 111-11) : `/fonctionnement`, avec classement, rémunération, composition du prix, mise à jour.
- *Si un classement est payé* (D. 111-14) : le mot « Annonce ». À éviter ici : l'affiliation ne doit jamais changer l'ordre.

## F. Plan de réalisation

L'étape 1 ne dépend pas de la direction choisie.

| Étape | Contenu | Finie quand | Constats |
|---|---|---|---|
| 1. Liste juste | tri et prix par protéines, raison, date, phrase de tri, recherche corrigée | les 10 premières whey sont celles du calcul ; aucun prix ancien sans date | 1, 2, 3, 8 |
| 2. Pages et URL | rendu serveur, page whey, filtres dans l'URL, formats avec prix, goûts couverts | Retour garde les filtres ; les prix sont dans le HTML | 6, 7 |
| 3. Total à payer | seuil de port par marque, relevé à la main et daté | chaque offre affiche un port ou « non relevé » | 5 |
| 4. Style et confort | tokens, cibles, images, mouvement réduit | axe 0, cibles ≥ 44 px, images sous 300 Ko | 9, 10 |
| 5. Promos en liste | verdict et filtre « vraies promos », après le 20/01 | chaque verdict se retrouve dans l'historique | 4 |
| 6. Avant affiliation | `/fonctionnement`, mentions légales réécrites, avis juridique | textes en ligne avant le premier lien payé | mentions |

## Preuve extérieure

Rien ici n'a été validé par des acheteurs : c'est un avis fondé sur des mesures, que ce test peut contredire.

**Protocole, 15 minutes par personne.** 5 acheteurs de whey, un par un, sur leur téléphone, sur le site actuel. Lire les consignes telles quelles, sans rien expliquer. Recalculer les bonnes réponses le jour même.

| Minutes | Consigne lue à voix haute | À noter | Prédiction | Confirmé / éliminé |
|---|---|---|---|---|
| 0-2 | « Raconte ton dernier achat de whey. » | critères cités | aucune | |
| 2-6 | « Choisis ici la whey que tu achèterais, à voix haute. » Puis « Pourquoi ? » | whey, gestes, raisons | **Constat 3** : 1 sur 5 au plus cite la composition | ≤ 1 / ≥ 3 |
| 6-8 | « Combien paierais-tu en tout pour la recevoir ? » | montant, port évoqué ou non | **Constat 5** : 4 sur 5 donnent le prix affiché sans parler du port | ≥ 4 / ≤ 2 |
| 8-10 | « Entre Whey Shake et 100% Pure Whey Natural, laquelle donne le plus de protéines pour ton argent ? » | réponse, fiche ouverte ou non | **Constat 1** : 4 sur 5 répondent Whey Shake (faux : 63,05 contre 56,19 €) | ≥ 4 / ≤ 2 |
| 10-12 | « Trouve une whey en promotion. » | temps, fiches ouvertes | **Constat 4** : 4 sur 5 n'en trouvent aucune en 1 minute sans ouvrir de fiche | ≥ 4 / ≤ 2 |
| 12-13 | Sur une whey Prozis : « De quand date ce prix ? » | réponse | **Constat 2** : 4 sur 5 disent aujourd'hui ou hier | ≥ 4 / ≤ 2 |
| 13-15 | « Envoie-moi cette whey. » Puis « Qu'est-ce qui t'a manqué ? » | moyen utilisé, mots exacts | aucune (éclaire le constat 6) | |

Résultat entre les deux seuils : ajouter 3 personnes, puis trancher à la majorité des 8. Le constat 2 ne se teste que si un prix a plus de 24 h : sans nouveau relevé, les offres Prozis disparaissent vers le 05/01.

**Départ et cible**

| Mesure | 02/01/2027 | Cible |
|---|---|---|
| axe : accueil, fiche ouverte, `/notation` | 0 erreur | 0 |
| Lighthouse mobile, accueil (performance ×3 / accessibilité / pratiques / SEO) | 99, 95, 89 / 100 / 96 / 100 | ≥ 95 / 100 / 100 / 100 |
| Décalage de mise en page (CLS) ; poids de l'accueil | 0 à 0,089 ; 1,85 Mo | sous 0,05 ; sous 0,5 Mo |
| Cibles sous 44 px : accueil ; fiche | 11 sur 62 ; 19 sur 20 | 0, hors liens de texte |
| Gestes : T1 (être sûr du moins cher) ; T2 ; T3 ; T4 | environ 32 ; jusqu'à 49 fiches ; impossible ; 1 | 1 au plus ; 1 ; 1 ; 1 |

## Annexe : paroles d'acheteurs

15 citations de 2026, mot pour mot, parfois extraites d'un avis plus long. **Biais :** surtout des chasseurs de promos ; aucune ne parle d'un comparateur. ✓ : retrouvée à un second contrôle ; les sites ont refusé ce contrôle pour les autres.

**T1, payer ses protéines le moins cher** (constats 1, 2, 3) : « Je cherche un bon fournisseur pour acheter ma whey car les prix sont élevés que ce soit chez NM ou nitripure... Vous achetez la vôtre où pour un bon rapport qualité prix ? » ✓ [HardWare.fr](https://forum.hardware.fr/hfr/Discussions/Sports/bodybuilding-nouveau-olympia-sujet_6747_12545.htm) · « Bah du coup c’est pas moins cher, là on est sur 36€ pour 2kg donc 18€ / kg et encore moins cher au format 2,5kg » [Dealabs 1](https://www.dealabs.com/bons-plans/whey-myprotein-2-kg-whey-hydrolysee-gout-neutre-3320753) · « 28 €/kg, soit environ 3,36 € pour 100 g de protéines » ✓ [Dealabs 2](https://dealabs.com/bons-plans/proteine-evopro-hsn-2-kg-isolat-de-lait-caseine-digezyme-5599-eur-28-eurkg-3465549), auteur du bon plan · « Quantité de graisses aberrante ! Evidemment de la whey fromagère à ce prix. On est vraiment sur du bottom tier, ce qui explique le prix. » ✓ [HardWare.fr](https://forum.hardware.fr/hfr/Discussions/Sports/bodybuilding-nouveau-olympia-sujet_6747_12545.htm) · « Il y a moins d'un an, on avait encore du 15€ le kg en promo. » [Dealabs 3](https://www.dealabs.com/bons-plans/whey-a-un-prix-acceptable-enfin-4kg-pour-56-euros-3463912)

**T2, savoir si une promo est vraie** (constat 4) : « Attentino aux faux codes promos MYPROTEIN. » [Dealabs 1](https://www.dealabs.com/bons-plans/whey-myprotein-2-kg-whey-hydrolysee-gout-neutre-3320753) · « C'est le prix sans promo chez HSN » [Dealabs 1](https://www.dealabs.com/bons-plans/whey-myprotein-2-kg-whey-hydrolysee-gout-neutre-3320753) · « il vous est vendu une "REDUCTION" de 10% à la première commande, au moment de payer elle se transforme en bon d'achat » [Trustpilot, avis 1 étoile](https://fr.trustpilot.com/review/www.nutripure.fr?stars=1)

**T3, connaître le total à payer** (constats 5, 7) : « J'ai pris 4 kg (2x le pack) avec le code promo et les frais de livraison offerts à partir de 40€ » [Dealabs 3](https://www.dealabs.com/bons-plans/whey-a-un-prix-acceptable-enfin-4kg-pour-56-euros-3463912) · « Sur une commande de 260 €, j'ai payé 35 € de livraison et on me demande 50 € de taxes en plus » [Trustpilot, avis 1 étoile](https://fr.trustpilot.com/review/www.nutripure.fr?stars=1) · « Plutôt que de payer 5.90 € de frais de port, ajoutez un petit produit à 4-6 € » [Dealabs 2](https://dealabs.com/bons-plans/proteine-evopro-hsn-2-kg-isolat-de-lait-caseine-digezyme-5599-eur-28-eurkg-3465549), auteur du bon plan

**T4, trouver une composition et un goût qui conviennent** (constats 3, 7, 8) : « Pensez à regarder la part de protéines pour chaque goût, en fonction de celui qu'on choisit ça peut différer. » [Dealabs 4](https://www.dealabs.com/bons-plans/proteine-whey-hsn-evowhey-20-2-kg-soit-2396eurkg-3466238) · « Petite question pour ceux qui connaissent, le goût neutre est buvable? » [Dealabs 1](https://www.dealabs.com/bons-plans/whey-myprotein-2-kg-whey-hydrolysee-gout-neutre-3320753) · « j'hésite car présence d'édulcorants notamment » [Dealabs 3](https://www.dealabs.com/bons-plans/whey-a-un-prix-acceptable-enfin-4kg-pour-56-euros-3463912) · « ils font analyser leur prot par une entreprise tierce et le fait que ce soit autant transparents c’est cool. » [Dealabs 4](https://www.dealabs.com/bons-plans/proteine-whey-hsn-evowhey-20-2-kg-soit-2396eurkg-3466238)

## Non vérifié

Légifrance a bloqué l'accès : les articles viennent de Bercy, de l'INC et d'une copie du décret 2017-1434, et leur version en vigueur reste à contrôler. Ports ESN et Prozis non trouvés. Chrome à 390 px seulement : ni vrai téléphone, ni Safari, ni lecteur d'écran. Reddit inaccessible ; idealo mobile, application Yuka et graphique de CamelCamelCamel non vus.
