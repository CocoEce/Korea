# Service Google Maps préparé, non déployé

Ce dossier contient le service Node 24 destiné au projet existant `gnouf-in-korea`. Aucun compte, service distant ou basculement OAuth n’a été créé. `MAPS_DEPLOYMENT_APPROVED` et `MAPS_PAID_CALLS_APPROVED` sont désactivés par défaut. Sans approbation, le serveur répond uniquement avec un état inactif ; il ne charge aucun secret Cloud ni ne contacte Google.

## Vérification locale

Installer les dépendances verrouillées avec `npm ci --prefix server/maps --ignore-scripts --no-audit --no-fund`. Exécuter `node --test server/maps/tests/*.mjs` depuis la racine. Les tests emploient des archives fictives, une base mémoire et un fournisseur Google simulé. Ils n’appellent pas les API Google et ne valident pas un déploiement réel. Le conteneur peut être construit depuis la racine avec `docker build -f server/maps/Dockerfile .` si Docker est déjà disponible ; ce build local ne publie pas d’image.

## Responsabilités et API

- `/connect` : code privé initial requis, puis OAuth PKCE via `google-auth-library`. Une connexion existante ne peut pas être remplacée silencieusement par un autre compte.
- `/callback` : état à usage unique ; pas de token dans l’URL de retour. La page invite à revenir dans l’icône PWA pour retrouver son stockage.
- `/pair` : remise à usage unique d’une autorisation opaque du téléphone. Les tokens OAuth restent exclusivement dans Secret Manager. L’autorisation du téléphone est stockée hors du format de sauvegarde.
- `/status`, `/sync`, `/snapshot` : autorisation du téléphone requise. Initiation réservée atomiquement avant la requête ; les demandes concurrentes et celles avant 24 h + une minute ne créent pas un deuxième job. Une issue réseau incertaine n’est jamais rejouée automatiquement.
- `/internal/tick` : OIDC Google vérifié, audience et compte Scheduler précis. Pas de minuteur en mémoire Cloud Run ; le job Scheduler reprend les contrôles et les prochaines initiations.
- `/coordinates` : CID limités au catalogue de la liste Gnouf du dernier export livré. Résolution en lots de 20, masque Details `id,location,attributions`, plafond applicatif de 250 lieux/jour et 2 000/mois. Aucun Text Search par nom, aucun choix de résultat ambigu. Les coordonnées sont renvoyées au cache temporaire du téléphone, jamais stockées dans Firestore.
- `/disconnect` : révocation Google, suppression des autorisations et du catalogue côté service. Le carnet et ses XP locaux ne sont pas effacés en conséquence d’une déconnexion.

Les requêtes API du navigateur sont limitées à l’origine du frontend et rejettent les champs du jeu. Le code de connexion doit être long et aléatoire, créé après approbation et transmis au propriétaire hors Git. Les sessions expirent, les états d’appairage expirent en dix minutes, les journaux n’incluent ni URLs de callback, ni fichiers d’export, ni credentials. Aucun middleware de journalisation HTTP des paramètres OAuth ne doit être ajouté.

## Activation future, accord obligatoire

Le [plan de ressources](activation-plan.json) et le [modèle Cloud Run](cloudrun-service.yaml) sont des préparations ; rien ne les applique automatiquement. Avant toute commande mutante : obtenir l’accord du propriétaire pour la liste de services, la région et les coûts possibles, y compris les ressources de build/source/registre. Ne pas considérer une franchise gratuite ou une alerte budgétaire comme un plafond de facturation garanti.

1. Authentifier l’outil Google Cloud avec le compte existant seulement lorsque nécessaire ; contrôler projet, APIs déjà activées, rôle opérateur, bases et quotas disponibles en lecture seule. Aucune création d’un compte chez un autre hébergeur n’est nécessaire.
2. Créer uniquement les ressources approuvées : un service Cloud Run, une base Firestore gratuite si aucune base gratuite n’existe, quatre secrets, les comptes de service minimaux et un job Scheduler. Vérifier les règles Firestore : la collection `gnoufMaps` ne doit pas être accessible aux clients. Ne pas remplacer des règles ou une base existante sans les examiner.
3. Charger les valeurs des secrets par fichiers privés/stdin. Aucun secret en argument littéral, dans Git, dans le manifeste, dans une image ou dans les logs. `gnouf-maps-oauth` contient le JSON Web OAuth existant ; `gnouf-maps-key` une clé serveur limitée à Places/Maps Tools ; le refresh secret est rempli par le consentement, avec rotation des anciennes versions. L’invitation reste privée. Au plus quatre versions actives nominales ; surveiller la franchise commune à tous les projets.
4. Construire/publier l’image seulement après approbation des coûts de build et registre, conserver son digest et remplacer l’image du manifeste. Déployer d’abord inactif, constater la véritable URL HTTPS, puis régler `SERVICE_URL` ; ne jamais deviner cette URL.
5. Présenter le callback exact `${SERVICE_URL}/callback` et le choix d’audience. Obtenir un accord distinct avant changement OAuth en production. La vérification Google, ou l’exception applicable à une audience privée, doit être décidée ; ne pas annoncer l’app comme vérifiée. Le nom, le domaine, la politique de confidentialité et l’adresse d’assistance déjà configurée restent à confirmer.
6. Après validation, autoriser les services côté serveur, effectuer le consentement Google réel et préparer la configuration frontend avec sa **clé navigateur publique restreinte**. Cette clé n’est pas le secret OAuth ni la clé serveur. La restreindre à Maps JavaScript et au domaine frontend, et vérifier la métrique de quota avant d’appliquer la limite proposée.
7. Créer le job Scheduler `*/15 * * * *` en UTC avec OIDC destiné à l’URL de base du service et l’identité `gnouf-maps-scheduler@gnouf-in-korea.iam.gserviceaccount.com`. Le service contrôle lui-même le délai minimal entre exports.
8. Tester le véritable export Gnouf, le callback, les quotas, la carte et Safari/PWA, puis publier le frontend autorisé. Conserver la même origine et `/Korea/`. Le prochain export du POC existant est interdit avant le 23 décembre 2026 à 21:48:02 UTC.

Les services Cloud n’ont pas encore été testés sur le projet ; les politiques IAM, le cycle réel de rotation Secret Manager, le build du conteneur et la recette physique iPhone restent à valider avant de déclarer l’intégration opérationnelle en production.
