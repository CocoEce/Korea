# Consolidation locale et intégration des avatars V2

Branche : `develop/fiabilite-carnet`. Base Git : `d1a93d5`, au-dessus de `7bd4f23`. Les modifications locales antérieures ont été conservées. Aucun push, déploiement, service payant ou backend. Ce document décrit l’état actuel ; les anciens documents décrivent les lots précédents.

## Audit et lots livrés

| Domaine | Présent avant consolidation | Ajouts ou corrections |
| --- | --- | --- |
| Fiabilité | IndexedDB, identifiants, contrôle de révision, ZIP borné, brouillons photo, corbeille des expériences | Schéma 5, registre géographique, événements XP identifiés, points locaux avant import et retour récupérable |
| XP | Base figée, répétitions, bonus par expérience, migration sans gain rétroactif | Configuration centrale, découvertes distinctes, fusion sans gain, influence séparée des bonus |
| Quêtes et Souvenirs | Envies globales, Journal par visite, Top avec zéro valide, Galerie, comparateur, tier lists | Formulaire rapide, tags, recommandations, recherche globale, couvertures, doublons suggérés, fusion réversible immédiatement, PNG local |
| Navigation | Profil, Quêtes, Souvenirs, réglages | Carte en quatrième position, réglages par engrenage, contrôles secondaires discrets |
| Avatars | Figurine fixe et tampons | 21 images finales, évolutions 6/11/16/21/26, choix persistants, historique obtenu uniquement, rétrogradation sans nouveau tirage |
| Géographie | Absente | Carnet dans Carte, adresses/quartiers/villes, relations, évaluations distinctes, carte/liste, repère manuel, filtres, Google Maps externe |
| Exports | ZIP complet et parties validées | Journal Markdown/JSON, photos, CSV, GeoJSON, historique de génération, points de récupération exportables séparément |
| Développement | Tests du MVP et compilation | Simulateur reproductible sans données privées, tests métier et Chromium/WebKit, workflow sans publication |

Les composants existants de Souvenirs, classements, galerie, tampons et décor sont réutilisés. Aucun catalogue, avatar ou catégorie supplémentaire n’a été généré. Seuls les 21 WebP et le manifeste utiles ont été extraits du ZIP fourni ; aucun prompt, ZIP ou fichier source personnel n’a été placé dans le site.

## Fichiers et responsabilités

- `model.ts`, `store.ts`, `xp.ts`, `lifecycle.ts`, `media-refs.ts`, `entity-trash.ts` : modèles validés, migrations, références, persistance et transitions.
- `game-config.ts` : coûts, difficultés, répétitions, bonus, géographie, seuils et trophées. `avatar-config.ts` et `avatar-manifest.json` : banque finale et rattachement des catégories aux branches.
- `avatars.ts`, `influence.ts` : moteur pur, scores et choix conservés. `avatar-room.tsx`, `profile.tsx` : affichage, interactions, statistiques et animation courte.
- `experience-form.tsx`, `metadata.tsx`, `quest-organization.tsx`, `quest-merge.ts`, `merge-ui.tsx`, `search.ts`, `global-search.tsx` : saisie, organisation et fusion.
- `navigation.tsx`, `memories.tsx`, `tiers.tsx`, `category-tiers.ts`, `tier-image.tsx`, `comparator.tsx`, `local-image.tsx` : navigation et consultation.
- `geography.ts`, `map-view.tsx`, `geo-canvas.tsx` : carnet et cartographie.
- `backups.ts`, `backup-settings.tsx`, `recovery-points.tsx`, `export-data.ts`, `readable-export.ts`, `settings.tsx` : archives, récupération et stockage.
- `simulation.ts`, `tools/simulate.mjs` : outil de développement indépendant ; `worker.js` et `precache.mjs` : mises à jour et cache.
- `main.tsx` relie les domaines et conserve la scène, les trophées et les actions existantes. La séparation reste progressive.

## Règles conservées et arbitrages

Le barème **déjà validé dans `docs/Evolution.md`** s’applique aux cinq catégories : 100 %, 50 %, 25 %, 10 %, puis zéro, selon un ordinal technique immuable. Le document V2 demande de ne pas inventer de barème si aucune règle plus récente n’existe : cette règle plus récente existe dans la version locale et est conservée. L’exemple base 40 entièrement enrichie donne 72 puis 36 XP, soit 108. Les expériences suivantes restent enregistrables, même sans XP.

