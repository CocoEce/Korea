# POC local — Google Maps / Data Portability

## Prévalidation de l'intégration définitive

Les décisions fonctionnelles, l'architecture Cloud Run, les coûts, l'éligibilité en Corée et la migration sont détaillés dans [le dossier d'intégration](../../docs/Google-Maps-Integration.md). L'application n'est pas encore modifiée.

La sélection de validation approuvée est Road trip + Fait, sans modification des listes Google Maps. Le premier état contient 199 lignes et 193 CID uniques, soit 1 930 XP **simulés selon la nouvelle règle de 10 XP**, distincts de l'ancien registre simulé du POC qui reste inchangé. Le plan et la référence sont hors dépôt (`sync-validation-plan.json`, `sync-validation-baseline.json`).

Le deuxième export est prévu après le 22 décembre 2026 à 13:36:30 Paris. Un suivi local Codex a été créé pour 13:39 ; le PC doit être disponible. Le parcours dédié `POST /api/validation/start` garde les protections locales d'origine et de CSRF, vérifie le délai et refuse un autre démarrage si le deuxième job existe. Il ne relance aucun appel Places et ne modifie aucun XP de Gnouf.

Après réception complète, seules les deux collections sélectionnées sont conservées dans le nouvel état analysé ; les nouveaux ZIP transitoires sont purgés. L'export initial est préservé. Le rapport privé `sync-validation-result-private.json` indique les ajouts, retraits, modifications réellement observés et le delta simulé. Une liste manquante ou ambiguë bloque la validation. En l'absence de changements naturels, le rapport ne démontrera pas un cycle réel de retrait/réajout.

```powershell
node --test poc/maps-portability/sync-validation-tests.mjs poc/maps-portability/validation-export-tests.mjs
```

L'[étude d'enrichissement géographique](GEO-ENRICHMENT.md) décrit l'audit des URLs locales, la résolution officielle URL → Place ID, les coûts et les contraintes EEE. Le test réel autorisé a réussi : **8 URL résolues, 8 lieux positionnés, 9 requêtes API et 8 correspondances contrôlées dans Google Maps**, avec la Demo Key et aucun secours payant.

## Test géographique réel — réussi avec la Maps Demo Key

Le bilan réel est enregistré dans le dossier privé (`geo-test-result-private.json`), sans coordonnées ni secret. Les neuf réponses API ont réussi : un lot de résolution et huit Details. Le lien d'origine et le lien du Place ID résolu ont été ouverts pour chacun des huit lieux ; leurs noms/localités et identifiants de lieu Google Maps concordent. Les huit contrôles ont été enregistrés dans l'interface, sans appel API d'enrichissement supplémentaire. Les lieux correspondent ici à des localités ; leur point représentatif n'atteste aucune visite.

L'utilisateur a autorisé le test réel des huit lieux de Road trip et confirmé le régime EEE, avec priorité à la Demo Key gratuite et un secours par clé existante plafonné à 0,10 USD HT. L'interface locale permet de coller la clé dans un champ masqué puis de lancer le lot ; aucune clé n'est à envoyer dans le chat. La création Google exige un compte personnel et l'acceptation des conditions par l'utilisateur. [Guide de la Maps Demo Key](https://developers.google.com/maps/demo-key).

`geo.mjs` limite les opérations au résolveur officiel puis à huit Details par mode, avec le masque `id,location,attributions`. Aucun Text Search ni rejeu automatique. Les tentatives sont comptées et persistées avant le réseau, même si leur issue est incertaine ; une erreur ne doit pas être masquée comme un succès. La clé reste protégée par DPAPI dans le dossier privé. Le mode secours n'ajoute pas de compte de facturation et nécessite une clé déjà configurée ; l'estimation des seuls Details payants ne dépasse pas 0,04 USD pour huit appels, indépendamment de la franchise.

Les coordonnées enrichies restent dans `geo-cache.json`, séparées des CSV, du registre XP et des rapports durables. Expiration choisie : sept jours, sous la limite contractuelle de trente jours ; purge au démarrage, à chaque lecture et chaque minute tant que le serveur fonctionne. Après expiration, aucun rafraîchissement Places n'est implicite. Ne pas inclure ce cache dans une sauvegarde permanente. Le mapping des Place IDs et les compteurs sans coordonnées sont conservés dans `geo-results.json`. Les notes personnelles ne sont pas envoyées aux API d'enrichissement.

