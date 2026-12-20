# Fiabilité du carnet — livraison locale

> Document du lot antérieur. L’état actuel et les règles plus récentes sont décrits dans [Consolidation](Consolidation.md) et [Validation](Validation.md).

Branche : `develop/fiabilite-carnet`. Aucun push ni déploiement.

## Fonctionnalités et décisions

- La première validation fige une base XP dans `bases[q.id]`, selon la difficulté enregistrée. Elle reste identique après purge de tous les anciens souvenirs. Les bases historiques sont conservées sans correction rétroactive. Coefficients, bonus et seuils des 30 niveaux restent identiques.
- Les nouveaux événements conservent l’identifiant d’expérience, la date technique, la catégorie, le delta et une action : réalisation, bonus, suppression, restauration, catégorie ou correction. Les anciens événements restent lisibles. Un transfert de catégorie crée une sortie et une entrée, sans gain global ni nouvelle expérience. La date vécue ne change pas l’ordre technique. Chaque écriture vérifie les soldes contre les expériences.
- Les brouillons et photos sont sauvegardés automatiquement, sans XP. Leur retrait intervient seulement après validation réussie. En cas d’erreur de stockage, le formulaire reste ouvert. Attendre « Brouillon enregistré » avant une fermeture forcée : les écritures restent asynchrones.
- Les suppressions vont dans la corbeille, sans effacement automatique. Les photos et numéros de réalisation sont conservés ; les points sont temporairement retirés. Restaurer remet les mêmes identifiants et points. La purge définitive demande confirmation et ne supprime que les photos non référencées ailleurs. Les rangs des tier lists restent mémorisés mais invisibles pendant le séjour en corbeille.
- Les réglages affichent expériences, photos conservées, volume estimé, dernière génération de sauvegarde et quota disponible. Avertissement si moins de 30 Mio ou plus de 85 % du quota sont utilisés. L’estimation navigateur couvre toute l’origine ; le volume calculé exclut les frais internes IndexedDB. Un nettoyage confirmé des préparations temporaires est disponible sans effacer les souvenirs.
- Le comparateur présente deux quêtes réalisées avec photos, moyenne des seules notes renseignées, notes individuelles, réalisations, lieux, commentaires et XP. Le choix initial favorise la même catégorie. Comparer n’écrit aucune donnée.
- Le Profil propose des statistiques repliées : quêtes distinctes, expériences, photos, villes renseignées, moyenne, découvertes et XP par catégorie. Les villes viennent du champ Ville des quêtes, sans déduction depuis un lieu libre. Brouillons et corbeille sont exclus. L’animation de niveau suit uniquement un nouveau gain de réalisation ou bonus ; elle ne se rejoue pas au rechargement, à la restauration ou au reclassement. Elle respecte la réduction des animations.
- La navigation fixe et les zones de sécurité iOS sont conservées. Le viewport visuel ajuste la barre d’action et masque la navigation lorsque le clavier réduit fortement l’écran. Le clavier Safari réel reste à vérifier.

## Migration et architecture

Dexie passe à la version 3 : ajout du magasin temporaire `staging`, sans effacement de `app` ni `images`. `trash` et `bases` reçoivent des valeurs par défaut ; la migration idempotente conserve les anciens événements, quêtes, photos et points. Le nom de base et le chemin de l’application ne changent pas.

Découpage progressif : `xp.ts` (règles et soldes), `lifecycle.ts` (transitions et corbeille), `store.ts` (persistance et ZIP complet), `backups.ts` (sauvegardes fractionnées), `backup-settings.tsx`, `settings.tsx`, `experience-form.tsx`, `navigation.tsx`, `profile.tsx` et `comparator.tsx`. Les composants Souvenirs et Tier lists sont réutilisés. La scène du Profil et certaines vues Quêtes/Journal/Galerie restent dans les composants existants ; aucune reconstruction complète.

## Sauvegardes fractionnées

Le ZIP complet reste disponible (maximum 512 Mio). L’autre export produit des parties d’environ 64 Mio, au plus 12 000 photos par partie. Chaque partie contient le même état, un manifeste, un identifiant unique de sauvegarde et un numéro. Les téléchargements sont séquentiels, les URL temporaires sont libérées entre les parties et les photos sont lues une à une. Une partie ZIP reste en mémoire pendant sa fabrication.

