# Publication pour la recette iPhone

> Le propriétaire a autorisé le 22 décembre 2026 la publication du [Lot 1 Profil](Profil-Lot1.md) pour le tester sur iPhone. Cette autorisation concerne le frontend statique ; le POC Google Maps et les futurs services restent indépendants.

Le propriétaire a autorisé le push et la mise à jour GitHub Pages pour tester sur iPhone. Cette autorisation remplace la consigne de rester exclusivement en local pour cette livraison.

- Dépôt : https://github.com/CocoEce/Korea
- Sources de la livraison : `codex/profil-immersif-lot1`, code du Lot 1 `01aac87`
- Publication statique : branche existante `gh-pages`, racine, avec `.nojekyll`
- Adresse conservée : https://cocoece.github.io/Korea/
- Identité de la PWA conservée : même origine, chemin, `start_url`, `scope`, manifeste et nom de base IndexedDB.

Le code livré a passé 40 tests métier/migration, 54 parcours Chromium/WebKit, TypeScript et la compilation de production. Le workflow de vérification est poussé avec les sources ; la livraison Pages reprend le build testé. Aucun backend, compte utilisateur ou service payant n’est ajouté. Les ZIP, données de voyage, photos personnelles et résultats locaux des tests ne sont pas publiés. Les avatars fournis et les décors vectoriels originaux sont les assets publics autorisés.

## Mettre à jour sur l’iPhone

Ouvrir l’icône déjà installée de Gnouf, avec le réseau disponible. Si elle propose **Mettre à jour**, enregistrer les saisies puis utiliser ce bouton. Si l’ancienne version ne possède pas ce bouton, fermer complètement ses fenêtres puis rouvrir l’icône après une première ouverture en ligne, pour laisser le nouveau cache s’activer. Ne pas désinstaller la PWA ni effacer les données du site.

Attendre **Mode hors ligne prêt** dans Réglages avant un essai en mode avion. Le module facultatif d’icônes a été retiré ; l’icône PWA reste conservée. Le Profil immersif s’ouvre par défaut et ses trois boutons donnent accès aux albums et aux statistiques. Voir [Lot 1](Profil-Lot1.md).

## Reproduire une publication

1. Partir d’un arbre de travail revu et conserver la branche source de la livraison.
2. Installer reproductiblement, vérifier TypeScript, les tests métier, les parcours Chromium/WebKit et compiler.
3. Vérifier que le dossier `dist` contient uniquement le site, ses assets publics et le service worker cohérent.
4. Préparer un commit descendant de `gh-pages`, avec ce build à la racine et `.nojekyll`. Aucun push forcé.
5. Attendre la réussite du workflow Pages puis contrôler l’URL publique, le manifeste, les assets et le cache hors connexion.

Le commit précédent de `gh-pages` est conservé dans l’historique pour revenir au build antérieur si nécessaire. Une nouvelle livraison reste une action explicite ; le workflow de tests ne publie pas automatiquement les prochaines modifications.