La carte affiche la provenance Google Maps pour les coordonnées, le taux de positionnement, les requêtes réellement tentées et les contrôles visuels. Chaque fiche présente le lien Maps original et le lien du Place ID résolu, ainsi que des actions de confirmation ou de signalement d'une erreur. Un signalement masque immédiatement le point. Une résolution URL→ID est distinguée d'une comparaison visuelle effectivement réalisée.

Les six tests géographiques unitaires et deux parcours navigateur supplémentaires utilisent exclusivement des réponses fictives : lot de huit, masques tarifaires, échec partiel, correspondance d'ID, expiration, absence de secret dans les rapports, attribution et validation locale. Ils restent distincts du test réel décrit plus haut. Les archives, les CSV et le registre XP sont inchangés ; les coordonnées reçues ne sont ajoutées qu'à la vue et au cache expirant.

```powershell
node --test poc/maps-portability/geo-tests.mjs
node --test poc/maps-portability/geo-browser-tests.mjs
```

`--local-only` continue de bloquer tous les nouveaux exports Data Portability. Le test GPS est une opération distincte, déclenchée uniquement par la saisie de clé ou une demande explicite ; afficher ou filtrer une liste n'effectue aucun appel Places.

Ce répertoire est indépendant de la PWA. Aucun fichier `src`, manifeste PWA, règle XP, workflow de publication ou stockage du carnet n’est modifié. Aucun déploiement. Le processus écoute uniquement les interfaces de boucle locale au port 8765.

## État réel du POC

- Code et configuration locale inspectés : client OAuth Web, projet attendu et callback autorisé vérifiés sans afficher leurs identifiants.
- Serveur local et page de contrôle : disponibles.
- Sept tests avec données fictives : réussis (CSV, identités, comptage, nouvelles entrées, répétition, retrait/réapparition, changement de liste, état OAuth, délai de 24 h et masquage des diagnostics Google).
- Deux tests navigateur locaux Chromium/WebKit : formulaire valide et redirection OAuth interceptée réussis, origine étrangère ou jeton local manquant refusés. Aucun appel Google pendant ces tests.
- Parcours ZIP local synthétique : décompression CSV, sélection de collection, comptage unique, doublon et rejeu sans nouveau crédit vérifiés dans un dossier temporaire isolé. Ce contrôle ne constitue pas un export Google réussi.
- Connexion Google et échange du code OAuth : **réussis réellement**. Scope attendu accordé et jeton de renouvellement présent ; les jetons restent protégés localement.
- Le refus initial `403 PERMISSION_DENIED` provenait de `SERVICE_DISABLED`. La console du projet a confirmé que Data Portability était désactivée. Activation réalisée, état **Enabled** constaté ; après propagation, la création d'un premier job a **réellement réussi** le 21 décembre 2026 à 12:35 UTC.
- Google a renvoyé `ACCESS_TYPE_TIME_BASED`. Job terminé au deuxième contrôle : **deux archives téléchargées et analysées réellement**, contenant sept CSV de collections et un fichier de métadonnées.
- Données réellement observées : **349 entrées Maps, 325 identités CID uniques sur l'ensemble des collections**. Chaque entrée possède un nom, une URL et un CID exploitable ; aucun Place ID explicite ni coordonnée de lieu n'est présent dans ces URLs.
- La liste demandée **n'apparaît ni dans les noms de CSV, ni dans leurs descriptions, ni dans les métadonnées d'archive**. Aucune autre liste n'a été choisie à sa place. L'interface permet la sélection précise d'une des sept collections disponibles ; le choix de la liste cible reste à clarifier avec l'utilisateur.
- Rejeu simulé de chacune des sept collections réelles : **zéro nouvel XP simulé au second passage**. Le rapprochement global retrouve 24 occurrences supplémentaires d'identités déjà présentes dans une autre collection. Il s'agit de simulations locales sur les données reçues, pas d'un deuxième export Google.
- Les points calculés sont exclusivement des **XP simulés**, même quand ils utilisent un véritable export. Aucun crédit dans Gnouf.
- Second export réel à 24 heures : **pas encore exécuté**. Le POC enregistre la première date admissible dès la création du premier job ; il refuse une tentative prématurée.

Le rapport contenant les résultats réels, noms de collections et simulations reste dans le dossier privé local (`feasibility-private.json`). Le rapport détaillé d'une liste (`report-private.json`) sera produit après sa sélection. Ne pas copier ces rapports dans le dépôt. Le présent rapport public utilise uniquement des comptages agrégés et distingue les observations réelles des scénarios simulés.

