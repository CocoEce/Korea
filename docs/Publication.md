# Publication pour la recette iPhone

> État de la livraison publique des lots 1 à 4. Les lots 5A/5B sont locaux et nécessitent une nouvelle validation avant publication. Les règles définitives sont actives dans le [Lot 5B local](Progression-Lot5B.md) ; les anciennes règles décrites ici restent celles du site publié.

> Le propriétaire a autorisé le push et la publication des **lots 2 à 4** pour les tester sur iPhone, après la première publication du Lot 1. Cette autorisation concerne le frontend statique ; le POC Google Maps et les futurs services restent indépendants. Les nouvelles courbes XP sont proposées dans l’atelier mais ne sont pas activées dans le carnet.

Le propriétaire a autorisé le push et la mise à jour GitHub Pages pour tester sur iPhone. Cette autorisation remplace la consigne de rester exclusivement en local pour cette livraison.

- Dépôt : https://github.com/CocoEce/Korea
- Sources de la livraison : `codex/progression-lot4`, code `97d61b7` (inclut les lots 2 `3543b2c` et 3 `833912a`)
- Publication statique : branche existante `gh-pages`, racine, avec `.nojekyll`
- Adresse conservée : https://cocoece.github.io/Korea/
- Atelier fictif : https://cocoece.github.io/Korea/progression.html
- Identité de la PWA conservée : même origine, chemin, `start_url`, `scope`, manifeste et nom de base IndexedDB.

Le code livré a passé **56 tests métier/migration et 82 parcours Chromium/WebKit**, TypeScript et la compilation de production. Quatre parcours de l’atelier ont ensuite été revérifiés après clarification du libellé des seuils non atteints. Le workflow de vérification est poussé avec les sources ; la livraison Pages reprend le build testé. Aucun backend, compte utilisateur ou service payant n’est ajouté. Les ZIP, données de voyage, photos personnelles, POC privé et résultats locaux des tests ne sont pas publiés. Les avatars fournis et les décors vectoriels originaux sont les assets publics autorisés.

Le carnet conserve le niveau 30 à **528 XP**, les coefficients et bonus existants. L’atelier compare des courbes et des données fictives sans lire le carnet. L’activation de 8 000 XP, la migration des niveaux et le comportement des paliers avant toute quête restent soumis à une validation distincte. Les lots 5 et 6 ne sont pas publiés.

## Mettre à jour sur l’iPhone

Ouvrir l’icône déjà installée de Gnouf, avec le réseau disponible. Si elle propose **Mettre à jour**, enregistrer les saisies puis utiliser ce bouton. Si l’ancienne version ne possède pas ce bouton, fermer complètement ses fenêtres puis rouvrir l’icône après une première ouverture en ligne, pour laisser le nouveau cache s’activer. Ne pas désinstaller la PWA ni effacer les données du site.

Attendre **Mode hors ligne prêt** dans Réglages avant un essai en mode avion. Le Profil immersif s’ouvre par défaut. Tester ensuite les [quêtes et expériences](Quetes-Experiences-Lot2.md), les [souvenirs](Souvenirs-Lot3.md) et les [évolutions et simulations](Progression-Lot4.md). L’atelier est aussi accessible depuis Réglages avancés. Appliquer la mise à jour du carnet avant d’ouvrir son lien : l’ancien cache ne distinguait pas cette deuxième page.

La publication précédente du Lot 1 reste conservée dans `gh-pages` au commit `ad9522a69781df4890e3f707d9599faccf49cdbb`, sources `a78a4d8`. Ne pas revenir à un ancien frontend sans vérifier d’abord la compatibilité des données et disposer d’un ZIP externe.

## Reproduire une publication

1. Partir d’un arbre de travail revu et conserver la branche source de la livraison.
2. Installer reproductiblement, vérifier TypeScript, les tests métier, les parcours Chromium/WebKit et compiler.
3. Vérifier que le dossier `dist` contient uniquement le site, ses assets publics et le service worker cohérent.
4. Préparer un commit descendant de `gh-pages`, avec ce build à la racine et `.nojekyll`. Aucun push forcé.
5. Attendre la réussite du workflow Pages puis contrôler l’URL publique, le manifeste, les assets et le cache hors connexion.

Le commit précédent de `gh-pages` est conservé dans l’historique pour revenir au build antérieur si nécessaire. Une nouvelle livraison reste une action explicite ; le workflow de tests ne publie pas automatiquement les prochaines modifications.
