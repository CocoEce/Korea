# Lot 3 — Souvenirs, prévisualisation locale

Branche `codex/souvenirs-lot3`, commit `833912a`, issue du Lot 2 local. **Aucun push ni publication de ce lot.** Le propriétaire a ensuite autorisé le [Lot 4](Progression-Lot4.md) en local. La publication reste soumise à sa validation. Le site GitHub Pages reste sur la livraison précédemment autorisée du Lot 1.

## Journal et consultation

Le Journal s’organise par mois, du plus récent au plus ancien. Dans chaque mois, les réalisations d’une même quête sont regroupées ; une quête vécue sur plusieurs mois apparaît dans chacun de ces mois. Les groupes répétés se déplient pour consulter chaque visite datée. Les identifiants, notes, descriptions, photos, ordinaux et XP de chaque visite restent distincts.

Deux modes sont disponibles : **photo**, par défaut, et **compact**. Le choix est conservé sur cet appareil dans une préférence de présentation limitée au chemin de l’application. Si le navigateur refuse ce stockage, le choix reste utilisable pendant la session. Cette préférence ne fait pas partie des ZIP et ne change pas les données du voyage. Les groupes ouverts, la vue sélectionnée, les tris, les filtres et les positions de défilement restent mémorisés entre les écrans pendant la session.

La date ou la photo d’un souvenir ouvre sa consultation individuelle, avec récit intégral et photos. Les aperçus du Journal peuvent abréger le récit pour alléger la liste, sans modifier son contenu enregistré.

Les actions **Modifier**, **Voir la quête** et **Supprimer** passent dans le menu ⋯ de chaque visite. Le cœur et **Revivre** restent directement accessibles. La suppression se confirme dans le panneau et utilise la corbeille existante ; ses photos restent récupérables et le recalcul XP existant s’applique. Annuler ne modifie pas le voyage. Le focus est contenu dans les panneaux, rendu à la commande d’origine ou au titre après suppression de cette commande.

## Filtres et tris

Un panneau regroupe recherche, catégorie, ville/lieu, date, tag et coups de cœur. La recherche et le lieu incluent désormais **la ville de la quête**, en plus du lieu libre de la visite, sans distinction d’accents. Les mêmes visites filtrées alimentent Journal, Top, Galerie, comparateur et tier lists. Les filtres actifs restent visibles et effaçables.

Le cœur de la barre d’outils permet de consulter les coups de cœur de toutes les catégories : son activation remet la catégorie sur Toutes. Les autres filtres déjà choisis restent appliqués et signalés. Les cœurs gardent leur portée historique par quête, partagée entre ses réalisations, sans changer les envies.

Tris du Journal et de la Galerie :

- **Date** : mois chronologiques, puis réalisations récentes.
- **Note** : groupes par moyenne des notes affichées, zéro compris ; groupes sans note après les groupes notés. La Galerie trie les visites par leur note individuelle.
- **Catégorie** : sections par catégorie, puis dates récentes.

La moyenne d’un groupe mensuel concerne ses expériences dans ce groupe. Le **Top** reste classé par moyenne de toutes les notes des expériences correspondant aux filtres, jamais par la seule meilleure réalisation. Sans filtre, cela reprend toutes les réalisations de chaque quête. Les absences de note sont exclues ; zéro est une vraie note. Une mention précise la portée lorsque des filtres sont actifs.

## Photos, comparateur et classements

Le Top présente des cartes avec grande couverture, moyenne et nombre de notes. Le comparateur garde deux sélections distinctes, privilégie la couverture choisie puis une photo d’expérience, affiche moyenne et comptages, et replie l’historique détaillé de chaque côté. Les sélections invalidées par un filtre ou une suppression sont remplacées par une sélection disponible, sans créer de données.

La Galerie conserve sa consultation individuelle et sa navigation manuelle précédent/suivant. La photo ouverte est suivie par identifiant, afin qu’un changement d’ordre ne pointe pas vers un autre fichier. Les URL Blob sont libérées à la fermeture. Aucun diaporama automatique ni carte de partage de souvenir n’est ajouté.

