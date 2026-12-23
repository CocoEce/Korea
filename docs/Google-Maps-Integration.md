# Intégration Google Maps — décisions validées et architecture proposée

État au 21 décembre 2026. **Aucune modification de l'application, publication ou création de service distant.** Ce document prépare la validation technique avant intégration. Le deuxième export ne peut pas commencer avant le **22 décembre 2026 à 12:36:30 UTC, soit 13:36:30 à Paris**. L'utilisateur a choisi **Road trip + Fait**, sans modification de ses listes Google Maps.

## 1. Résultats acquis et validation encore nécessaire

| Contrôle                                | État et portée                                                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Premier export réel                     | Réussi : sept collections, 349 entrées, 325 CID uniques sur l'ensemble de l'archive initiale                                             |
| Géographie réelle                       | Huit URL originales résolues, huit positions obtenues, neuf appels API avec la Demo Key, huit correspondances comparées dans Google Maps |
| Deux listes choisies                    | 199 entrées, 193 CID uniques, six doublons entre Road trip et Fait                                                                       |
| Nouvelles règles XP                     | Banc indépendant du POC : 1 930 XP simulés pour ces 193 lieux ; aucun crédit dans Gnouf                                                  |
| Deuxième export réel                    | En attente du délai Google ; son renouvellement OAuth n'est pas encore démontré                                                          |
| Ajout, retrait, réajout et modification | Scénarios fictifs vérifiés ; les différences réelles seront mesurées entre les deux exports                                              |
| Absence de changements naturels         | Ne prouvera pas un retrait/réajout réel ; ce point restera explicitement non validé, sans fabriquer de changements dans Maps             |
| Déploiement et OAuth production         | Étudiés ici, soumis à validation ; aucune activation effectuée                                                                           |

Le banc `poc/maps-portability/sync-validation.mjs` est indépendant de `src`. Il vérifie +10 par identité active, le retrait seulement après un état complet, le rejeu, la disparition globale et la conservation des annotations locales. Il travaille actuellement sur les CID des exports reçus ; il ne constitue pas encore le résolveur complet d'identités de production.

## 2. Code actuel et points d'intégration

- `src/model.ts` : état schéma 5, lieux `P`, notes 0–20, références photos/souvenirs, `geoEvents` distincts des événements de quêtes. Les identifiants locaux sont bornés et filtrés : ne pas leur substituer directement des Place IDs Google opaques.
- `src/store.ts` : Dexie v5, magasins `app`, `images`, `staging`, `snapshots`, transactions et contrôle de révision. La base dépend de l'origine et du chemin. Préserver l'origine GitHub Pages et `/Korea/` ; aucun changement d'URL ou de base implicite.
- `src/geography.ts`, `src/xp.ts` : découvertes manuelles, 5/20/50 XP selon le type, total recalculé et invariant entre lieux et `geoEvents`. Remplacer les règles actives de géographie sans altérer les quêtes.
- `src/game-config.ts`, `src/avatar-config.ts`, `src/avatars.ts`, `src/influence.ts` : influence géographique actuellement nulle, choix d'avatars persistants. Versionner la nouvelle influence et préserver les choix historiques.
- `src/map-view.tsx`, `src/geo-canvas.tsx` : carte/liste, édition manuelle, marqueurs individuels Leaflet. Remplacer le parcours d'adresses par les collections, ajouter le regroupement visuel et conserver les styles existants.
- `src/export-data.ts`, `src/store.ts` et sauvegardes : les lieux et GPS sont actuellement exportés ensemble. Exclure impérativement les coordonnées Places temporaires et les autorisations du nouveau format de sauvegarde permanent.

Les décisions antérieures de [Consolidation](Consolidation.md), [Fiabilité](Fiabilite.md) et [Validation](Validation.md) restent applicables aux quêtes, photos, souvenirs et avatars.

## 3. Répartition des responsabilités

```mermaid
flowchart LR
  Phone["PWA GitHub Pages\nIndexedDB du téléphone"] -->|"HTTPS, autorisation du téléphone"| API["Microservice Cloud Run\nOAuth et synchronisation uniquement"]
  API --> Secrets["Secret Manager\nsecrets OAuth, clé Maps, refresh tokens"]
  API --> State["Firestore\nconnexion, sélections, jobs et état sélectionné"]
  API --> Queue["Cloud Tasks\nreprises et contrôle du job"]
  Queue -->|"invocation authentifiée"| API
  API --> DP["Data Portability\nsaved.collections"]
  API --> Resolve["resolveMapsUrls"]
  API --> Details["Place Details Essentials"]
  Phone --> Local["Quêtes, photos, souvenirs\nnotes /20 et historique XP locaux"]
```

