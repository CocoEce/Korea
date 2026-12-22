# Google Maps — cadrage avant développement

> Évolution après validation de ce cadrage : [le deuxième export réel a réussi](Maps-Deuxieme-Export-Resultat.md). Le propriétaire demande une liste Gnouf (pas encore créée), l’automatisation quotidienne et un secours manuel, en conservant le fond Google. Voir [les prérequis OAuth, Corée et hébergement](Maps-OAuth-Hebergement.md). Le présent document conserve l’analyse initiale.

## État constaté

Source actuelle : branche `codex/favoris-avatars`, commit `8e42edd`, après le Lot 5B. Données version 6, règles version 2, écritures sérialisées et points de récupération. Les favoris et le choix des anciennes évolutions font partie de cette base.

Le POC est présent dans `poc/maps-portability`. Lecture locale des seuls indicateurs nécessaires : état READY, un export réel, accès TIME_BASED ; `second-test.json` indique `executed: false`, sans rapport de deuxième export. Le rapport géographique confirme 8 lieux positionnés sur 8, 9 requêtes et 8 correspondances contrôlées. Aucun nouvel export ni appel Maps n’a été exécuté pendant ce cadrage. Les tests de variations restent des simulations, distinctes de la validation réelle du renouvellement et des différences entre exports.

Le dossier d’architecture précédent existe dans `docs/Google-Maps-Integration.md`, mais ses descriptions du schéma 5 et de l’influence nulle sont historiques : le schéma est maintenant 6 et la contribution Maps est déjà préparée à 0,05 unité Culture, plafonnée à 10 % par fenêtre, avec paliers en attente. L’ancien carnet conserve ses règles manuelles tant que sa migration n’est pas approuvée et testée.

## Méthode recommandée et limites

Réutiliser le client Data Portability `saved.collections`, le parseur CSV, la comparaison des états et le résolveur du POC : export complet → URL originale → resolveMapsUrls → Place ID → Place Details Essentials (`id,location,attributions`). Ne pas extraire les coordonnées du centre de la carte, ni sélectionner un résultat ambigu, ni recourir au scraping. Les URL sont résolues par lots d’au plus 20.

La synchronisation est un export différé, pas une API de lecture instantanée des listes. Avec un accès temporel valide, Google autorise un export toutes les 24 heures ; un job peut durer de quelques minutes à plusieurs jours. Déclencher à l’ouverture quand le délai le permet, afficher le job en cours et la prochaine date autorisée, puis reprendre sans bloquer le carnet. Le mode OAuth Testing ne valide pas six mois d’autonomie : Google indique une expiration à sept jours et réserve le renouvellement au statut In production. La disponibilité pour ce compte français pendant le séjour en Corée reste à confirmer ; aucun succès local en France ne la démontre.

Le deuxième export réel, son renouvellement et sa comparaison sont donc le premier jalon. Une comparaison inchangée n’attestera pas de vrais ajouts/retraits. Aucun import de secours manuel, Takeout ou autre mécanisme ne sera substitué sans présenter ses limites et obtenir la décision du propriétaire.

## Architecture proposée

- Frontend conservé sur GitHub Pages et `/Korea/`. Maps JavaScript API pour le fond, marqueurs personnalisés et regroupement. Carte par défaut ; liste locale lorsque le réseau ou Google est indisponible. Chargement de Google limité à l’onglet Carte.
- Un microservice Cloud Run pour OAuth, export, résolution et livraison du résultat. Secrets OAuth et refresh tokens restent côté serveur. Les jobs longs utilisent un état durable et une reprise par Cloud Tasks ; Firestore conserve les connexions/jobs et Secret Manager les secrets. Aucun déploiement ou activation de ces services avant validation explicite.
- Une clé navigateur Maps JavaScript, publique par conception, restreinte au site et à cette seule API ; une clé serveur distincte et restreinte pour résolution/Details. Aucun secret serveur dans Vite, les ZIP ou Git. Échange de session adapté à Safari sans dépendre de cookies tiers.
- IndexedDB reste l’autorité des annotations, notes /20, tags, photos, souvenirs et XP. Le backend ne reçoit pas ces données personnelles Gnouf. Déconnexion et révocation prévues.
- Modèle permanent : identifiant local, identités Google connues et alias, listes à identifiants stables, appartenances, nom/couleur/règle XP de chaque liste, provenance et horodatages. Une seule liste connectée visible en V1 ; les futures listes ne sont pas activées. Un CID sans correspondance forte n’est pas fusionné par son seul nom.
- Résultat de synchronisation versionné et complet, appliqué atomiquement : 10 XP par identité éligible active, une seule fois entre toutes les appartenances. Retrait seulement après export complet et sélection non ambiguë ; archive des annotations et liens aux souvenirs. Aucun retrait sur erreur, export partiel ou liste manquante. Historique existant utilisé pour tous les mouvements.
- Migration récupérable du carnet manuel : point avant migration, rapprochement proposé sur identité forte, préservation des fiches non appariées. Ne pas payer deux fois le même lieu en conservant simultanément son ancien crédit et son nouveau crédit Maps. Présenter le bilan du transfert de crédit avant application ; ne pas assimiler automatiquement une ville ou un quartier à une adresse.

