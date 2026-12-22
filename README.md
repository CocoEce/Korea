# Gnouf in Korea · carnet de voyage

La version locale consolidée intègre les 21 avatars finaux, la Carte, les tags, la recherche globale, la fusion récupérable et les nouveaux exports. Voir [le bilan, les règles et les limites](docs/Consolidation.md) et [la validation](docs/Validation.md). Publication GitHub Pages autorisée ensuite par le propriétaire ; voir [Publication](docs/Publication.md).


Le [Lot 1 de refonte du profil](docs/Profil-Lot1.md) est une prévisualisation autorisée sur GitHub Pages pour les essais sur iPhone : scène immersive, albums en panneaux et navigation compacte. Le module d’icônes iPhone a été retiré ; l’icône d’installation de la PWA est conservée.

Le [Lot 2 Quêtes et expériences](docs/Quetes-Experiences-Lot2.md) fait partie de la livraison autorisée pour les essais sur iPhone : listes compactes, tris, brouillons, photos et aperçu du delta XP.

Le [Lot 3 Souvenirs](docs/Souvenirs-Lot3.md) poursuit cette livraison : journal mensuel, modes photo et compact, filtres communs, Top, tier lists tactiles et comparateur.

Le [Lot 4 Progression](docs/Progression-Lot4.md) ajoute un atelier indépendant sur `progression.html`, huit profils fictifs et trois courbes proposées, ainsi que la révélation des avatars nouvellement acquis. **Les seuils du vrai carnet restent à 528 XP au niveau 30** jusqu’à validation de la proposition. La [publication manuelle des lots 2 à 4](docs/Publication.md) a été autorisée pour les essais sur iPhone.

## Lancer la version incluse

La demande de consolidation suivante valide la courbe Longue à 10 000 XP et les répétitions futures à 10 %, avec migration au Lot 5B. Le [Lot 5A de stabilisation](docs/Stabilisation-Lot5A.md) reste une prévisualisation locale, sans publication ni activation de ces règles. Voir [l’ordre de réalisation et les décisions](docs/Consolidation-Plan.md).

Décompresser complètement le dossier. Avec Node.js 24, ouvrir un terminal dans gnouf et exécuter `node local.mjs`, ou utiliser Demarrer-Windows.cmd sur Windows. Ouvrir http://127.0.0.1:4173/ sur ce même ordinateur. Ctrl+C arrête le serveur. Aucun paquet à télécharger pour ce mode. Garder la même adresse et le même navigateur pour retrouver les données. Ne pas réutiliser cette adresse pour un autre projet sans sauvegarde.

Pour tester une modification, arrêter le serveur, installer les dépendances une fois avec npm ci, exécuter npm run build puis node local.mjs. Utiliser « Mettre à jour » lorsque la nouvelle version est prête, après avoir enregistré la saisie. Ne pas effacer les données du site. Voir docs/Recette.md.

## Essai local
Node 24 et npm. Depuis le dossier contenant package.json, exécuter dans l’ordre

```sh
npm ci
npm test
npm run build
npm run preview
```

Ouvrir l’URL locale indiquée. Pour travailler avec rechargement instantané, utiliser npm run dev. Le service worker est activé uniquement dans la version compilée. Le dossier dist inclus se sert aussi avec un serveur HTTP local. Ne pas lancer index.html par double-clic.

Pour le parcours automatisé, après compilation, utiliser npx playwright install chromium webkit puis npm run test:mobile. Playwright utilise les ports 4173, 4174 et 4175 sur 127.0.0.1. La variable CHROME permet de désigner un exécutable Chromium existant.

## Évolution Quêtes et Souvenirs

La version locale comprend Mes envies, les brouillons avec photos, le Journal par expérience, le Top, les tier lists et la Galerie. Voir [les règles de migration et la recette iPhone](docs/Evolution.md). La publication reste une étape explicite après validation des tests.