Le backend ne reçoit pas les photos, quêtes, notes personnelles Gnouf, souvenirs ou le journal XP. Il conserve uniquement ce qui est nécessaire à la connexion et aux collections sélectionnées. La PWA reste l'autorité de la progression personnelle ; Google Maps est l'autorité de la présence des lieux dans les listes.

Cloud Run **seul avec un fichier local et un `setTimeout`** ne convient pas à un job pouvant durer longtemps. Son stockage d'instance n'est pas une base durable, et une requête de service est limitée à soixante minutes. L'état doit survivre hors instance et les contrôles être repris par une file durable. [Cloud Run et durée des requêtes](https://docs.cloud.google.com/run/docs/configuring/request-timeout), [bonnes pratiques](https://docs.cloud.google.com/run/docs/tips/general).

Proposition : un seul microservice, mais trois dépendances gérées à faire approuver séparément : Secret Manager, Firestore, Cloud Tasks. Aucun Cloud SQL, VM, Cloud Scheduler, suivi GPS, webhook Maps fictif ou backend de photos. Les tâches ne poursuivent que les jobs déjà demandés ; aucune synchronisation quotidienne quand l'application n'a pas été ouverte n'est ajoutée au périmètre.

## 4. Connexion, identité et sécurité

Le flux Data Portability utilise exclusivement `dataportability.saved.collections`, un client Web confidentiel, un état OAuth à usage unique et un callback HTTPS. Les secrets ne vont ni dans Vite ni dans le frontend. Le jeton Data Portability n'autorise pas les services Maps ; la clé Maps est distincte et restreinte aux deux API nécessaires.

