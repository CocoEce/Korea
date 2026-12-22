# Maps : OAuth, séjour en Corée et hébergement avant activation

## Périmètre validé

Une liste « Gnouf » en V1. Modèle à listes internes stables et appartenances multiples, préparé pour une future liste « À faire » sans interface ni récompense activées. Autorisation de développement, puis push/publication après réussite des tests. Aucune autorisation d’activer un service facturable ou de modifier OAuth en production.

Le deuxième export réel a réussi : 193 lieux uniques, six doublons, aucun changement observé, rejeu sans delta simulé. Voir [le résultat détaillé](Maps-Deuxieme-Export-Resultat.md). Le propriétaire a confirmé que la liste Gnouf n’est pas encore créée. Après étude d’une V1 entièrement locale, il confirme vouloir conserver la synchronisation automatique et le fond Google, sans compte supplémentaire : le compte/projet Google Cloud existant permet de préparer Cloud Run. Les hébergements ci-dessous restent non activés ; aucune bascule OAuth n’est effectuée.

**Prérequis minimaux pour cette préférence** : activation de Maps JavaScript API et clé navigateur restreinte, service Cloud Run, Firestore/Secret Manager et un déclencheur Scheduler pour le quotidien, puis callback HTTPS et OAuth en production avec consentement temporel. Le compte de facturation existe déjà ; cela ne supprime pas le besoin d’approuver les nouveaux services potentiellement facturables. Le fond Google n’est pas un fond autonome stocké sur le téléphone. Les données du jeu restent locales ; seuls connexion/jobs/traitements temporaires Google nécessitent le backend. L’import manuel reste le secours demandé, pas le parcours principal.

## OAuth : production ne veut pas dire application vérifiée