Le second test est préparé pour le **22 décembre 2026 après 12:36:30 UTC** (24 h + une minute après la création), sans nouvelle autorisation si le renouvellement fonctionne. Il n'est ni exécuté ni planifié dans un service distant. La commande locale ci-dessous applique ce délai.

## Lancement

Node 24 et les dépendances existantes du projet (`@zip.js/zip.js`) suffisent. Aucun paquet supplémentaire, service Cloud ou backend distant n’est nécessaire.

```powershell
node poc/maps-portability/server.mjs --credentials "<chemin local du JSON OAuth>" --list-name "<nom exact de la liste>"
```

Ouvrir http://localhost:8765/, puis **Autoriser avec Google**. L’utilisateur choisit son compte et accorde le consentement lui-même. Choisir un accès sur la durée si Google le propose, pour préparer le test récurrent. Le callback récupère le code et l’échange côté serveur ; aucun code ou jeton ne doit être copié dans le chat.

Le nom demandé est mémorisé uniquement dans la configuration privée. Une liste ayant exactement ce nom est sélectionnée automatiquement si elle est unique ; sinon la page locale permet de choisir une liste précise.

## Explorer les archives déjà téléchargées

Le serveur courant utilise la commande suivante, qui interdit tout appel d'export ou de consentement Google et ne reprend pas le suivi distant d'un job :

```powershell
node poc/maps-portability/server.mjs --local-only
```

La page permet de passer directement d'une collection à une autre. Elle affiche le nom, le lien Maps, les CID/Place ID lorsqu'ils existent, les notes et commentaires distincts, les coordonnées explicites, le statut et les XP simulés associés. Une recherche et un filtre par statut pilotent les fiches et les marqueurs. Chaque fiche peut afficher toutes ses valeurs CSV brutes ; un tableau récapitule chaque colonne réellement exportée, son taux de remplissage et trois exemples au maximum.

Les anciens fichiers d'analyse sont reconstruits depuis les ZIP locaux pour conserver les champs bruts. Ouvrir une liste ne modifie ni le registre XP simulé ni les snapshots de synchronisation. Les statuts comparent l'archive courante au précédent export contenant la même collection : nouveau, déjà connu ou supprimé. Au premier export, tous les lieux sont nouveaux par rapport à une base absente ; aucune suppression n'est déduite. Les lieux supprimés conservent leurs anciennes notes et coordonnées si un snapshot précédent les contient. Revenir sur une liste ne la transforme pas artificiellement en nouvelle synchronisation.

Les XP affichent séparément les points déjà inscrits dans le registre simulé et les points potentiels non crédités (valeur de test : 5 par identité forte). Les retraits ne recréditent rien et conservent les crédits historiques. Les identités faibles n'ont pas de gain potentiel automatique. Aucun point réel n'est attribué et la consultation ne déclenche pas la simulation d'une nouvelle récompense.

La carte utilise la dépendance Leaflet déjà installée, servie localement, et les tuiles gratuites OpenStreetMap avec attribution. Seul le fond de carte visible demande une connexion ; aucune API Places, aucun géocodage, aucune résolution de lien court ni clé payante ne sont utilisés. Les marqueurs proviennent des colonnes explicites latitude/longitude ou de coordonnées de lieu présentes dans les URLs exportées. Les centres de vue `@lat,lng` sont exclus. Sans coordonnées, la carte affiche une vue générale sans marqueur et compte les lieux impossibles à positionner. En cas d'indisponibilité des tuiles, les fiches et marqueurs restent utilisables. Références : [Leaflet 1.9.4](https://leafletjs.com/reference-1.9.4.html), [politique des tuiles OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).

Observations sur l'archive actuelle : les sept collections ont les colonnes `Title`, `Note`, `URL`, `Tags`, `Comment`. Toutes les valeurs `Note` et `Comment` sont vides ; aucune coordonnée de lieu n'est disponible. Le POC ne peut pas restituer une note absente du CSV ni placer ces lieux sans autre source de coordonnées. Les noms et les CID sont bien disponibles.

Vérifications de cette vue : onze tests locaux réussis, dont quatre dédiés aux champs bruts, aux statuts, aux coordonnées et à la lecture des ZIP sans mutation du registre. Quatre parcours Chromium/WebKit réussis : navigation dans les sept collections réelles et scénarios fictifs avec marqueurs GPS, notes malveillantes rendues comme texte, filtres et suppressions. Ces parcours interceptent les tuiles et ne contactent aucun service distant. Les scénarios GPS/suppressions utilisent des fixtures, pas un deuxième export réel.