Les anciennes étoiles de quêtes déjà réalisées deviennent des coups de cœur (`hearts`), distincts des envies. Le Journal permet de les marquer et le filtre s’applique au Journal, au Top et à la Galerie. Une nouvelle réalisation retire l’envie sans créer automatiquement un coup de cœur.

La formule est `Math.round(base × coefficient × (1 + bonus))`, avec un seul arrondi final. Photo +30 %, lieu libre ou adresse liée +20 %, note même zéro +20 %, description +10 %. Une modification d’une note déjà renseignée ne répète pas le bonus. Une suppression de champ peut corriger le solde à la baisse. Une base historique et les points déjà attribués ne sont pas recalibrés silencieusement. Le seuil du niveau 30 reste 528, sans recalcul selon le nombre de quêtes personnelles.

Une fusion conserve les identifiants de souvenirs, photos, notes et descriptions, regroupe tags/recommandations, met à jour brouillons, envies et classements. Les montants des expériences concernées sont figés avant regroupement ; les bonus ultérieurs utilisent leur échelle initiale. La catégorie et les métadonnées de destination sont prioritaires, la source reste archivée. Un conflit de rang conserve celui de destination. L’aperçu indique les conséquences. L’annulation immédiate est disponible tant qu’aucune autre écriture n’a eu lieu ; elle n’écrase jamais des modifications ultérieures. Un nouveau regroupement conserve l’historique des opérations mais remplace l’ancien instantané d’annulation. Pour un retour plus ancien, utiliser une sauvegarde.

Les événements nouveaux ont un identifiant déterministe basé sur la révision et leur index, et distinguent réalisation, bonus, catégorie, fusion, suppression, restauration et correction. Les anciens événements sont préservés. Les événements nouveaux partagent une séquence technique globale entre expériences et géographie pour départager un timestamp identique. Pour les anciens événements sans séquence, l’ordre disponible du journal est conservé. Les deltas ne sont plus bornés à ±216. Les soldes sont conciliés avant écriture ; souvenirs, photos et état sont écrits transactionnellement.

## Avatars et influence

Tourisgnouf couvre les niveaux 1 à 5. Les seules nouvelles illustrations sont obtenues en entrant aux niveaux **6, 11, 16, 21 et 26** ; aucune nouvelle image au niveau 30. Les noms et fichiers viennent exactement du manifeste fourni, notamment la version finale de Bougnouf de la DMZ.

Mapping explicite : Gastronomie → Gastronomie ; Snack → Snack ; Culture et Aventure → Culture ; Vie locale → Vie locale. Les cinq catégories et leurs identifiants restent inchangés. La géographie augmente le niveau global, sans branche d’influence pour le moment.

L’influence représente la base de réalisation, pondérée par la répétition, **hors bonus de complétude**. La normalisation provisoire divise par la base de difficulté : une réalisation de base 120 ne vaut pas douze réalisations de base 10. Les alternatives brute et racine sont comparées dans le simulateur. Les bonus peuvent faire franchir un niveau, mais une simple édition n’ajoute pas d’influence de réalisation.

Au franchissement, chaque branche reçoit 70 % de sa proportion récente et 30 % de sa proportion historique. Une période vide laisse toute la pondération à l’autre. Si les deux sont vides, priorité stable Gastronomie, Snack, Culture, Vie locale. Une égalité est départagée par la proportion récente, puis historique, puis cet ordre. Aventure est regroupée avec Culture avant normalisation des quatre branches.

Un événement traversant plusieurs paliers est découpé selon les XP nécessaires à chaque seuil ; sa contribution est répartie au même prorata. Le moteur traite les paliers dans l’ordre et ouvre une nouvelle période après chacun. Les suppressions retirent la contribution correspondante ; les transferts et restaurations reprennent son âge, sans nouvel accomplissement. Les choix déjà acquis sont conservés avec niveau, `avatarId`, version des règles, proportions et date de validation disponible. Une rétrogradation montre l’avatar acquis correspondant au niveau courant ; le refranchissement retrouve le même choix.

Pour les anciens joueurs, le journal est rejoué de façon déterministe. Une reconstruction issue d’anciens événements agrégés est indiquée comme telle, avec `at: null` : aucune date exacte de déblocage n’est inventée. Les très anciens montants agrégés sans référence de visite ne permettent pas toujours de séparer précisément les bonus historiques ; cette limite ne modifie pas les XP du joueur. Les choix persistés ont ensuite priorité sur tout recalcul.