## Choix de conception
- Profil à l’ouverture, Quêtes, Souvenirs, Carte et Réglages. Une banque de 21 avatars évolutifs, cinq décors coréens jour/nuit et neuf tampons calculés accessibles dans leur album. Aucun calendrier, suivi GPS, pénalité ou compte.
- Les 25 fiches de public/catalogue.json servent uniquement aux essais. Modifier cette source, conserver les identifiants et augmenter version à chaque publication. La compilation copie le catalogue dans src/base.json pour le premier démarrage. Au lancement, une version distante valide plus récente remplace les suggestions. Les anciennes sont archivées et leurs souvenirs restent accessibles. Les identifiants me- des créations personnelles sont indépendants.
- Une quête peut avoir plusieurs expériences, datées manuellement. XP par expérience selon un numéro de validation immuable : 100 %, 50 %, 25 %, 10 %, puis 0 %. Bonus propres à chaque expérience ; arrondi à l’entier le plus proche à la fin du calcul. Les XP historiques sont conservés sans gain rétroactif (voir docs/Evolution.md). Photos +30 %, lieu +20 %, note sur 20 +20 %, description +10 %. Une suppression recalcule les gains et peut faire perdre un niveau. Le nom seul suffit pour ajouter une envie. Les champs renseignés sur la suggestion ne rapportent aucun bonus.
- Choix provisoires à réévaluer avant départ : 10 / 20 / 40 / 80 / 120 XP, niveaux linéaires jusqu’à 528 XP (80 % des 660 XP de base de l’échantillon). Ce seuil est fixe même si le catalogue grandit. Aucun objectif individuel obligatoire.
- IndexedDB et photos JPEG réduites à 1440 px, sans limite de nombre par quête. La capacité du téléphone et la mémoire requise pour le ZIP limitent le volume. Ne pas utiliser comme seule copie des originaux. Les photos sont chargées à la consultation. Pas de synchronisation. ZIP non chiffré à conserver en privé. Le rappel s’affiche à l’ouverture après 15 jours de modifications non exportées. L’app connaît la génération du ZIP, pas son enregistrement effectif. Utiliser uniquement ses propres archives.
- Cette première version ne lit pas les exports des anciennes maquettes HTML. Les gammes de prix, horaires et points d’intérêt ne sont pas un catalogue touristique vérifié.

## Publication ultérieure
Le projet est prévu pour GitHub Pages avec chemins relatifs. Après accord, préparer un dépôt dédié sans archives, données privées ni photos personnelles. Utiliser la source GitHub Actions de Pages et un workflow de déploiement statique qui lance npm ci, npm test et npm run build, puis publie uniquement dist. Garder la même origine et le même chemin. Un changement d’adresse nécessite un export préalable puis une restauration. Ne placer aucune clé de cérémonie ou secret dans le code public.

Sur iPhone, ouvrir l’URL HTTPS dans Safari, ajouter à l’écran d’accueil et ouvrir une première fois depuis cette icône en ligne. Vérifier « Mode hors ligne prêt » dans Réglages avant de couper Internet. Faire les essais et la saisie dans l’app installée. Les données d’un autre navigateur peuvent être séparées.

## Recette avant cadeau
- Tester l’installation puis la réouverture en mode avion sur un vrai iPhone.
- Ajouter une quête recommandée et un souvenir antidaté, joindre plusieurs photos iPhone, tester 0/20 et 20/20.
- Exporter dans Fichiers, vérifier le ZIP, restaurer sur une session de test puis comparer les photos et XP.
- Tester un catalogue supérieur, une coupure réseau, un fichier corrompu et une saturation de stockage avec des données d’essai.
- Conserver le seuil de niveau 30. La cérémonie, le QR privé et le bilan restent hors MVP.

## Fiabilité, corbeille et sauvegardes fractionnées

La branche de développement ajoute la corbeille récupérable, les exports en plusieurs ZIP, le stockage estimé, le comparateur et les statistiques repliées du Profil. Voir [les règles, résultats et la recette locale](docs/Fiabilite.md). Le workflow de vérification ne contient aucun déploiement.