```powershell
node --test poc/maps-portability/tests.mjs poc/maps-portability/inspection-tests.mjs
node --test poc/maps-portability/inspection-browser-tests.mjs
```

Le fichier `browser-tests.mjs` historique est réservé au POC avant consentement ; il ne fait pas partie des tests de consultation. Pour un futur second export autorisé, il faudra redémarrer le serveur sans `--local-only` ; la vue actuellement ouverte ne permet aucune nouvelle demande Google.

## Protection et limites

Les identifiants OAuth restent dans leur fichier local d’origine. Les jetons sont protégés par DPAPI pour l’utilisateur Windows courant. État, exports, rapports privés et simulation sont sous `%LOCALAPPDATA%/Gnouf/maps-portability-poc`, hors dépôt. Le dossier de travail doit être accessible uniquement à cet utilisateur et SYSTEM. Le `.gitignore` local n’autorise que les sources `.mjs` et la documentation `.md`.

Le flux utilise le seul scope `dataportability.saved.collections`, un état OAuth imprévisible à usage unique, `include_granted_scopes=false` et le callback exact fourni. Aucun jeton dans le navigateur ou dans les journaux. Les erreurs visibles exposent uniquement un code réduit ; un diagnostic local masque les secrets, identifiants connus, adresses et URLs, sans enregistrer les valeurs des métadonnées Google. Les URLs d’archive signées ne sont pas journalisées. Le téléchargement n’envoie pas le jeton OAuth aux serveurs de stockage.

Le POC initie un export une seule fois après consentement, puis suit le même job. Les appels de statut sont espacés de 5 à 60 minutes, avec temporisation sur erreur et respect de `Retry-After`. Les archives sont téléchargées dès qu’elles sont disponibles. Une panne réseau pendant l’initiation peut laisser une issue inconnue : ne pas répéter le POST automatiquement. Une reprise conserve le job déjà enregistré.

Limites locales : 20 archives, 1 Gio par archive, 100 000 entrées ZIP, 12 Mio par CSV et 100 Mio de CSV décodés. Les archives sont écrites en flux ; seuls les CSV sont lus, sans extraction de chemins provenant de l’archive. Les images restent dans les archives privées et ne sont pas analysées par le POC. Les limites provoquent un refus explicite plutôt qu’une importation partielle présentée comme complète.

## Analyse et identités