Le Profil montre l’avatar actuel, son nom exact, niveau/barre, tampons existants et l’historique des avatars déjà obtenus. Aucun arbre des futurs surnoms. La respiration CSS s’arrête après trois cycles ; le toucher produit un bref rebond. La réduction des animations est respectée. Les illustrations publiques ne sont pas présentées comme secrètes.

## Carte, relations et confidentialité réseau

Les lieux possèdent un identifiant stable. Une expérience référence une adresse ; une adresse peut référencer quartier et ville, un quartier une ville. La note directe du lieu reste indépendante des notes d’expériences. Les quartiers/villes affichent la moyenne des expériences associées à leurs descendants sans attribuer automatiquement une découverte.

La confirmation manuelle attribue provisoirement 5 XP pour une adresse, 20 pour un quartier et 50 pour une ville, une seule fois. Nom, favori, date vécue et association à un souvenir ne suffisent pas. Deux quartiers de même nom normalisé, ville et pays n’obtiennent pas deux récompenses ; le second reste documentable avec zéro XP. Une suppression temporaire retire la contribution géographique, une restauration remet le même montant.

Choix : Leaflet 1.9.4 local et tuiles OpenStreetMap chargées seulement dans la carte visible. La liste est le mode initial. Aucun suivi GPS, géocodage distant ou extraction automatique de liens raccourcis. Les repères et fiches sont locaux. Les filtres couvrent type, statut, catégorie, pays, ville, quartier et note minimale, avec tri par nom/note.

