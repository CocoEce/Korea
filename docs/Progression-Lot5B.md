# Lot 5B — Progression définitive, livraison locale

> Ajustement demandé ensuite : les anciennes envies deviennent des favoris placés en tête de la catégorie, sans onglet séparé. Toutes les évolutions déjà obtenues sont désormais sélectionnables même sous leur ancien niveau requis ; leur choix et leur décor persistent. Cela remplace la restriction de compatibilité décrite dans le rapport initial ci-dessous. Les avatars futurs restent cachés et les XP ne changent pas.

Validation de cet ajustement : 71 tests de logique réussis, TypeScript et build réussis. Sur 102 parcours Chromium/WebKit, 101 réussis au premier passage ; le scénario WebKit d’échec de sauvegarde a échoué sur son affichage temporaire, puis réussi lors de sa réexécution isolée sans modification du code. Les parcours favoris, anciens avatars, rechargement et ZIP sont réussis. Aucun push ni déploiement.

Branche `codex/progression-lot5b`, à partir du Lot 5A `e0441da`. Aucun push, déploiement ou appel Google dans ce lot. La version GitHub Pages reste celle des lots 1 à 4. Le carnet, les photos, les quêtes et les décors existants restent sur l’appareil.

## Règles actives

Configuration unique dans `src/game-config.ts` : 30 niveaux, `round(10000 × ((n - 1) / 29)^1.9)`, niveau maximal 30. Les XP au-delà de 10 000 continuent à s’accumuler. Bases et bonus inchangés. Pour les nouvelles réalisations, toutes catégories : 100 %, 50 %, 25 %, puis 10 % indéfiniment. Le numéro de validation reste immuable, y compris après suppression, restauration ou fusion.

L’état porte `rulesVersion: 2`, le format de données est 6. Chaque réalisation historique est marquée version 1 : ses XP et sa règle de répétition sont conservés, y compris les cinquièmes réalisations à zéro. Un enrichissement de ces dernières reste à zéro. Les nouvelles réalisations, y compris les brouillons non encore validés, utilisent la version 2 ; modifier un ancien souvenir conserve sa version et ses métadonnées de crédit. Un changement de bonus produit uniquement son delta dans l’historique.

## Migration récupérable

La montée IndexedDB de 5 à 6 capture les métadonnées brutes et les références de toutes les photos avant de migrer, dans la même transaction. Une photo manquante ou un échec d’écriture interrompt l’ouverture et annule la transaction ; aucune réinitialisation automatique. Les migrations des anciens formats restent prises en charge.

Le point dédié « Avant les règles de progression 2 » est distinct des trois points ordinaires : jusqu’à quatre points peuvent donc coexister, sans éviction d’un point existant. Ses photos restent protégées tant que ce point existe. Il peut être exporté en ZIP avec les métadonnées originales et ses photos, restauré ou supprimé explicitement depuis les réglages. Le restaurer applique les règles actuelles tout en conservant les XP historiques ; cela ne réinstalle pas l’ancien logiciel. Si trois points ordinaires sont déjà présents, en exporter/libérer un avant une restauration qui doit protéger l’état actuel.

La migration est déterministe et idempotente. Aucun mouvement XP n’est créé pour un simple changement de seuil. Les choix historiques sont conservés ; les choix manquants d’un très ancien format sont reconstruits avec les anciens seuils. Le bilan consultable indique ancien/nouveau niveau, XP, avatars acquis et éventuels paliers en attente. Il reste accessible dans les réglages après lecture. Aucune animation de révélation lors du chargement ou de la restauration ZIP.

Les anciens ZIP sont migrés après validation de leur contenu. L’import conserve le point de l’état remplacé et crée le point dédié à partir du ZIP historique si aucun point dédié n’existe déjà. Le premier point dédié n’est jamais écrasé par un import ultérieur. Conserver aussi les ZIP originaux dans Fichiers : un point local partage le stockage du site et ne remplace pas une copie externe. Ne pas ouvrir les données migrées avec une ancienne version de l’application.

