# Consolidation du MVP

> Document du lot antérieur. L’état actuel et les règles plus récentes sont décrits dans [Consolidation](Consolidation.md) et [Validation](Validation.md).

## Architecture et changements

- React, TypeScript, Vite et Tailwind. Les écrans et le formulaire restent dans src/main.tsx. Les 25 fiches de démonstration et la direction artistique sont conservées. Les champs ont une taille de texte adaptée au mobile et les commandes tactiles ont été agrandies. Une confirmation protège la sortie du formulaire. Une fermeture forcée peut encore perdre le brouillon.
- src/model.ts valide les données avec Zod. Le journal XP reconstruit les gains anciens dans l’ordre des validations disponibles, indépendamment de la date vécue. Pour les anciennes données, les dates exactes de modifications passées ne sont pas récupérables. Les corrections suivantes enregistrent le différentiel signé par quête et catégorie. Aucun calcul de surnom ou de palier personnalisé dans ce MVP.
- src/store.ts utilise Dexie et IndexedDB. Une révision bloque les écritures depuis une fenêtre obsolète. La restauration remplace les photos et l’état dans une transaction unique après validation. Les nouveaux JPEG sont stockés sous forme de tampons binaires pour contourner une erreur d’écriture des Blob sous WebKit. La lecture accepte aussi les anciens Blob. Les miniatures sont créées à la demande en série.
- Les mises à jour du catalogue sont différées pendant l’édition. L’import conserve le catalogue installé et les fiches historiques. Le service worker généré par precache.mjs attend la prise de contrôle de la page avant affichage du statut prêt.
- Le module ZIP est chargé à la demande. Les sauvegardes Gnouf sans compression sont contrôlées par structure, CRC et décodage. Limites retenues pour les ZIP entrants et sortants de cette version indépendante du stockage local, 512 Mio, 12 000 photos, 6 Mio par image, 12 Mio de JSON. Au-delà, la sauvegarde complète peut être impossible. La mémoire disponible peut bloquer avant ces limites. Pas d’export fractionné. Conserver les originaux et tester régulièrement une restauration sur un profil de navigateur distinct.

## Reproduire les essais

Avec Node 24, depuis gnouf et ports 4173 et 4174 libres

```sh
npm ci
npm test
npm run build
npx playwright install chromium webkit
npm run test:mobile
npx playwright test --browser=webkit
```

En environnement de travail, Chromium a été fourni par la variable CHROME et WebKit par Playwright avec bibliothèques Linux locales. Les dimensions 390 × 844 et 320 × 640 simulent la fenêtre. La coupure réseau et l’annulation de transaction sont simulées. Les photos de test sont les icônes PNG locales converties en JPEG.

## À confirmer avant le départ

Sur iPhone physique avec une origine HTTPS de confiance, vérifier l’installation depuis Safari, la fermeture complète puis la réouverture en mode avion, le clavier français et la date, une sélection HEIC multiple, l’espace faible et le retour après mise en veille. Tester le téléchargement dans Fichiers et réimporter dans un environnement distinct. Comparer les dates, photos et XP. Le serveur local n’est accessible que sur l’ordinateur. Aucune publication.

## Résultats de cette passe

npm ci et npm run build réussis. Huit tests unitaires sur huit. Quatre parcours sur quatre sous Chromium en 7,2 s et sous WebKit en 9,0 s. Vérifications à la racine et sous /gnouf/, incluant ouverture hors ligne, répétition, modification, suppression, note zéro, date manuelle, photos, export et import, ZIP erroné, photo absente, interruption en transaction et mise à jour en cours de saisie. Avertissements Vite de taille de paquet et de directives « use client ». Pas de mesure de capacité maximale sur téléphone.