Conserver de l’onglet actuel : notes, photos, commentaires, tags, relations aux expériences, fiches, filtres pertinents et tris. Séparer les métadonnées utilisateur/importées des enrichissements Places. Les coordonnées Places ont leur propre cache avec provenance, acquisition et expiration, sans entrer dans les sauvegardes permanentes ou les exports lisibles. Purger même hors ligne les données expirées ; afficher les lieux sans position plutôt qu’inventer une coordonnée. Les coordonnées explicitement fournies par l’utilisateur ont une provenance indépendante.

## Conditions et coût prévisionnel

Les conditions EEE limitent l’utilisation avec une carte des données Places aux coordonnées et Place IDs ; ne pas prendre les noms, adresses ou avis Places comme carnet permanent. Les noms et annotations de l’export personnel restent séparés de Places. Le cache latitude/longitude Places est limité à 30 jours ; les Place IDs bénéficient d’une exception de conservation. Attributions Google et des fournisseurs conservées et affichées. Vérifier également les obligations propres à Data Portability avant production.

Hypothèse individuelle : 300 lieux, 10 ouvertures de carte par jour, 30 jours par mois. Environ 300 chargements Dynamic Maps/mois, 15 lots de résolution et 300 Details pour le premier import ; exports au plus quotidiens, résolution et Details réservés aux identités nouvelles et au renouvellement des coordonnées expirées. Sans changement, comparer les identités avant tout enrichissement. Pas de Text Search, avis ou photos Places.

Tarification consultée : Dynamic Maps et Details Essentials disposent chacun d’une franchise de 10 000 événements/mois ; résolution URLs sans frais selon le SKU IDs Only. Dans cette hypothèse, les appels Maps devraient rester dans les franchises disponibles du compte, sans garantie de facture nulle. Dynamic Maps au-delà : 7 USD/1 000 au premier palier. Le backend, le stockage, les tâches, les secrets, les builds et les logs ont des coûts distincts : estimation préliminaire faible pour une personne, à chiffrer selon région et configuration avant activation. Plafonds de requêtes, instances limitées et alertes nécessaires ; une alerte budgétaire n’est pas un arrêt de facturation garanti. Aucun appel potentiellement payant autorisé par la seule publication Pages.

## Lots et décisions

1. Valider ce cadrage et la liste unique ; reprendre le deuxième test réel dans le POC existant, sans appel Places payant. Réautorisation utilisateur seulement si nécessaire.
2. Développer localement le modèle multi-appartenances, le moteur d’import complet, les XP et la migration non destructive ; tests fictifs explicitement identifiés.
3. Développer localement le client de synchronisation et le microservice, avec services simulés. Valider séparément les services distants, la région, les règles OAuth et le budget avant leur création.
4. Intégrer le fond Google, les marqueurs regroupés, fiches, filtres, tris et repli liste ; essais réels limités au budget autorisé, puis recette Safari/PWA sur iPhone.
5. Sauvegardes, restauration, erreurs, cache expiré hors ligne, réimport identique, doublons, suppressions, plusieurs listes simulées et paliers multiples. Après validation technique, push des sources publiques et publication Pages, autorisés par le dernier message ; aucune archive personnelle, clé serveur ou donnée du POC n’est publiée.

La demande jointe exige de présenter ce cadrage puis d’attendre validation avant développement. L’accord de publication finale est enregistré ; il n’active pas de backend payant et ne supprime pas cette étape de validation.

## Documentation officielle consultée

- [Data Portability et accès temporel](https://developers.google.com/data-portability/user-guide/introduction)
- [Restrictions OAuth et mode Testing](https://developers.google.com/data-portability/user-guide/configure-oauth)
- [Durée et suivi des exports](https://developers.google.com/data-portability/user-guide/methods)
- [Résolution des URLs](https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api)
- [Prix de la résolution](https://developers.google.com/maps/ai/maps-experience-agent-tools)
- [Tarifs Maps](https://developers.google.com/maps/billing-and-pricing/pricing)
- [Conditions EEE](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms)
- [Conservation et attribution Places](https://developers.google.com/maps/documentation/places/web-service/policies)