Les fusions futures conservent les ordinaux des réalisations des deux quêtes, leur version et leurs crédits ; le compteur cumulé réserve les prochains numéros. La récupération immédiate d’une ancienne fusion migre aussi son état embarqué avant de le rétablir, pour empêcher l’application des nouveaux coefficients à ses répétitions historiques.

## Influence et avatars

Les réalisations restent la source de l’influence : 70 % récente, 30 % historique. La configuration prévoit 0,05 unité Culture par lieu Google Maps, plafonnée à 10 % des unités de quêtes dans chacune des deux fenêtres, sans plafond des XP globaux. Le moteur ne compte dans cette contribution que les lieux explicitement marqués Google Maps ; le carnet manuel conserve ses XP et n’est pas assimilé à une collection Google. L’intégration réelle et sa migration restent au Lot 5C.

Si des XP géographiques font franchir plusieurs paliers sans influence de quête, le niveau augmente et les paliers restent en attente, sans branche arbitraire. La première réalisation avec une influence positive résout les paliers atteints dans l’ordre ; une réalisation historique à zéro ne les résout pas. Les fenêtres récentes sont réinitialisées entre choix. Un retrait avant résolution retire les paliers qui ne sont plus atteints.

L’album affiche uniquement Tourisgnouf et les avatars déjà acquis. L’action « Utiliser cet avatar » sélectionne un avatar compatible et change le décor associé. Le choix persiste au rechargement et dans les ZIP. Un nouvel avatar débloqué devient actif. En cas de baisse de niveau, l’avatar devenu incompatible est remplacé par le plus haut avatar acquis compatible ; il reste dans l’album avec le niveau requis. Une restauration conserve l’avatar actuellement sélectionné tant qu’il reste compatible, sans déclenchement artificiel d’un déblocage.

## Retrait du simulateur public

L’entrée HTML, son interface et son lien sont retirés de la compilation et du cache PWA. Les outils internes et leurs tests restent dans les sources. La PWA ne renvoie plus l’accueil pour une navigation inconnue ; les URL de l’ancien atelier renvoient 404 en local, en ligne et hors connexion, y compris sous `/Korea/`. Le nettoyage des anciens caches reste effectué à l’activation d’une mise à jour.

L’ancienne URL GitHub Pages n’est pas encore retirée : cela nécessitera la publication autorisée des lots 5A/5B. Aucun contrôle local ne vaut validation du site public mis à jour.

## Validation et limites

Tests automatisés avec données fictives : **70 tests de logique réussis** et **100 parcours navigateur réussis** (50 Chromium, 50 WebKit). Courbe, répétitions, conservation des soldes et historiques, ordinaux, brouillons, anciennes réalisations à zéro, migration répétée, paliers multiples sans influence et sélection d’avatar. Les parcours vérifient la vraie montée de version IndexedDB avec trois points préexistants, l’annulation atomique d’un échec d’écriture simulé, l’import d’un ZIP historique avec photo, l’export du point brut, la sélection persistante et les réponses 404 hors connexion. TypeScript, build de production, précache et les deux outils internes de simulation réussis. L’avertissement Vite sur le poids du bundle principal reste présent ; aucune nouvelle bibliothèque n’est ajoutée.

WebKit desktop ne remplace pas un iPhone réel : installation iOS, arrêt forcé du processus et vraie saturation du téléphone restent à valider physiquement. La grosse volumétrie reste au Lot 6C. Le Lot 5C reste conditionné à la validation réelle du deuxième export et des conditions Google ; aucun export relancé ni backend activé ici.

Après le dernier correctif de récupération d’une ancienne fusion : 70 tests de logique à nouveau réussis, nouveau build TypeScript/Vite/précache réussi, puis six parcours ciblés Chromium/WebKit réussis (fusion et récupération immédiate, migration IndexedDB et ancien ZIP).
