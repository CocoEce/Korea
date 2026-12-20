# Évolution du carnet de voyage

> Document du lot antérieur. L’état actuel et les règles plus récentes sont décrits dans [Consolidation](Consolidation.md) et [Validation](Validation.md).

Cette version est destinée aux essais locaux. Aucun déploiement GitHub Pages n’a été effectué.

## Analyse et architecture

Le MVP utilisait déjà React, Dexie, des expériences identifiées, un magasin de photos séparé et un historique de corrections XP. Le changement conserve ces bases, l’avatar, les tampons, les niveaux, le catalogue, les quêtes personnelles et le ZIP. Les risques principaux étaient une attribution rétroactive de points, la perte de photos lors du nettoyage des brouillons et les imports anciens.

L’implémentation suit : évolution du modèle, migration Dexie, formulaires et navigation, vues Souvenirs, tests puis compilation. `src/memories.tsx` contient les quatre vues, les autres composants restent dans `src/main.tsx`.

## Règles des XP

Pour une nouvelle expérience : arrondi Math.round(base × coefficient × (1 + bonus)), une seule fois après le calcul complet. Coefficients : 1 ; 0,5 ; 0,25 ; 0,1 ; 0. Une note 0 est renseignée ; une note absente ne l’est pas.

Le numéro ordinal est attribué au premier enregistrement. Un compteur par quête conserve le plus grand ordinal utilisé. Modifier la date, supprimer un souvenir ou changer une note ne réattribue aucun numéro. Après suppression du deuxième souvenir, les troisième et quatrième gardent leurs coefficients ; la prochaine validation utilise le numéro suivant. L’annulation retire les points de l’expérience supprimée. Les seuils des 30 niveaux restent identiques.

La progression est recalculée depuis les expériences, et non incrémentée lors de chaque clic. L’historique conserve les corrections. Le verrou de formulaire empêche les doubles validations simultanées ; les révisions IndexedDB détectent les modifications dans une autre fenêtre.

## Migration et sauvegardes

La base garde son nom historique, dépendant du chemin de l’application, et ses deux magasins `app` et `images`. La version Dexie 2 transforme l’état dans une transaction sans effacer les images. `format: 1` est conservé et `evolution: 2` identifie les nouvelles règles. Les ZIP anciens sont migrés avec la même fonction idempotente.

Les expériences historiques reçoivent un ordinal selon la date de validation technique `time`, puis l’identifiant en cas d’égalité. Leur date vécue reste intacte. Leur ancien total est réparti en crédits historiques selon les contributions successives de l’ancien calcul. Ces crédits et les champs déjà bonifiés sont mémorisés : le total, les niveaux et les tampons restent identiques à la migration. Les enrichissements ultérieurs de ces expériences ajoutent ou retirent seulement la différence des bonus, pondérée par leur coefficient ordinal. Cette exception historique évite de distribuer les points de répétition rétroactivement. Supprimer une ancienne expérience retire son crédit historique, sans transférer ses points aux autres.

Les favoris non réalisés deviennent les envies. Les favoris réalisés sont retirés. Les photos gardent leurs identifiants. Le ZIP contient l’état, les compteurs, les brouillons, les tier lists et chaque photo référencée une seule fois, même lorsqu’un brouillon de modification la partage avec une expérience. L’import reste une restauration complète avec confirmation. Il ne faut pas restaurer un nouveau ZIP dans une ancienne version de l’application.

Une erreur de migration interrompt la transaction ; elle ne déclenche jamais une remise à zéro. L’origine et le chemin doivent rester ceux de la version actuelle lors d’une publication future. Le dossier fourni ne contenait pas de métadonnées Git. À la demande de commit, il a été rattaché à l’historique de CocoEce/Korea pour enregistrer les changements localement, sans push ni déploiement.

## Brouillons et interactions

La saisie est sauvegardée après 350 ms sans changement, et avant de quitter le formulaire par la navigation de l’application. L’indication « Brouillon enregistré sur cet appareil » confirme l’écriture, photos comprises. Comme toute écriture locale asynchrone, une fermeture forcée pendant ces quelques millisecondes peut perdre le tout dernier changement. Les brouillons ne créent pas d’expérience ni de points. Ils sont accessibles dans Quêtes et supprimables après confirmation. Ils disparaissent lors de la validation.

Une tier list possède sa propre catégorie, son titre et ses éléments. Les rangs sont indépendants des notes et des points. Le sélecteur de rang fonctionne au toucher ; la poignée ↕ permet de déposer entre les rangs par Pointer Events, avec une gestion tactile limitée à la poignée pour préserver le défilement. Le bouton ↑ change l’ordre manuel. Le glisser-déposer natif reste disponible à la souris. Supprimer la dernière expérience d’une quête la retire des tier lists.

La Galerie et le Journal réutilisent les photos existantes. Les miniatures sont chargées progressivement. La Galerie propose précédent/suivant et l’ouverture de l’expérience associée.

Le service worker conserve la stratégie de mise à jour après fermeture des anciennes fenêtres. La page d’accueil est résolue relativement au scope. Le cache des ressources statiques ignore `Vary` pour éviter les échecs hors connexion causés par `Vary: Origin` dans Vite Preview ; aucune donnée utilisateur n’est mise dans ce cache.

## Vérification et essai iPhone