Le token Data Portability est opaque et ne donne pas l'identité du compte ayant consenti. Ne pas mélanger ce scope avec `openid` ou `email` pour contourner cette limite. Une connexion possède un identifiant interne et une étiquette choisie ; une réautorisation ou un changement de compte ne remplace jamais silencieusement les collections d'une ancienne connexion. [Restrictions OAuth et identité opaque](https://developers.google.com/data-portability/user-guide/configure-oauth).

Pour Safari/PWA, éviter une session reposant exclusivement sur un cookie tiers entre GitHub Pages et `run.app`. Proposition : lier le démarrage OAuth à un défi éphémère du téléphone, puis renvoyer après le callback un code de remise à usage unique, court et lié au défi. Le téléphone échange ce code contre une autorisation opaque limitée à sa connexion, conservée dans un magasin dédié exclu des ZIP. Utiliser une bibliothèque établie pour OAuth/PKCE et la gestion des sessions ; aucun protocole cryptographique maison.

Contrôles prévus : CORS sur l'origine exacte, contrôle des redirections, rate limiting, plafonds par connexion, liste fermée de domaines pour les archives Google, aucune transmission du Bearer OAuth aux URLs d'archives signées, vérification des tailles et CRC, rôles IAM minimaux. Le chemin GitHub Pages ne forme pas une frontière de sécurité entre applications de la même origine.

Les journaux ne doivent contenir ni tokens, clés, codes OAuth, URLs d'archives signées, corps d'exports ou notes. Configurer aussi les journaux de requêtes de plateforme pour exclure les paramètres du callback : un simple masquage dans les logs applicatifs ne suffit pas. Retourner ensuite une redirection nettoyée avec `no-store` et `no-referrer`.

### Déconnexion et révocation

La déconnexion révoque l'autorisation Data Portability par la voie officielle, invalide les autorisations de téléphone, annule les tâches et supprime refresh token, cache Places et état serveur sélectionné. Conserver sur le téléphone les annotations, souvenirs et liens historiques. Une révocation externe ou un échec OAuth ne retire aucun XP.

Proposition prudente à valider : une déconnexion volontaire fige le dernier état XP validé ; elle ne fabrique pas une disparition de tous les lieux. Si la déconnexion doit annuler des points, prévoir une action métier séparée avec aperçu du delta, et non une conséquence d'une erreur réseau.

## 5. Sélections multiples et synchronisation complète

Le scope exporte une ressource globale, sans paramètre officiel de filtre par nom de liste. Des données non sélectionnées peuvent donc transiter pendant le traitement ; **elles ne doivent pas être conservées**. Pour le choix initial, ne garder qu'un catalogue minimal et temporaire de collections, puis traiter les CSV choisis depuis le même job tant que ses archives restent disponibles. Évaluer une lecture ZIP par plages ; si elle est indisponible, utiliser un stockage transitoire borné et le purger aussitôt. Pas de ZIP brut dans Firestore, Cloud Logging ou sauvegarde durable.

L'identité locale d'une collection issue du chemin CSV n'est pas un identifiant Google garanti. Un renommage, un fichier manquant ou plusieurs noms identiques déclenche une revue de sélection, sans conclusion de suppression. Une liste vide doit être représentée explicitement ou confirmée par une preuve adéquate ; l'absence de fichier ne prouve pas qu'elle est vide.

À l'ouverture en ligne et au retour au premier plan : lire le statut serveur. Si l'accès est valable, aucun job en cours et le délai écoulé, demander une synchronisation avec clé d'idempotence. Le bouton manuel emprunte exactement la même voie. Afficher `lastSuccessfulSyncAt`, `lastAttemptAt`, `nextEligibleAt`, l'état du job et un motif en français ; le calendrier est imposé côté serveur, pas par l'horloge du téléphone.

Le service initie une seule fois, persiste le job et son verrou avant toute reprise, puis programme les lectures d'état. Un POST d'initiation à l'issue réseau inconnue ne doit pas être rejoué à l'aveugle. Le délai de vingt-quatre heures vient de l'API ; le POC ajoute une minute de marge. Les autorisations Testing sont limitées à sept jours ; l'accès sur la durée peut être de trente ou cent quatre-vingts jours en production. [Accès sur la durée](https://developers.google.com/data-portability/user-guide/time-based).

La publication d'un snapshot est atomique et exige : job Google complet, couverture des archives, CSV choisis présents sans ambiguïté, parsing et contrôles d'intégrité réussis, sélection inchangée pendant le job, génération plus récente et absence d'erreur OAuth/réseau active. Si un contrôle échoue, garder intégralement le dernier snapshot réussi et ses XP. Une absence sémantique de GPS n'est pas une preuve d'absence du lieu ; une panne d'enrichissement ne justifie jamais un retrait.

La réception des collections et l'enrichissement ont deux états séparés. En cas d'incident réseau pendant le pipeline, ne publier aucun delta négatif : le candidat attend une exécution validée. Un succès sans GPS peut conserver le lieu dans la liste avec « Position indisponible ». Le journal doit permettre de distinguer ces cas.

Contrat indicatif : `POST /connect/start`, `GET /oauth/callback`, `POST /connect/exchange`, `GET /collections/choices`, `PUT /selections`, `POST /sync`, `GET /sync/status`, `GET /snapshot`, `GET /coordinates`, `DELETE /connection`. Le snapshot comprend une génération monotone, le périmètre de sélection et une preuve de complétude contrôlée par le serveur. Il ne contient aucun secret.

## 6. Identités et XP

Garder un UUID interne de lieu. Associer les CID sous forme de chaînes, les URL sources et les Place IDs comme alias, avec provenance et méthode de rapprochement. Ne pas fusionner par titre seul. Une résolution officielle de l'URL est un lien fort ; des résultats de recherche plausibles restent à confirmer. Un changement de Place ID ne crée pas automatiquement un nouveau lieu. Une fusion tardive d'identités déjà créditées exige une réconciliation explicite et un traitement des annotations en conflit.

Pour le snapshot complet des listes choisies, soit `U` l'union des lieux actifs :

`XP Maps actifs = 10 × |U|`

- Passage absent → présent : +10, une fois par lieu.
- Retrait d'une seule liste, mais présence dans une autre : 0.
- Présent → absent de toutes les listes après succès complet : −10.
- Réajout : +10, avec le même UUID et les annotations antérieures ; le solde de ce lieu reste borné à 0 ou 10.
- Nouveau téléchargement ou rejeu du même reçu : 0. Modification de titre, note Maps, URL équivalente, note personnelle ou souvenir : 0.

Appliquer snapshot, appartenances, reçu et événements XP dans une transaction IndexedDB avec contrôle de révision. Les deltas ont une clé idempotente `(connexion, génération, lieu, transition)` et une séquence dans l'historique existant. Les raisons prévues sont `maps_add`, `maps_remove`, `maps_readd`, `maps_identity_merge` et `maps_migration`. Étendre la validation de `geoEvents` ; ne pas créer un historique concurrent invisible.

Les annotations Gnouf résident dans un objet local distinct des champs Maps. Un lieu devenu inactif conserve note /20, texte, références photos/souvenirs et UUID. Le snapshot ne peut pas les écraser. Une modification de la sélection est préparée avec un aperçu et ne retire rien avant un nouveau snapshot complet ; une absence de sélection ou un compte réautorisé ne vaut pas snapshot vide.

### Configuration et avatars

Configuration centrale proposée : points par lieu 10, branche Culture, poids normalisé 0,05 par lieu, contribution plafonnée à 10 % par rapport aux unités de quêtes de la fenêtre considérée. Sans unité de quête, proposition : conserver le comportement de départage actuel, plutôt que laisser les importations seules dicter toute la branche. Ces valeurs d'influence restent un réglage proposé à valider ; la règle 10 XP est déjà validée.

Un retrait retire aussi sa contribution d'influence active. Un réajout reprend son âge de contribution, sans fabriquer une réalisation récente. Les règles 70/30 des quêtes, leur formule XP et les niveaux restent inchangés. Tous les choix déjà présents dans `avatarChoices` sont conservés avec leur ancienne version de règles ; une baisse de niveau ne supprime ni avatar obtenu ni icône débloquée.

**Conséquence mesurée :** le seuil actuel du niveau 30 est 528 XP. Les 193 lieux des deux listes choisies représenteraient déjà 1 930 XP. Cela affecte la vitesse de progression globale malgré une influence Culture faible. Aucun rééquilibrage n'est appliqué implicitement ; ce point doit être accepté lors de la validation de l'intégration.

## 7. Migration non destructive proposée

1. Créer un point de récupération local et une sauvegarde exportable de l'ancien état, avec ses photos référencées. Vérifier l'espace disponible. Ne changer ni origine, ni chemin, ni nom de base.
2. Ajouter un schéma 6, des magasins d'appartenances et de reçus, et un cache Places distinct. Ajouter les valeurs par défaut sans effacer `app`, `images`, `staging` ou `snapshots`. Migrer anciens ZIP et état vivant par le même chemin idempotent.
3. Conserver les lieux manuels en archive locale lisible ; retirer leur création du parcours courant sans supprimer leurs souvenirs ni identifiants. Rattacher à un lieu Maps seulement par identité fiable ou confirmation explicite.
4. Conserver tous les anciens événements XP. Geler les crédits géographiques historiques et ajouter des écritures de migration traçables ; ne pas réécrire silencieusement les montants 5/20/50 en 10.
5. Pour éviter le double crédit des rattachements certains, proposition comptable : transférer leur ancien crédit hors du compteur actif, créer leur contribution Maps de 10 et préserver l'excédent historique éventuel comme crédit de migration distinct. Les lieux non rattachés gardent leur crédit historique archivé. L'aperçu montre ancien total, nouveau solde Maps, compensation et delta global ; cette politique de conservation doit être validée avant écriture réelle.
6. Préserver les `avatarChoices` obtenus et leurs dates/règles. Tester restauration, migration rejouée, retrait Maps et réajout sans doublon d'événement ou perte d'annotations.

Le compteur « XP géographiques » affiche le solde Maps actif. Un crédit historique compensatoire est identifié séparément dans l'historique et le total, pour ne pas présenter d'anciens montants comme des lieux actuellement connectés.

## 8. Interface et hors connexion

La carte devient la vue par défaut ; le mode liste est disponible au même endroit. Filtres : toutes les listes ou une liste sélectionnée. Les groupes de marqueurs proches sont uniquement un regroupement visuel des points, sans calcul de quartier ou de récompense. Le toucher ouvre la fiche : nom importé, provenance, note personnelle /20 éditable, souvenirs locaux, listes d'appartenance, lien original Maps, état actif/retiré et disponibilité GPS. Aucun suivi du téléphone ni formulaire d'adresse complexe.

Conserver composants, palette, typographie, boutons, barre de navigation et direction artistique. Le regroupement peut utiliser une dépendance Leaflet spécialisée ou une couche légère évaluée séparément ; aucune refonte des autres onglets.

Les quêtes, souvenirs, photos et évaluations restent disponibles hors connexion. Le fond de carte n'est pas garanti hors ligne et ne doit pas être préchargé massivement sur les serveurs OSM. Les listes et fiches restent utilisables. Quand un cache Places expire, masquer ses positions et expliquer leur indisponibilité, sans supprimer les lieux ou leurs XP.

## 9. Conservation et conformité

La Demo Key est réservée au prototypage : pas de clé Demo dans l'intégration de production. [Documentation Demo Key](https://developers.google.com/maps/demo-key).

Séparer les coordonnées Places de toute donnée permanente. Prévoir `source`, `fetchedAt`, `expiresAt`, attribution et purge, avec une durée pratique de sept jours, inférieure à la limite de trente jours. Le cache est exclu des ZIP, GeoJSON, exports lisibles, points de récupération et sauvegardes/PITR contenant des historiques durables. Vérifier l'expiration avant chaque affichage ; un TTL asynchrone serveur ne remplace pas ce contrôle. Un cache séparé sans sauvegarde et des tâches de purge sont à prévoir. Les anciens GPS saisis manuellement gardent leur provenance utilisateur et ne doivent pas être étiquetés Places.

Pour le régime EEE confirmé par l'utilisateur, les exceptions concernent latitude, longitude et Place ID. Les autres contenus Places API ne doivent pas être associés à une carte. Conserver la provenance des titres/notes importés et afficher les attributions requises ; ne pas ajouter d'adresses, avis ou photos Places dans les popups. La combinaison exacte des contenus sera revue avant publication. Ne pas utiliser les coordonnées Places pour déduire quartiers/XP par analyse point-dans-polygone. [Conditions EEE actuelles §15 et restrictions](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms), [conditions générales EEE](https://cloud.google.com/terms/maps-platform/eea).

### Corée du Sud

La Corée du Sud ne figure pas dans les pays actuellement éligibles à Data Portability ; la France y figure. Google renvoie à la région associée au compte. Le succès obtenu en France ne prouve pas le fonctionnement pendant un séjour coréen : prévoir un essai du compte français sur place, sans contournement géographique, et un état « synchronisation indisponible » conservant les données locales. La disponibilité des API Maps n'est pas la même question : la couverture Maps publie notamment de la cartographie et du géocodage en Corée, sans garantir Data Portability ni chaque fiche Places. [Pays Data Portability](https://support.google.com/accounts/answer/14452558), [couverture Maps](https://developers.google.com/maps/coverage).

### OAuth en production

`saved.collections` est classé **Sensitive**, pas Restricted dans la liste actuelle. Préparer domaine et marque vérifiables, page d'accueil, politique de confidentialité, justification du scope, vidéo montrant OAuth et transfert, contacts et mécanisme de suppression. Ne pas annoncer automatiquement une évaluation payante CASA pour ce seul scope ; un scope Restricted supplémentaire changerait l'analyse. [Scopes officiels](https://developers.google.com/data-portability/user-guide/scopes), [exigences de vérification](https://support.google.com/cloud/answer/13464321).

Google prévoit une exception pour certaines audiences limitées à moins de cent utilisateurs, avec avertissements, et un mode Personal réservé au créateur qui ne convient pas à plusieurs personnes et n'est pas convertible depuis le projet externe existant. Distinguer « In production » de « application vérifiée ». Faire confirmer le parcours retenu avant ouverture au-delà du cercle privé. Vérifier également l'acceptation des domaines GitHub Pages/callback dans la console ; ne pas imposer un changement d'origine de la PWA pour résoudre la marque OAuth. [Exceptions officielles](https://support.google.com/cloud/answer/13464323).

## 10. Estimation des coûts, avant toute activation

Hypothèses de dimensionnement : deux utilisateurs, au plus une demande d'export par jour et par compte, 300 lieux chacun, renouvellement GPS au plus hebdomadaire et seulement si utile, peu de nouveaux lieux, instances Cloud Run à zéro au repos et maximum deux instances, aucun stockage photo distant. Tarifs publics USD HT, franchises partagées avec le reste du compte ; ce n'est pas un devis ni un plafond Google garanti.

| Poste proposé                    | Ordre de grandeur et condition                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloud Run                        | Petite charge probablement sous franchise ; requêtes, CPU, mémoire et trafic restent facturables. Franchise request-based affichée : 2 M requêtes, 180 000 vCPU-s et 360 000 GiB-s mensuels, application selon région.                                  |
| Firestore                        | Connexions, sélections, snapshots et verrous ; environ quelques milliers d'opérations et quelques Mio. Une base gratuite : 1 Gio, 50 000 lectures/jour, 20 000 écritures/jour. Suppressions TTL et sauvegardes ne sont pas incluses dans la franchise.  |
| Secret Manager                   | Deux secrets globaux et un refresh token actif par connexion : environ quatre versions actives pour deux utilisateurs, sous les six versions et 10 000 accès mensuels gratuits si disponibles. Retirer les anciennes versions après rotation contrôlée. |
| Cloud Tasks                      | Bien moins du million d'opérations mensuelles gratuites dans ce scénario. Pas de polling CPU permanent.                                                                                                                                                 |
| Images de conteneur, build, logs | Nettoyer les images ; 0,5 Gio Artifact Registry gratuit, quota Cloud Build e2-standard-2 promotionnel et 50 Gio de logs gratuits selon conditions. Ne jamais journaliser les données personnelles pour remplir ces quotas.                              |
| Places                           | Environ 3 000 Details pour cinq renouvellements de 600 lieux : sous les 10 000 appels mensuels Essentials gratuits s'ils sont disponibles. Résolution URLs au tarif IDs Only annoncé sans frais ; pas de Text Search automatique.                       |

Sources : [Cloud Run](https://cloud.google.com/run/pricing), [Firestore](https://cloud.google.com/firestore/pricing), [Secret Manager](https://cloud.google.com/secret-manager/pricing), [Tasks](https://cloud.google.com/tasks/pricing), [Artifact Registry](https://cloud.google.com/artifact-registry/pricing), [Cloud Build](https://cloud.google.com/build/pricing), [Logging](https://cloud.google.com/products/observability/pricing), [Places](https://developers.google.com/maps/billing-and-pricing/pricing).

**Enveloppe indicative proposée : 0 à 5 USD HT/mois pour le petit usage décrit**, hors domaine éventuel, travail de validation OAuth, besoins de sécurité spécifiques et usage déjà consommé sur le compte. Il faut relever les métriques du premier mois pour la confirmer. La documentation Data Portability exige une facturation active mais les pages consultées ne donnent pas ici de barème par export : vérifier les SKUs réellement remontés avant de promettre une absence totale de coût.

Le principal risque variable est la fréquence des Details : 600 lieux rafraîchis chaque jour font environ 18 000 appels/mois, soit environ 40 USD hors les 10 000 gratuits au premier palier. Pour 2 000 lieux quotidiens, environ 60 000 appels entraînent environ 250 USD après franchise. Il faut donc conserver un cache licite, limiter les appels et compter les budgets par utilisateur/SKU. Les simples alertes de budget ne bloquent pas les dépenses.

Avant déploiement, faire approuver explicitement les services, la région, les limites d'instances, quotas, budget mensuel, rotation des secrets et règles de purge. La limite POC de 0,10 USD précédemment autorisée ne vaut pas autorisation d'un backend mensuel.

## 11. Suite de validation

Le deuxième export est programmé localement après le délai, sur les deux listes choisies et sans modification Maps. Le nouveau parcours POC conserve uniquement leurs CSV analysés et purge les nouveaux ZIP transitoires ; l'export initial reste intact comme référence non destructive. Il calcule les ajouts, retraits, modifications et doublons réellement observés, puis simule les deltas de 10 XP. Aucune écriture de progression Gnouf ni nouvel appel Places n'est prévu.

Le rapport distinguera les cas réellement observés des cas fictifs. L'intégration définitive doit rester en attente de ce rapport, de la décision sur les compensations historiques et de la confirmation des conditions d'utilisation depuis la Corée. Ensuite seulement : migration locale isolée, interface dans le style actuel, tests d'import/restauration/hors connexion, recette iPhone, puis validation séparée du backend et de toute publication.
