# Lot 1 — Profil immersif, prévisualisation locale

Travail sur `codex/profil-immersif-lot1`, code `01aac87`. **Publication GitHub Pages autorisée par le propriétaire le 22 décembre 2026 pour les essais sur iPhone.** Les [Lot 2](Quetes-Experiences-Lot2.md), [Lot 3](Souvenirs-Lot3.md) et [Lot 4](Progression-Lot4.md) ont ensuite été autorisés en local, puis leur publication pour les essais iPhone. Les lots 5 et 6 ne sont pas commencés. Voir [Publication](Publication.md).

## Organisation visuelle

Le Profil devient l’entrée de l’application. Un en-tête court et une loupe précèdent la scène. L’avatar existant est affiché en entier avec `object-fit: contain`, sans retouche du visage. Le nom, le niveau, la barre, le total XP et la distance au prochain niveau sont intégrés dans la scène. La scène représente environ trois quarts de l’écran disponible, avec adaptation aux safe areas. Les bannières de sauvegarde et de mise à jour restent prioritaires et peuvent nécessiter du défilement.

Trois boutons ouvrent des panneaux : **Tampons**, **Statistiques**, **Évolutions**. Les neuf tampons gardent leurs conditions exactes. Seuls Tourisgnouf et les choix d’avatars effectivement obtenus apparaissent dans l’album. Le comportement actif existant est conservé : après baisse de niveau, l’avatar acquis du palier correspondant est affiché, sans supprimer les évolutions historiques.

Cinq décors vectoriels originaux partagent une même palette et des éléments communs : arrivée à Séoul, marché, supérette, palais et rue. Ils suivent la branche de l’avatar actif. À partir du palier 21, des jardins et lanternes enrichissent le décor. Jour de 7 h à 19 h à **Asia/Seoul**, nuit autrement ; aucune géolocalisation et aucun mode sombre de l’application. Les lieux nommés sont des décors thématiques, pas une position du téléphone.

La respiration déplace légèrement le personnage entier, sans changement d’échelle ni déformation. Trois réactions brèves alternent au toucher ; une variation survient occasionnellement. Animations et minuterie de comportement sont suspendues sous l’album ou lorsque le document est masqué, et démontées en quittant le Profil. La réduction des animations les désactive. L’horloge ne tourne pas lorsque le document est masqué.

## Ergonomie et périmètre

- Cinq onglets toujours nommés ; navigation visuellement légère, cibles d’au moins 44 px.
- Recherche globale en panneau avec une petite loupe ; fermeture par bouton, fond ou Échap, focus contenu et rendu au bouton d’origine, y compris sous WebKit.
- Panneaux ajustés au viewport visuel lorsque le clavier réduit l’espace disponible.
- Défilement conservé par écran pendant la session. Filtres Quêtes déjà persistants entre onglets ; la vue et les filtres Souvenirs sont désormais conservés en gardant cet écran monté après sa première consultation. Pas de rendu initial de tout le Journal à l’ouverture du Profil.
- Détails de stockage, contrôle du catalogue et nettoyage technique regroupés dans **Réglages avancés**. Sauvegardes, récupération et corbeilles restent accessibles ; l’alerte de stockage limité reste visible hors de ce repli.
- Retrait des composants, manifeste, 21 PNG dédiés, instructions et tests du module d’icônes iPhone. Les trois icônes PWA principales, le manifeste d’installation et les 21 avatars WebP sont conservés.

Les filtres en panneaux des autres écrans, menus contextuels des souvenirs, confirmations métier intégrées et compactage des quêtes sont prévus dans leurs lots respectifs. Aucun changement de catalogue, difficulté, répétition, bonus, seuil, influence ou règle de tampon. Aucun changement du schéma 5, de Dexie, des exports, du nom de base, de l’origine ou du chemin PWA. Aucune migration nécessaire pour cette présentation.

Le POC et `docs/Google-Maps-Integration.md` préexistants restent indépendants et non commités. Aucun export Google ou appel Places déclenché. Aucun changement de l’automatisation du deuxième export prévue le 22 décembre 2026 à 13 h 39, heure de Paris.

## Fichiers

- `immersive-profile.tsx`, `avatar-room.tsx`, `profile.tsx` : scène, albums, statistiques.
- `profile-config.ts` : fuseau, bornes jour/nuit, fréquence des comportements, prestige et intitulés des scènes.
- `profile-scene.tsx` : banque de décors vectoriels remplaçable sans toucher à la progression ni aux avatars.
- `profile.css` : matières, dimensions du profil, contrôles compacts et panneaux.
- `bottom-sheet.tsx`, `global-search.tsx` : modal accessible réutilisable et recherche.
- `main.tsx`, `navigation.tsx`, `settings.tsx` : assemblage, mémoire de navigation, réglages techniques.

## Validation

Avant modification : **42 tests métier**, **52 parcours Chromium/WebKit**, TypeScript et build réussis.

Après retrait des tests d’icônes et ajout de ceux du Profil : **40 tests métier**, **54 parcours Chromium/WebKit**, TypeScript et build réussis. Les parcours existants de sauvegarde, restauration, migration, corbeille, rétrogradation, photos, mise à jour et redémarrage hors connexion sont conservés. Les tests qui supposaient Quêtes à l’ouverture naviguent maintenant explicitement vers cet onglet.

Nouveaux contrôles : Profil initial, 320 × 568 / 375 × 812 / 390 × 844 / 430 × 932 sans défilement en l’absence de bannière, cibles tactiles, scène jour/nuit avec navigateur réglé sur New York, bornes horaires de Séoul, albums sans écriture de données, futurs avatars cachés, focus/Échap, pause des animations, réduction des mouvements et maintien de la vue/défilement. Le viewport clavier est simulé ; il ne valide pas un clavier iOS physique.

Commandes : `node --test tests/*.mjs`, `node node_modules/typescript/bin/tsc`, `node node_modules/vite/bin/vite.js build`, `node precache.mjs`, `node node_modules/@playwright/test/cli.js test --workers=2`. Les binaires directs utilisent les dépendances verrouillées du projet, la CLI npm n’étant pas sur le PATH.

L’avertissement antérieur de taille du bundle Vite subsiste (environ 819 ko minifiés). Pas de nouvel asset distant ni de dépendance ajoutée. Les captures WebKit sont des écrans mobiles émulés, sans données personnelles ; **aucun iPhone physique testé**. À valider : rendu réel installé, safe areas, clavier et ressenti des animations sur l’appareil.

## Essai

Ouvrir [la version locale](http://127.0.0.1:4173/), à la même adresse que précédemment. Si une ancienne version est en cache, enregistrer la saisie et utiliser **Mettre à jour** quand le bouton apparaît. Ne pas supprimer les données du site. La version de développement est aussi accessible sur le port 4175, mais son stockage est distinct.

Tester le personnage, les trois panneaux et les cinq onglets. Les lots suivants ont depuis été autorisés en local ; leurs rapports décrivent les changements disponibles pour validation.