Sur ordinateur : `npm ci`, `npm test`, `npm run build`, puis `node local.mjs`. Ouvrir http://127.0.0.1:4173/ avec le même navigateur. Après reconstruction, redémarrer ce serveur (il mémorise la liste des fichiers) et fermer tous les anciens onglets pour laisser le service worker se mettre à jour. Ne pas effacer les données du site.

Les tests Playwright couvrent la reprise d’un brouillon avec photos hors ligne, deux réalisations et leur moyenne, les envies globales, les tier lists persistantes, la Galerie, les ZIP récents et anciens, une migration réelle IndexedDB v1 avec photo, un ZIP invalide et une mise à jour de service worker conservant les souvenirs. Le sous-chemin `/gnouf/` est testé à 320 px. Les tests de règles couvrent les cinq coefficients, l’arrondi, les bonus, l’ordre stable et la conservation des XP historiques.

Pour l’interface sur un iPhone du même Wi-Fi : lancer `npm run preview -- --host 0.0.0.0`, puis ouvrir l’adresse IP locale de l’ordinateur et le port affiché. `127.0.0.1` désignerait l’iPhone lui-même. Cet accès HTTP permet les essais d’interface, mais l’installation PWA et le mode hors connexion sur iPhone nécessitent une adresse HTTPS de prévisualisation. Ne pas utiliser les données réelles de production pour ces essais : exporter d’abord le ZIP depuis l’app installée, puis importer une copie dans cette origine de test distincte.

Sur l’adresse HTTPS de test, ajouter l’app à l’écran d’accueil, attendre « Mode hors ligne prêt », puis vérifier : brouillon avec photo repris après fermeture ; cinq réalisations ; enrichissement sans doublon ; note zéro ; annulation ; deux tier lists contenant la même quête ; déplacement tactile ; Galerie ; export et restauration. Refaire en mode avion.

Les tests automatisés Chromium en vue mobile ne remplacent pas cette recette sur Safari iOS, notamment pour l’appareil photo, le stockage après fermeture système et les gestes tactiles. Le catalogue et les évolutions du personnage restent hors périmètre. Avant toute future publication à la même URL, conserver une sauvegarde externe et valider sur un vrai iPhone.

## Résultats de cette livraison

- TypeScript : validation sans erreur.
- Règles : 13 tests réussis.
- Playwright Chromium, vues mobiles 390 × 844 et 320 × 640 : 6 parcours réussis (19,8 s).
- Compilation Vite de production et génération du service worker : réussies. Avertissement de taille du bundle principal (> 500 Ko), sans échec de compilation.
- Serveur local : réponse HTTP 200 sur http://127.0.0.1:4173/.
- Safari sur un iPhone physique : à valider manuellement ; aucun appareil iOS n’était connecté à ces tests.

Fichiers sources modifiés : README.md, src/model.ts, src/store.ts, src/main.tsx, src/style.css, tests/rules.mjs, tests/mobile.spec.js, playwright.config.js et worker.js. Nouveaux fichiers : src/memories.tsx, tests/evolution.mjs, tests/sw-update.spec.js et docs/Evolution.md. Le dossier dist a été régénéré pour l’essai local ; il reste ignoré par Git.

## Améliorations ergonomiques des quêtes et tier lists

Les tier lists utilisent maintenant un éditeur intégré, sans `prompt` navigateur : création, titre, catégorie et suppression confirmée dans la page. Un sélecteur permet de passer entre plusieurs listes. Les découvertes sont choisies par cases à cocher avec recherche, puis affichées dans un tableau visuel S à D. Toucher une carte ouvre un panneau de rangs accessible à une main. La poignée propose aussi un déplacement tactile avec mise en évidence de la destination. Avant/Après réordonne uniquement les éléments du même rang, corrigeant l’ancien comportement qui déplaçait parfois un élément par rapport à un autre rang sans effet visible.

La fiche de quête reçoit un en-tête illustré et une action explicite « Réaliser ». Le formulaire met les photos en premier, replie les détails de recommandation et garde les XP de l’expérience et la validation au-dessus de la navigation. Les modifications d’un souvenir portent un libellé distinct. Un message de réussite confirme l’enregistrement. La difficulté d’une nouvelle expérience personnelle ajuste aussi sa base XP dans l’aperçu.

La sauvegarde automatique des brouillons n’inhibe plus les champs : le clavier et le focus restent actifs pendant l’écriture. Les validations et la navigation attendent la fin d’une écriture déjà en cours. Les contrôles de révision et le verrou contre les doubles validations sont conservés. Aucun changement de schéma ni nouvelle migration n’est nécessaire : les listes et souvenirs déjà enregistrés sont réutilisés.

Validation complémentaire : 8 parcours Playwright réussis, dont création de plusieurs tier lists sans dialogue natif, classement et export/import, réorganisation dans un rang, geste tactile simulé via Pointer Events, renommage, suppression sans perte des souvenirs et conservation du focus après sauvegarde automatique. Les 13 tests de règles et TypeScript passent. Safari iOS sur appareil physique reste à vérifier.

Fichier supplémentaire : `src/tiers.tsx` ; mises à jour de `src/main.tsx`, `src/memories.tsx`, `src/style.css` et `tests/mobile.spec.js`. La version de production locale a été régénérée ; aucune publication.
