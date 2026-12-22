# Lot 2 — Quêtes et expériences, prévisualisation locale

Branche `codex/quetes-experiences-lot2`, issue du Lot 1 publié. Le propriétaire a ensuite autorisé le [Lot 3](Souvenirs-Lot3.md) en local, puis la publication des lots 2 à 4 pour les essais iPhone. Voir [Publication](Publication.md).

## Quêtes

Les cinq catégories et leurs identifiants sont conservés dans une ligne horizontale défilante, avec compteurs réalisées / quêtes actives. Les quêtes masquées restent dans ce dénominateur tant qu’elles font partie du carnet. Les listes sont compactes et conservent couvertures privées et illustrations existantes, y compris les emballages Snack. Le bouton + permet de réaliser directement une quête sans ouvrir sa fiche. Les envies utilisent un marque-page.

Le + de l’en-tête propose une quête ou une expérience. Créer une quête demande uniquement un nom et une catégorie ; **Ajout détaillé** permet d’ajuster difficulté, recommandation, ville, lien, tags et coordonnées. La difficulté par défaut reste Classique (20 XP), désormais définie par `GAME.defaultDifficulty`. Elle reste modifiable avant la première réalisation ; une base historique, une réalisation en corbeille ou purgée la verrouille.

Un panneau regroupe recherche, ville, difficulté, tags et tris alphabétique, difficulté croissante, XP décroissants et ajouts récents. Le filtre constitué d’un tag seul peut être effacé. Tri et filtres sont gardés entre onglets pendant la session. Les dates d’ajout des nouvelles quêtes personnelles sont enregistrées ; aucune date historique n’est inventée. Les anciennes quêtes sans date restent après les ajouts datés, dans leur ordre antérieur.

Les brouillons sont regroupés derrière leur compteur. Ils peuvent être repris individuellement et leur suppression se confirme dans le panneau. Une liste dédiée permet de réafficher une quête masquée sans réafficher toutes les autres. Corbeille, tags, recommandations et coups de cœur restent présents. Aucun contenu n’a été ajouté au catalogue utilisateur ou public ; les noms supplémentaires des tests sont des fixtures de navigateurs isolés.

## Expériences

Deux actions photo distinctes : appareil photo arrière (`capture="environment"`) et photothèque multiple. Les photos restent facultatives. Le décodage natif et la réduction JPEG existants sont réutilisés ; aucun convertisseur distant, bibliothèque supplémentaire ou envoi de photo. Lorsqu’une sélection est partiellement illisible, les fichiers valides sont ajoutés et les échecs sont nommés. Les originaux défaillants restent en mémoire le temps de choisir **Réessayer** ou **Continuer sans ces fichiers**. Les actions de validation et de sortie du formulaire sont bloquées jusqu’à cette décision ; une fermeture du navigateur conserve l’avertissement de sortie. Les fichiers illisibles ne sont pas inclus dans le brouillon : la confirmation explicite est donc nécessaire avant de quitter.

Un HEIC/HEIF est accepté si le navigateur arrive à le décoder. Sinon, le formulaire propose de choisir une copie JPEG/PNG depuis Photos. **Aucun vrai fichier HEIC/HEIF provenant de Safari iOS n’a été fourni ici.** Le test automatisé utilise une image PNG valide et un fichier volontairement corrompu portant l’extension `.heic` : il valide la conservation partielle et le message d’échec, pas la compatibilité HEIC d’un iPhone réel.

La note utilise un curseur clavier/tactile de 0 à 20, avec valeur visible et action **Sans note**. Le souvenir initial reste non noté tant qu’on n’agit pas sur le curseur. Une note de zéro est renseignée et donne le bonus prévu. La date reste celle du jour par défaut et peut être modifiée dans les détails.

**Enregistrer en brouillon** sauvegarde puis retourne aux quêtes, sans expérience ni XP nouveaux. **Terminer l’expérience** valide le souvenir. Pour une expérience existante, **Enregistrer les modifications** conserve son identifiant et son ordinal. L’autosauvegarde à 350 ms et les photos des brouillons sont conservées. Les résultats d’écriture ne sont annoncés qu’après persistance ; les erreurs de stockage ne détruisent pas la saisie.

Une sélection photo attend une éventuelle écriture automatique déjà en cours. Elle n’est pas abandonnée par le verrou contre les doubles opérations. L’interface indique le traitement et l’avertissement de sortie reste actif pendant ce traitement. Un test retarde volontairement la transaction d’autosauvegarde puis choisit deux fichiers pour vérifier ce cas. Les anciennes notifications de niveau/XP sont fermées en entrant dans un nouveau formulaire afin de dégager les commandes de saisie.

