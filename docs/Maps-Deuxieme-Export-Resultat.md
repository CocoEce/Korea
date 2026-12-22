# Deuxième export réel — résultat et décisions

## Exécution réellement réussie

Demande initiée le 22 décembre 2026 à 21:47 UTC avec le POC existant et l’autorisation temporelle existante, sans nouveau consentement ni modification OAuth en production. Analyse achevée à 21:52 UTC. Deux archives téléchargées, CRC contrôlés, CSV analysés et sélection Road trip/Fait complète ; aucun échec réseau ou OAuth enregistré. Aucun appel Places et aucun XP réel attribué dans Gnouf.

| Mesure | Premier état | Deuxième état |
| --- | ---: | ---: |
| Lieux uniques Road trip + Fait | 193 | 193 |
| Doublons entre les listes au deuxième export | — | 6 |
| Solde de test indépendant | 1 930 XP simulés | 1 930 XP simulés |

Ajouts observés : **0**. Retraits observés : **0**. Modifications observées : **0**. Réapplication du même résultat : **delta simulé nul**. Aucun changement de Google Maps n’a été fabriqué pour produire un résultat positif.

Cela démontre une deuxième récupération réelle avec l’autorisation existante, la lecture complète, la stabilité de ces identités, la déduplication et l’idempotence. Cela **ne démontre pas un retrait/réajout réel**, puisque les données observées sont inchangées. Ces variations restent couvertes par les tests fictifs, explicitement distincts de cette observation.

Les deux nouveaux ZIP transitoires ont été purgés après analyse conformément au parcours du POC ; l’archive initiale reste conservée. Le rapport détaillé et les collections retenues sont dans le dossier privé local, hors Git. Aucun identifiant personnel, URL signée, jeton ou coordonnée n’est copié dans ce document.

La prochaine initiation autorisée selon la marge du POC est le **23 décembre 2026 à 21:48:02 UTC**, soit 22:48:02 à Paris. Aucune troisième demande n’est programmée ou lancée par cette livraison.

## Liste Gnouf

Aucune collection identifiée exactement comme « Gnouf » n’est présente dans le premier ou le deuxième résultat. Le premier export contient sept collections ; la recherche du nom dans les chemins, descriptions et métadonnées initiales n’a pas trouvé de référence à Gnouf. Le parcours du deuxième export conserve aussi la nouvelle liste cible si elle apparaît, sans l’ajouter artificiellement à la comparaison historique Road trip/Fait.

Le propriétaire a ensuite confirmé : **la liste Gnouf n’a pas encore été créée**. Son absence n’est donc pas assimilée à une liste complète vide et ne déclenche aucun retrait de lieux ou d’XP. L’import réel de cette liste restera à tester lorsqu’elle existera avec des lieux.

## Préférence actualisée du propriétaire

Le propriétaire privilégie une solution gratuite, facile à installer et sans nouveau compte. La proposition d’une V1 exclusivement à import manuel et fond gratuit existant a ensuite été **écartée** : il souhaite conserver la synchronisation automatique et le fond Google, et demande leurs prérequis minimaux. Aucun compromis à import uniquement manuel n’est donc développé. Le compte/projet Google Cloud existant suffit pour la solution Cloud Run proposée ; aucun compte chez un nouvel hébergeur n’est nécessaire. Les services supplémentaires restent à approuver avant activation et leur gratuité n’est pas garantie.

Une PWA iPhone fermée ne garantit pas de tâche quotidienne. Le PC peut assurer des exports tant qu’il reste disponible, mais cela ne synchronise pas silencieusement les fichiers de l’iPhone. Sans API de coordonnées autorisée, les lieux dépourvus de GPS restent consultables en liste et signalés comme non positionnables ; aucune coordonnée n’est inventée. L’architecture multi-appartenances, le dédoublonnage, les annotations locales et les règles de 10 XP restent prévus pour la V1.

Voir aussi [OAuth, Corée et hébergements examinés](Maps-OAuth-Hebergement.md). Aucun service distant, changement OAuth en production, push ou publication n’a été effectué pendant cette validation.

## Tests

Dix tests du banc POC réussis : exports incomplets refusés, sélection manquante bloquante, ajouts/retraits simulés, doublons, conservation des annotations, rejeu, délai et conservation de la nouvelle cible indépendamment de la comparaison. Les fichiers d’essai sont fictifs et aucun de ces tests ne contacte Google.