Le format est pris dans le [schéma Saved officiel](https://developers.google.com/data-portability/schema-reference/save) : collections CSV, avec description initiale éventuelle, titres, URLs et métadonnées variables. Une collection peut contenir des éléments autres que Maps ; ils sont comptés séparément et exclus du nombre de lieux.

La ressource est exportée globalement ; le choix de la liste se fait **après** réception de l’archive, sans paramètre API fictif de filtrage par liste. Le chemin CSV fournit une identité locale de collection, pas un identifiant Google de liste garanti. Un renommage ou changement de chemin exige de vérifier à nouveau la sélection.

Les identités de lieu utilisent les identifiants présents dans les URLs exportées : Place ID explicite, CID décimal, ou équivalent hexadécimal. Les alias connus relient des variantes d’URL. Les noms seuls ne fusionnent jamais deux lieux. Une URL normalisée reste une identité faible ; les liens courts ne sont pas résolus par scraping. Les coordonnées explicites d’un lieu sont distinguées du centre de vue `@lat,lng`, qui n’est pas assimilé à sa position.

Le registre simulé est global au POC : rejouer un snapshot, retirer puis réintroduire un lieu, ou sélectionner une autre liste ne donne pas une seconde récompense pour une identité déjà connue. Les identités faibles ne sont pas créditées automatiquement. Cinq points représentent seulement une valeur de test ; aucune nouvelle règle du jeu n’est validée.

La garantie de rapprochement dépend des alias disponibles. Deux identifiants forts sans alias commun peuvent encore représenter le même lieu : une future intégration devra traiter explicitement les conflits et la fusion de lieux déjà crédités. Le POC ne démontre pas une déduplication universelle de tous les liens Maps.

## Second test à 24 heures

Le premier job crée un fichier privé `second-test.json`, avec une date minimale de 24 h + une minute après la tentative initiale, le type d’accès accordé et la commande :

```powershell
node poc/maps-portability/server.mjs --sync-due
```

Cette commande utilise le processus local actif si possible. Elle refuse d’initier trop tôt. L’accès sur la durée et un jeton renouvelable valide sont nécessaires pour une exécution sans intervention. Un accès ponctuel nécessite un nouveau consentement ; aucune révocation/réinitialisation automatique ne contourne cette limite. En cas de réauthentification, le rattachement au même compte doit être revu, car la Data Portability API ne fournit pas son identité dans ce scope.

Avant le second test, ajouter un lieu fictif distinct à la liste dans Google Maps, sans modifier la PWA. Comparer les compteurs, vérifier que les anciens lieux ne recréditent rien et rejouer le nouvel état pour vérifier l’idempotence. Une réapparition d’un lieu déjà connu ne doit pas produire un nouveau gain. Tant que 24 heures ne sont pas écoulées et qu’un nouvel export n’est pas reçu, ces contrôles restent une simulation.

## Faisabilité provisoire et architecture recommandée

La voie officielle permet une copie différée, pas une synchronisation instantanée ni une écriture dans les listes Maps. La documentation indique des exports récurrents à 24 heures avec consentement sur la durée ; le mode Testing limite les autorisations à sept jours selon le guide actuel et ne représente pas encore un service de production. Le [pays associé au compte](https://support.google.com/accounts/answer/14452558) compte également : la France figure dans la liste des régions prises en charge, la Corée du Sud n'y figure pas actuellement. Un voyage ne suffit pas à déduire le pays associé au compte ; l'éligibilité doit être vérifiée pour le compte utilisé.

Le premier export démontre qu'on peut récupérer et compter des lieux avec des CID stables au sein de ce snapshot. La faisabilité pour la liste demandée reste **partielle** tant qu'elle n'apparaît pas dans un export et qu'un deuxième export n'a pas confirmé la stabilité des identifiants et la détection d'un ajout. Les coordonnées ne sont pas disponibles dans cet export ; aucune géolocalisation précise ne peut être promise. Les comptes rendus API réels ne doivent pas être déduits des tests unitaires.

Architecture proposée après validation : un connecteur côté serveur/compagnon local garde les secrets et pilote OAuth, une file de jobs impose les délais et renouvelle les jetons, un parseur versionné transforme l’export en snapshot, puis une couche de rapprochement associe des identités Google stables aux lieux locaux. La PWA importe un diff validé transactionnellement, avec unicité par source/lieu et événements XP idempotents. Un client Web OAuth confidentiel ne doit jamais être embarqué tel quel dans le JavaScript public de GitHub Pages.

Ajouter un lieu à une liste n’atteste pas une visite. Conserver la distinction « à visiter » / « visité » et faire valider la règle métier avant tout gain automatique. Les types adresse/quartier/ville ne peuvent pas être inventés depuis un simple nom : les récompenses géographiques actuelles restent inchangées.

### Références officielles consultées

- [Configuration OAuth et restrictions de scopes](https://developers.google.com/data-portability/user-guide/configure-oauth)
- [Activation de l'API](https://developers.google.com/data-portability/user-guide/setup)
- [Éligibilité et pays associés au compte](https://support.google.com/accounts/answer/14452558)
- [Accès sur la durée et délai de 24 heures](https://developers.google.com/data-portability/user-guide/time-based)
- [Création d’une archive](https://developers.google.com/data-portability/reference/rest/v1/portabilityArchive/initiate)
- [État et téléchargement des archives](https://developers.google.com/data-portability/reference/rest/v1/archiveJobs/getPortabilityArchiveState)
- [Méthodes, fréquence de suivi et URLs signées](https://developers.google.com/data-portability/user-guide/methods)
- [Flux OAuth serveur](https://developers.google.com/identity/protocols/oauth2/web-server)

Les pages Google ne sont pas toutes formulées de la même façon sur le renouvellement en mode Testing. Le POC vérifie les réponses réelles et ne promet pas un renouvellement réussi tant qu’il n’a pas été exécuté.

## Correction du formulaire local

La politique `no-referrer` sur le document initial provoquait un `Origin: null` lors de la soumission native du formulaire, refusé par la protection locale. Le document utilise maintenant `same-origin` et reçoit son jeton de formulaire dès le HTML initial. Les redirections OAuth et callback conservent `no-referrer`. Les contrôles d’origine exacte et de jeton local restent actifs. Les deux tests navigateur reproduisent ce parcours, en interceptant Google avant tout consentement.