Les [règles officielles OSM](https://operations.osmfoundation.org/policies/tiles/) imposent attribution et absence de téléchargement massif/préchargement hors ligne. Le service de tuiles est sans garantie de disponibilité ; aucune facturation n’est activée. La carte ne promet donc pas de fond hors connexion. La liste, les coordonnées et les fiches continuent de fonctionner sans ce fond. [Leaflet](https://leafletjs.com/) fournit l’interface tactile sans backend.

Les [URLs Google Maps documentées](https://developers.google.com/maps/documentation/urls/get-started) ouvrent recherche ou itinéraire avec `api=1`, sans clé. Le lien enregistré est conservé ; les coordonnées se saisissent ou se placent manuellement. « Enregistrer » dans Google Maps reste une action de l’utilisateur, sans synchronisation de listes privées. L’adresse peut être copiée.

Code, catalogue, configuration, illustrations et manifeste sont publics. Photos personnelles, notes, recommandations, lieux, classements, brouillons et ZIP restent privés sur l’appareil ou dans les fichiers exportés. Aucun de ces contenus n’est envoyé par l’application. Ouvrir la carte communique toutefois au fournisseur les requêtes des tuiles de la zone affichée ; ouvrir Google Maps transmet la recherche ou destination choisie à Google. Aucun secret n’est ajouté au code.

## Migrations, sauvegardes et récupération

L’état passe au schéma 5 et Dexie à la version 5, avec un magasin `snapshots` en plus de `app`, `images` et `staging`. Le nom de base, l’origine, le chemin et le scope ne changent pas. Les anciens états sans nouvelles entités reçoivent des valeurs par défaut ; aucune réinitialisation. Les identifiants, fichiers photo, bases historiques et événements existants sont conservés. Les choix d’avatars sont inclus dans les nouveaux ZIP.

La restauration vérifie toutes les parties, CRC, manifestes, état et photos avant remplacement. Les photos sont préparées une à une sous forme d’ArrayBuffer pour WebKit. Une couverture privée présente seulement dans la session courante n’est pas introduite par erreur dans une ancienne sauvegarde. Un même identifiant photo associé à un contenu différent est refusé pour préserver les originaux. Une panne finale ou un conflit de révision annule toute la transaction.

Avant un import, un point conserve l’état précédent et les références aux photos, sans dupliquer les blobs. Maximum trois points et 12 Mio de métadonnées par point. La limite atteinte bloque l’import jusqu’à une suppression explicite d’un point ; aucune éviction silencieuse de photos non exportées. Un retour local échange le point choisi avec l’état actuel. Chaque point est exportable en ZIP. Ces points sont propres à l’appareil et ne sont pas inclus récursivement dans le ZIP courant : exporter séparément ceux que l’on veut conserver hors du téléphone.

Les corbeilles de souvenirs, quêtes personnelles et lieux conservent références/photos. Restaurer une quête remet les souvenirs déplacés avec elle, sans récupérer par erreur les souvenirs déjà supprimés auparavant. Une purge de quête/lieu lié est refusée tant que les références persistent. Après purge, un identifiant minimal non descriptif permet de garder le journal cohérent ; photos et contenu sont libérés uniquement s’ils ne sont plus référencés, notamment par un point de récupération. Aucune purge automatique.

Limites : ZIP complet et carnet lisible 512 Mio ; parties d’environ 64 Mio ; 12 000 photos par partie ; métadonnées 12 Mio ; photo 6 Mio. Une partie reste en mémoire pendant génération. Préparation et points exigent de l’espace local supplémentaire. L’indicateur de stockage est une estimation, pas une mesure garantie du disque disponible.

L’export de consultation contient journal JSON/Markdown, quêtes, photos avec chemins relatifs, adresses CSV, GeoJSON, brouillons et corbeille. Les identifiants documentent les relations ; les formules CSV potentielles sont neutralisées. Il n’envoie rien à un service. L’historique des trente derniers exports indique date/taille/type/comptages de génération, sans prétendre confirmer l’enregistrement dans Fichiers ou iCloud.

Une mise à jour est proposée uniquement lorsque son service worker est prêt. L’activation exige le bouton explicite ; elle est masquée pendant édition de souvenir ou de lieu. Le brouillon photo enregistré survit à la mise à jour et à la réouverture hors ligne. La première installation ne force pas de rechargement. Une mise à jour n’efface jamais IndexedDB.

## Validation et démarrage

Les résultats définitifs de cette passe figurent dans `docs/Validation.md`. Le workflow `.github/workflows/checks.yml` installe avec `npm ci`, vérifie TypeScript, tests métier/migrations, simulateur, compilation puis Playwright Chromium et WebKit. Aucun job de déploiement.

```sh
npm ci
npm test
npm run build
npx playwright install chromium webkit
npm run test:mobile
node local.mjs
```

Ouvrir http://127.0.0.1:4173/ en gardant la même adresse et le même navigateur pour retrouver les données. Après une reconstruction, arrêter puis relancer `local.mjs`. Utiliser le bouton de mise à jour quand il apparaît ; ne pas effacer les données du site. `npm run dev` sert au développement, sans service worker.

```sh
npm run simulate
npm run simulate -- --config=mes-scenarios.json
```

Le fichier de configuration est un tableau de scénarios : `name`, `seed`, `weeks` (26 par défaut), `pace`, `repeat`, `enrichment`, `geography`, `mix` (cinq poids dans l’ordre des catégories existantes), `thresholds` (30 seuils). Le rapport `simulation-output/progression.html` et les résultats JSON comparent niveaux, XP, paliers, influence et avatars des trois méthodes. Aucune lecture IndexedDB ni modification du vrai carnet. Ce dossier n’est pas publié par Vite et est ignoré par Git.

## Limites et recette physique restante

WebKit sur ordinateur ne prouve pas le clavier, les téléchargements multiples, le partage Fichiers ni la mémoire d’un iPhone physique. Tester sur une copie de sauvegarde : installation HTTPS, mode avion après fermeture complète, photos iPhone, reprise du brouillon, formulaire rapide, clavier, classements tactiles et PNG/partage, corbeilles, points de récupération, imports, avatar après rétrogradation et carte indisponible.

Le formulaire de lieu conserve sa saisie entre onglets et avertit à la fermeture ; contrairement aux expériences, ce formulaire n’a pas encore de brouillon persistant après arrêt forcé du système. Les tâches de saisie de souvenirs restent prioritaires et ont leur autosauvegarde photo.

Restent volontairement reportés : catalogue final, équilibrage des niveaux/trophées, quêtes secrètes, cérémonie/bilan verrouillé, animation élaborée de transformation et tests de milliers de photos sur six mois. Les avatars fournis sont intégrés maintenant ; aucune nouvelle illustration n’a été générée. Les collections autonomes restent abandonnées. Le bundle principal reste volumineux (environ 814 ko minifiés) ; Vite signale ce dépassement. Le chargement différé de domaines supplémentaires reste une optimisation possible. Les gros volumes doivent être validés sur le téléphone avant de considérer l’app prête pour six mois d’archives privées.

## Extension des icônes iPhone

Les 21 PNG fournis sont intégrés aux avatars effectivement obtenus, dans une section repliée du Profil. Le téléchargement est local et disponible hors connexion. Aucun changement de progression ou d’identité de la PWA. Le lancement via Raccourcis reste non validé et sa procédure n’est pas activée. Voir [les choix, fichiers et contrôles](Icones-iPhone.md).