Pour restaurer, sélectionner **toutes les parties ensemble**, dans n’importe quel ordre. Le contrôle vérifie les CRC ZIP, les formats, les limites, les manifestes, l’identité de l’état, l’absence de doublons et les photos attendues. Mélange de sauvegardes et partie manquante sont refusés. Ce contrôle protège contre les fichiers incomplets et corrompus ; ce n’est ni une signature d’authenticité ni un chiffrement.

Les photos sont décodées puis préparées une par une dans IndexedDB sous forme d’ArrayBuffer pour WebKit. L’état actuel n’est remplacé qu’après validation de l’ensemble et confirmation. La copie finale est une transaction avec contrôle de révision : une interruption annule aussi l’effacement du magasin de photos. Les anciens ZIP STORE restent pris en charge. Restaurer remplace le voyage et son historique par la sauvegarde, puis ajoute des marqueurs de restauration ; ce n’est pas une fusion de voyages.

Limites : 12 Mio de métadonnées, 6 Mio par photo, 512 Mio par fichier. La préparation nécessite de l’espace disque supplémentaire. Une fermeture système peut laisser des fichiers temporaires, nettoyables dans les réglages. Autoriser les téléchargements multiples si le navigateur le demande et vérifier tous les fichiers. La date atteste la génération, pas l’enregistrement effectif. Ne pas importer les nouveaux ZIP dans une ancienne version de l’app.

## Vérifications et CI

- TypeScript : réussi.
- 17 tests de règles/migration : réussis, dont les cinq difficultés, la base figée après purge, les transferts de catégorie et la corbeille.
- Suite complète : 26 parcours réussis (13 Chromium et 13 WebKit), environ 1 min 24 s.
- Après les derniers ajustements de bornes d’archives et de base figée : quatre vérifications ciblées supplémentaires réussies sur les deux moteurs.
- Couverture : brouillon avec photos hors ligne, anciens/nouveaux ZIP, migration réelle IndexedDB v1, partie manquante, mélange de sauvegardes, rollback de restauration avec photos, quota simulé, niveaux sans rejeu et réduction des animations, statistiques, comparateur, tier lists et mise à jour de service worker.
- Build de production et service worker : réussis. L’avertissement de taille du bundle principal reste présent.

`.github/workflows/checks.yml` installe avec `npm ci`, vérifie TypeScript, lance les tests unitaires/migrations, compile, puis exécute Playwright Chromium et WebKit. Aucun job de publication n’est défini. Le workflow est préparé localement, pas encore exécuté sur GitHub faute de push. Toute future étape de déploiement devra dépendre de ce job et rester soumise à validation.

## Recette locale et iPhone

Ordinateur : `npm ci`, `npm test`, `npm run build`, puis `node local.mjs`. Ouvrir http://127.0.0.1:4173/. Fermer les anciennes fenêtres de l’app puis rouvrir pour activer le service worker, sans effacer les données.

Automatisation : `npx playwright install chromium webkit`, puis `npm run test:mobile`. Ports 4173, 4174 et 4175 ; le dernier sert aux essais ciblés de persistance et sauvegarde.

Sur un vrai iPhone, utiliser une origine HTTPS de prévisualisation distincte et importer une **copie** d’une sauvegarde après avoir gardé l’original. Vérifier : cinq difficultés et répétitions, enrichissement différé, brouillon après fermeture, corbeille/restauration/purge, exports complet/fractionné, quota faible, clavier, comparateur, statistiques et mode avion. WebKit sur ordinateur ne prouve pas le comportement d’un iPhone physique ni les très gros volumes sur ce matériel. Le catalogue et les avatars définitifs restent inchangés.

## Classements par défaut

Les tier lists présentent maintenant cinq classements de catégorie prêts à l’emploi. Les découvertes réalisées de chaque catégorie arrivent automatiquement dans « À classer ». Les identifiants `default-category-0` à `default-category-4` sont stables ; les rangs sont enregistrés dès la première modification, sans XP ni duplication des expériences. Aucune migration destructive : les listes personnelles existantes restent intactes, accessibles sous le tableau dans une zone bonus discrète, avec création et gestion secondaires. Les classements de catégorie ne sont ni renommables ni supprimables. Validation : 19 tests de règles réussis et 6 parcours ciblés Chromium/WebKit, dont ajout automatique, conservation des rangs et position des options personnelles sous le tableau.