**Revivre** depuis un souvenir ouvre une nouvelle réalisation distincte, sans recopier artificiellement les bonus de la précédente. Les anciennes visites restent individuellement accessibles.

## XP : règles conservées et aperçu corrigé

`experience-preview.ts` et la validation utilisent le même calcul de base et d’ordinal. Lors d’une édition, le bandeau affiche le **delta signé réel**, puis le total de l’expérience. Son détail donne base, coefficient de répétition et bonus. Exemple vérifié : expérience de 40 XP, ajout d’une photo → **+12 XP**, total **52 XP**. Revalider sans modification → **0 XP** supplémentaire. Retirer cette photo → **−12 XP**. Les montants historiques et verrouillés lors d’une fusion utilisent également leur calcul existant.

Bonus inchangés : photo +30 %, lieu +20 %, note même zéro +20 %, description +10 %, avec arrondi final. Les coefficients restent **100 %, 50 %, 25 %, 10 %, puis 0 %**, dans toutes les catégories. Pour une base de 40 sans bonus : **40, 20, 10, 4, puis 0 XP**. Avec les quatre bonus : **72, 36, 18, 7, puis 0 XP**. Les réalisations suivantes restent enregistrables comme souvenirs. Modifier ces coefficients demanderait une décision séparée ; ce lot ne le fait pas.

Les compteurs immuables, la base figée, les événements XP, les avatars acquis, les seuils et l’influence ne changent pas. Une expérience nouvelle est préparée sur une copie de la saisie plutôt qu’en mutant son brouillon avant l’écriture.

## Conservation et fichiers

Le seul ajout au modèle est `Quest.addedAt`, optionnel, sans valeur fictive par défaut. Les anciens états et ZIP sans ce champ restent valides ; les nouveaux le conservent. Les mises à jour du catalogue préservent cette date locale et la difficulté personnalisée. Pas de changement de version Dexie, de magasin, de nom de base, d’origine, de scope ou de format d’archive ; aucune migration destructive n’est nécessaire.

- `quest-browser.tsx`, `quest-view.ts` : interface, tris, filtres, brouillons et masquage.
- `experience-form.tsx`, `experience-photos.tsx`, `experience-preview.ts` : saisie, décodage, erreurs et aperçu.
- `quests.css` : styles propres à ce lot.
- `main.tsx` : assemblage, écriture des brouillons et validation existante ; ancien JSX de liste extrait.
- `model.ts`, `game-config.ts` : métadonnée optionnelle et difficulté par défaut.
- `memories.tsx` : seule l’action Revivre est ajoutée ; le reste de sa refonte attend le Lot 3.
- `bottom-sheet.tsx` : restitution du scroll et du focus avant affichage de l’écran suivant.

Le POC Google Maps et ses documents préexistants restent indépendants et exclus des commits du Lot 2. Aucun export Google ou appel Places n’est déclenché. L’automatisation du deuxième export reste intacte.

## Vérification et essai

Base du lot : 40 tests métier et 54 parcours navigateur validés lors du Lot 1, avec nouvelle exécution des 40 tests métier avant modification. La nouvelle suite ajoute cinq tests métier et dix parcours Chromium/WebKit : **45 tests métier et 64 parcours navigateur réussis**, ainsi que TypeScript et la compilation. L’avertissement antérieur de taille du bundle subsiste (environ 829 ko minifiés).

Les scénarios couvrent le delta XP et son rejeu, la répétition, les bases historiques, le tri sans dates inventées, les anciens états, l’ajout minimal, le tag seul, la restauration individuelle, le brouillon après rechargement et la sélection photo partiellement illisible. Les tests existants de sauvegarde, restauration, mise à jour, profils, avatars, corbeilles et carte restent conservés.

Commandes : `node --test tests/*.mjs`, `node node_modules/typescript/bin/tsc`, `node node_modules/vite/bin/vite.js build`, `node precache.mjs`, `node node_modules/@playwright/test/cli.js test --workers=2`. Après une reconstruction, redémarrer `local.mjs`, qui mémorise la liste des fichiers compilés, puis activer la nouvelle version par **Mettre à jour**.

Essai : [version locale](http://127.0.0.1:4173/), en conservant la même adresse et le même navigateur. Captures issues de vues mobiles WebKit avec données fictives. Aucun test sur iPhone physique : appareil photo, photothèque HEIC, clavier réel, safe areas et reprise après fermeture iOS restent à confirmer. Aucun engagement sur les milliers de médias du Lot 6.