Le seul scope demandé, `dataportability.saved.collections`, est **Sensitive**, et non Restricted selon la [liste officielle](https://developers.google.com/data-portability/user-guide/scopes). Aucun ajout de scope `openid`, `email`, avis ou historique Maps n’est prévu.

Deux parcours à distinguer :

1. **Audience privée limitée à moins de 100 utilisateurs** : Google documente une exception à la vérification, avec avertissement d’application non vérifiée et plafond d’utilisateurs. Le statut In production reste distinct de l’approbation du nom, de la marque et des scopes. Confirmer l’applicabilité de cette exception au projet et au parcours Data Portability avant toute bascule. [Exceptions officielles](https://support.google.com/cloud/answer/13464323), [audience et plafond](https://support.google.com/cloud/answer/15549945).
2. **Vérification complète** : préparer page d’accueil publique, politique de confidentialité décrivant précisément stockage/suppression, adresse d’assistance, justification du scope minimal, propriété des domaines concernés et vidéo montrant le consentement et l’utilisation effective des données. Soumettre depuis la configuration Google Auth Platform/Verification Center et répondre aux demandes du vérificateur. Ne pas confondre publication du frontend, publication du projet OAuth et validation Google. [Procédure](https://support.google.com/cloud/answer/13461325), [politique Data Portability](https://developers.google.com/data-portability/policy).

Délais indicatifs annoncés : **2–3 jours ouvrés pour la marque**, **10 jours ouvrés pour les scopes Sensitive**, sans garantie et sans addition automatique de ces délais ; dossiers incomplets et échanges peuvent les prolonger. Les **six semaines** du tableau concernent Restricted, pas ce seul scope. [FAQ officielle](https://support.google.com/cloud/answer/13463817).

Les pages de procédure consultées n’annoncent pas de frais Google pour une vérification standard Sensitive. Ne pas confondre cela avec un audit de sécurité tiers : des évaluations CASA peuvent être payantes lorsqu’elles sont requises pour des scopes Restricted ; elles ne découlent pas de la classification du seul scope demandé ici. Les éventuels frais de domaine/hébergement et le temps de préparation restent séparés. Aucune prestation payante d’audit ne sera commandée.

Le mode Testing limite les autorisations à sept jours, même avec un choix 30/180 jours, et le renouvellement Data Portability nécessite In production. Une bascule ne doit pas être présentée comme une prolongation automatique des anciens jetons : prévoir un consentement de production de 180 jours, après accord, et gérer l’expiration/révocation. **180 jours ne couvrent pas forcément six mois calendaires** ; afficher une échéance et un parcours de renouvellement. [Restrictions OAuth](https://developers.google.com/data-portability/user-guide/configure-oauth), [accès temporel](https://developers.google.com/data-portability/user-guide/time-based).

Les domaines de marque et le callback HTTPS de l’hébergement choisi doivent être acceptés/vérifiés. Ne pas acheter de domaine, changer l’origine GitHub Pages ou remplacer le client OAuth avant de vérifier ce qui est réellement nécessaire dans la console. L’inspection de la documentation n’est pas une approbation du projet par Google.

## Compte français pendant six mois en Corée

La France figure dans les pays disponibles ; la Corée du Sud n’y figure pas. La page d’éligibilité renvoie explicitement au **pays associé au compte Google** : ce n’est ni une garantie fondée sur la nationalité, ni simplement le pays de facturation Maps. [Pays et limitations des comptes](https://support.google.com/accounts/answer/14452558).

Google indique que les voyages fréquents ne changent généralement pas ce pays et qu’un déménagement peut prendre environ un an à être reflété. Pour un compte ancien, l’association repose habituellement sur la région d’accès prédominante sur l’année. Il est donc raisonnable de prévoir qu’un compte restant associé à la France puisse continuer pendant un séjour temporaire, mais **la documentation ne garantit pas spécifiquement six mois de Data Portability depuis la Corée**, et nous n’avons pas réalisé ce test sur place. Vérifier le pays réellement associé au compte avant départ, sans le modifier pour contourner l’éligibilité. [Détermination de la région](https://policies.google.com/faq).

Comptes gérés par une organisation, moins de 18 ans et Protection Avancée présentent des restrictions supplémentaires. Les règles géographiques et de durée des autorisations restent indépendantes du bon fonctionnement du fond de carte Google en Corée. Un succès du deuxième export ici ne prouvera pas l’accès pendant le séjour.

## Hébergements comparés, tous non activés

| Solution | Avantage | Limite et coût | Décision proposée |
| --- | --- | --- | --- |
| POC sur le PC | Déjà fonctionnel, aucun nouveau service distant | PC et réseau nécessaires ; aucune disponibilité autonome sur iPhone pendant six mois | Validation et développement local uniquement |
| Cloudflare Workers Free | 100 000 requêtes/jour, tâches cron disponibles, formule gratuite | CPU gratuit de 10 ms par invocation ; analyse ZIP/CSV et traitements OAuth à mesurer. Stockage durable/secrets et reprise nécessaires ; ne pas supposer que le POC Node tourne tel quel | Piste de gratuité stricte à prototyper si prioritaire ; aucun compte/service activé |
| Cloud Run à la demande | Réutilisation du POC Node et des dépendances ZIP ; zéro instance minimale ; IAM et secrets gérés | Compte facturable, coûts possibles hors franchises : trafic, builds, images, logs et services associés | **Recommandation technique**, à approuver avant activation, sans promesse de facture nulle |
| Render Free | Hébergement Node simple | Mise en veille, disque éphémère ; cron facturable avec minimum 1 USD/mois. Ne garantit pas une tâche quotidienne autonome et durable gratuitement | Non retenu pour cette exigence |

Sources : [limites Workers](https://developers.cloudflare.com/workers/platform/limits/), [tarifs Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Cloud Run](https://cloud.google.com/run/pricing), [franchises Google Cloud](https://docs.cloud.google.com/free/docs/free-cloud-features), [Render Free](https://render.com/docs/free), [cron Render](https://render.com/docs/cronjobs).

### Variante Cloud Run minimale proposée

Un service Cloud Run, une base Firestore pour les seules métadonnées de connexion/jobs/verrous, Secret Manager pour les secrets et refresh tokens, **un seul job Cloud Scheduler** authentifié toutes les 15 minutes. Chaque passage reprend les jobs en cours et n’initie un export que si au moins 24 h et la marge de sécurité sont écoulées. Cela remplace la proposition antérieure Cloud Tasks pour ce faible volume ; ne pas maintenir une requête HTTP ouverte pendant la préparation de l’archive. Aucun Cloud SQL, VM, Cloud Tasks ou stockage de photos.

Ordre de grandeur pour une connexion : 2 880 invocations Scheduler/mois, environ 30 initiations d’export, quelques centaines de contrôles d’état selon leur durée et quelques milliers d’opérations de métadonnées. Franchises annoncées : Cloud Run request-based 2 millions de requêtes/mois ; trois jobs Scheduler par compte de facturation ; Firestore Standard une base gratuite avec 50 000 lectures/jour et 20 000 écritures/jour ; Secret Manager six versions actives et 10 000 accès/mois. Toutes sont soumises aux conditions du compte et à l’utilisation des autres projets. Les builds, transferts et images peuvent rester facturables même lorsque le calcul est dans la franchise.

Sources : [Scheduler](https://cloud.google.com/scheduler/pricing), [Firestore](https://cloud.google.com/firestore/pricing), [Secret Manager](https://cloud.google.com/secret-manager/pricing). Alerte budgétaire ≠ blocage garanti. Avant activation : présenter région, quotas, nombre maximal d’instances, journalisation expurgée et estimation complète ; obtenir l’accord du propriétaire.

## Quotidien automatique, bouton manuel et secours

- La PWA iPhone fermée ne garantit pas l’exécution d’une tâche quotidienne. Le backend peut préparer un export quotidien ; le téléphone applique le résultat et les XP à sa prochaine ouverture. L’ouverture et le bouton manuel utilisent le même verrou/délai serveur, sans jobs en double ni création répétée après une réponse réseau incertaine.
- En local et sans backend déployé, ne pas annoncer une mise à jour quotidienne autonome : seul le POC sur PC disponible ou une action utilisateur peut la déclencher.
- Ne pas exporter de copies du jeu au serveur. Les quêtes, souvenirs, photos, évaluations, commentaires et historique XP restent sur le téléphone. Le backend traite les archives Google de manière transitoire et ne garde durablement que les autorisations et métadonnées de travail nécessaires. Aucune annotation Gnouf n’est envoyée pour la synchronisation.
- Prévoir l’import de secours **sur le téléphone**, depuis un ZIP/CSV officiel Google Takeout ou Data Portability : choix explicite de la liste Gnouf, prévisualisation et identités fortes identiques au mode automatique. Les fichiers ne sont pas téléversés sur notre backend. Aucune coordonnée inventée ; noms/URL/CID restent exploitables si le GPS est absent.
- Une importation manuelle partielle ajoute/met à jour, sans retraits automatiques. Une suppression exige une source complète reconnue et un bilan explicite ; archive manquante, sélection ambiguë, liste renommée ou identités faibles bloquent les retraits. Le secours n’est pas une façon de contourner le délai de l’API ; il n’appelle simplement pas cette API.
- Champs de liste : identifiant local immuable, nom/couleur, référence de source, règle d’éligibilité XP et état de connexion. Le nom/chemin CSV n’est pas un identifiant Google de liste garanti : un renommage doit demander une nouvelle correspondance, pas supprimer tous les lieux. « À faire » reste non activée et sans règle XP mise en service.

## État de la livraison

Le deuxième export complet a réussi ; le test réel de la future liste Gnouf reste à effectuer après sa création. Les 10 tests du banc de validation passent, y compris le maintien de la nouvelle liste cible sans altérer la comparaison historique. Ces tests sont fictifs, sans appel Google. Pas de modification des fonctionnalités Gnouf, d’OAuth en production, d’hébergement distant, de push ou de publication durant cette préparation.