Les cinq tier lists par catégorie et les listes personnelles restent conservées. La photo tient compte de la couverture personnelle. Toucher une découverte ouvre le panneau des rangs, avec boutons de rang et de réordre accessibles sans glisser. Le focus revient à la découverte, même lorsqu’elle a changé de ligne.

Seule la **poignée** capture le déplacement tactile ; le reste de la carte laisse le défilement vertical disponible. La carte n’est plus elle-même draggable. Le glisser-déposer classique reste attaché à la poignée et les boutons restent une alternative. La gestuelle iPhone physique reste à confirmer.

Une modification dans un classement filtré est fusionnée avec son état complet : les rangs et éléments masqués ne sont pas supprimés, y compris les éléments conservés pour une restauration. L’export PNG existant est maintenu. Avec un filtre actif, l’image reprend les découvertes effectivement affichées ; cette portée est indiquée. Sans filtre, l’export retrouve le classement complet visible.

## Architecture et conservation

- `memory-view.ts` : filtres, regroupements, moyennes, tris et fusion des projections de tier list, sans écritures.
- `memory-journal.tsx`, `memory-preferences.ts` : présentation du Journal et préférence de mode.
- `memories.tsx`, `comparator.tsx`, `tiers.tsx` : assemblage, consultation, menus et classements.
- `memories.css` : styles d’album dans la palette actuelle.
- `bottom-sheet.tsx` : cible facultative de retour du focus après déplacement d’un élément.
- `main.tsx` : styles et focus des boutons photo ; règles métier inchangées.

Aucun changement du schéma, des magasins Dexie, des archives, de l’origine, du chemin ou du scope. Aucune migration nécessaire pour cette présentation. Ni le catalogue utilisateur, ni les bonus, coefficients, seuils, règles des tampons ou choix d’avatars ne sont modifiés. Les sauvegardes, corbeilles, photos et historiques utilisent les modules existants.

Le POC Google Maps et ses documents préexistants restent indépendants et exclus des commits de ce lot. Aucun export Google ou appel Places n’est déclenché. Aucun service distant, secret, nouvelle dépendance ou publication.

## Validation et essai

Base : 45 tests métier et 64 parcours Chromium/WebKit validés au Lot 2, avec nouvelle exécution des 45 tests métier avant modification. Le Lot 3 ajoute cinq tests métier et dix parcours navigateur. **50 tests métier et 74 parcours Chromium/WebKit**, TypeScript et build sont vérifiés pour cette livraison.

Les nouveaux contrôles couvrent les mois et répétitions, le mode conservé après rechargement, la consultation de chaque visite, l’absence d’écriture lors des changements de présentation, la ville de quête, les filtres communs, zéro et moyennes, l’annulation de suppression, la corbeille/restauration, les rangs masqués et le retour du focus. Les anciens parcours d’import, export PNG/ZIP, photos, fusion, mise à jour et mode hors connexion sont conservés ; les menus et confirmations suivent les nouvelles commandes. Le geste tactile Chromium existant est maintenu.

Un premier passage complet a signalé un échec WebKit sur les coups de cœur, non reproduit lors de trois reprises isolées. Le scénario vérifie maintenant le cœur affiché et sa persistance avant de créer l’expérience suivante. La dernière exécution complète passe sans échec (74/74) ; cela ne remplace pas la recette tactile sur appareil.

Commandes : `node --test tests/*.mjs`, `node node_modules/typescript/bin/tsc`, `node node_modules/vite/bin/vite.js build`, `node precache.mjs`, `node node_modules/@playwright/test/cli.js test --workers=2`. L’avertissement antérieur de taille du bundle subsiste (environ 839 ko minifiés).

L’application est servie sur [la même adresse locale](http://127.0.0.1:4173/). Enregistrer une éventuelle saisie puis utiliser **Mettre à jour** quand le cache est prêt. Ne pas changer d’origine ni effacer les données pour charger cette version.

Captures WebKit avec données fictives, sans données personnelles. Tests de petits écrans et parcours Chromium/WebKit ne constituent pas une recette sur iPhone physique. Restent à valider sur appareil : confort du défilement et de la poignée, ouverture des panneaux, photos privées et reprise en PWA. Les gros volumes restent dans le Lot 6.
