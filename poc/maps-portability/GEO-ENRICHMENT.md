# Étude d'enrichissement géographique — POC indépendant

Étude documentaire initiale vérifiée le 21 décembre 2026, puis test réel exécuté après accord explicite de l'utilisateur avec une Maps Demo Key. **Bilan : 8/8 URL résolues, 8/8 positions reçues, 9 requêtes API réussies et 8/8 correspondances contrôlées dans Google Maps.** Aucun secours payant ni nouvel export Data Portability. L'application Gnouf et le registre XP restent inchangés.

## Constat sur les données locales

Les 349 URLs des sept collections locales ont été examinées, dont les huit URLs de la liste de test. Toutes sont des URLs longues `/maps/place/.../data=...`, avec une paire d'identifiants hexadécimaux. Aucune ne contient de latitude/longitude explicite, de centre de carte `@lat,lng`, de paramètre de requête géographique ou de Place ID explicite. Les seuls types de jetons observés sont `!4m`, `!3m` et `!1s`.

Les CID restent des chaînes décimales : ils dépassent la précision entière sûre de JavaScript. Le CID n'est pas une latitude/longitude et ne fournit pas, à lui seul, de coordonnées calculables. Ne pas essayer de fabriquer un Place ID par un encodage arbitraire du CID.

Pour d'autres exports : des colonnes explicites latitude/longitude valides ou une paire de coordonnées de lieu dans l'URL constituent des sources possibles, à distinguer d'un centre de vue `@lat,lng`, `ll` ou `center`. Une requête de recherche `q`/`query` n'est pas, à elle seule, une preuve de position du lieu. Ne jamais positionner un lieu à partir du centre d'une carte ou de sa proximité supposée avec les autres étapes.

Les détails personnels et le plan contenant les huit URLs restent hors dépôt : `geo-audit-private.json`, `geo-audit-all-private.json`, `geo-test-plan-private.json` et `geo-study-private.md`, dans le dossier privé du POC.

## Voie recommandée : résoudre l'URL avant de rechercher le nom

La documentation actuelle propose **Maps Tools Resolution API**, service de Maps Experience agent tools. `POST https://mapstools.googleapis.com/v1:resolveMapsUrls` accepte jusqu'à vingt URLs de lieux uniques et renvoie des ressources `places/PLACE_ID`. Il s'agit d'une résolution officielle d'URL, et non d'un endpoint Places acceptant un CID numérique nu. Les formats `/maps/place/...` sont documentés ; le succès sur les anciens liens exportés reste à mesurer. [Référence REST](https://developers.google.com/maps/ai/maps-experience-agent-tools/reference/rest/v1/TopLevel/resolveMapsUrls).

Un lot de huit URLs tient dans une requête. La réponse garde l'ordre d'entrée ; les échecs individuels sont signalés dans `failedRequests`. Aucun résultat manquant ne doit être remplacé par une recherche implicite. La documentation indique 600 requêtes par minute par projet, vingt éléments au maximum par lot, et une tarification à zéro sous le SKU IDs Only. Il faut une configuration Maps distincte : API activée et clé restreinte, ou OAuth adapté ; le jeton Data Portability existant ne convient pas. [Guide Resolution API](https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api).

Pour chaque Place ID effectivement résolu, demander ensuite Place Details (New), avec le masque fixe `id,location,attributions`. `location` appartient au niveau Essentials ; ajouter `displayName` ferait passer Place Details au niveau Pro. Ne demander ni avis, ni photos, ni horaires. Une coordonnée de ville ou de zone sera un point représentatif, pas la position d'une visite ni nécessairement l'entrée d'un établissement. [Place Details et classement des champs](https://developers.google.com/maps/documentation/places/web-service/place-details).

Les Place IDs sont opaques, peuvent changer, et un lieu peut en avoir plusieurs. Conserver l'association avec le CID et l'URL de l'export, plutôt que remplacer l'identité source. Les guides recommandent de rafraîchir les IDs de plus de douze mois. [Guide des Place IDs](https://developers.google.com/maps/documentation/places/web-service/place-id).

## Recherche de secours et ambiguïtés

Si une URL échoue, proposer une recherche **Text Search (New)** séparément autorisée. Utiliser le titre original, puis uniquement le pays, la commune ou l'adresse réellement disponibles ou confirmés. Un contexte français peut être une hypothèse de recherche, pas une preuve d'identité ; le nom de la liste ne définit pas une région.

Masque proposé : `places.id,places.displayName,places.formattedAddress,places.location,places.types,places.googleMapsUri,places.attributions,nextPageToken`, avec `pageSize: 5` et aucune pagination automatique. Ce masque relève de Text Search Pro. Sans zone explicite, Google applique un biais IP ; le serveur local ne doit pas décider involontairement du pays recherché. `regionCode` ne remplace pas une preuve d'identité. [Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search).

Règle de décision proposée :

- Résolution de l'URL source réussie : rattachement au Place ID retourné, avec contrôle du format, des erreurs et des coordonnées. Les huit premiers cas seront également revus manuellement pour évaluer la qualité.
- Recherche textuelle : si le lien `googleMapsUri` retourné expose le même CID, cet accord d'identifiants peut confirmer le rapprochement. L'API ne garantit pas la présence du CID dans ce lien.
- Sans accord d'identifiants, garder le statut « à confirmer », même si la recherche ne retourne qu'un résultat. Montrer les candidats et leur contexte, sans pré-sélection ni marqueur validé. Plusieurs candidats plausibles restent « ambigus » jusqu'au choix explicite de l'utilisateur.
- Une vérification humaine réutilise le lien source Google Maps et les propositions officielles ; aucun scraping de page ou endpoint interne. Les homonymes, les zones administratives et les changements de lieu restent des cas à traiter.

## Coûts et quotas

Tarifs mondiaux publics consultés, en USD hors taxes, premier palier payant après franchise :

| Opération                                         | Franchise mensuelle du SKU | Prix pour 1 000 au-delà |
| ------------------------------------------------- | -------------------------- | ----------------------- |
| Resolution API / Text Search Essentials IDs Only  | Usage sans frais illimité  | 0 USD                   |
| Place Details Essentials (`location`)             | 10 000                     | 5 USD                   |
| Text Search Pro (recherche avec contexte lisible) | 5 000                      | 32 USD                  |

Les franchises et paliers tiennent compte de l'usage des projets rattachés au compte de facturation. La consommation actuelle de ce compte n'a pas été vérifiée. Le premier test représente un lot de résolution et au plus huit Details : 0 USD si la franchise reste disponible, sinon environ **0,04 USD** pour les huit Details. Le secours, s'il est autorisé ensuite, ajoute au maximum huit recherches Pro, soit **0,256 USD** hors franchise ; les coordonnées étant déjà dans ces réponses, aucun Details supplémentaire n'est nécessaire pour ces candidats. Total indicatif des deux phases : au plus **0,296 USD**, sans répétition ni pagination. [Grille officielle](https://developers.google.com/maps/billing-and-pricing/pricing).

Places applique des quotas par méthode et par projet ; leurs valeurs effectives sont à lire dans la console avant exécution. Une alerte de budget ne bloque pas la facturation. Le futur exécuteur devra imposer un nombre de requêtes, un masque autorisé, une cadence basse et un arrêt avant tout dépassement ; le budget proposé de la phase initiale est de **0,10 USD hors taxes**, jamais accepté implicitement. [Limites et facturation](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing).

## Stockage et affichage en Europe

Le régime applicable dépend de l'adresse du compte de facturation, à vérifier ; être physiquement en France ou en Corée ne suffit pas à le déterminer. Les nouvelles intégrations liées à une facturation EEE sont concernées par les conditions EEE entrées en vigueur le 8 juillet 2025. [Périmètre EEE](https://developers.google.com/maps/comms/eea/places).

Les conditions spécifiques EEE §15 distinguent les données : latitude, longitude et Place ID peuvent accompagner une carte ; les autres contenus Places API ne doivent pas y être associés, même à côté d'une carte. Les coordonnées Places peuvent être mises en cache au plus trente jours, puis supprimées. Les obligations d'attribution restent applicables. [Conditions EEE actuelles](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms).

Conséquence proposée pour Leaflet/OpenStreetMap : afficher les points et Place IDs autorisés, conserver la provenance distincte des titres/notes importés via Data Portability, et ne pas recopier des adresses, noms commerciaux ou avis Places dans les popups. La qualification des contenus importés et leur association aux marqueurs reste à confirmer avant intégration définitive ; l'exception relative aux coordonnées n'autorise pas toute combinaison de contenus. Pour comparer des candidats, utiliser une vue sans carte ; Places UI Kit constitue une autre voie pour un affichage riche cartographique autorisé par ses propres règles. Le cas hors EEE doit être étudié séparément, les politiques générales exigeant normalement une carte Google pour les résultats Places cartographiés. [Guide EEE](https://developers.google.com/maps/comms/eea/places), [politiques Places](https://developers.google.com/maps/documentation/places/web-service/policies).

Les usages EEE permis incluent notamment l'association de notes à des lieux et les points d'intérêt d'un jeu, ce qui correspond à l'orientation envisagée pour Gnouf, sous réserve des autres clauses. [Usages autorisés](https://cloud.google.com/terms/maps-platform/eea-places-api-permitted-uses).

Les conditions générales interdisent notamment l'utilisation des coordonnées Places pour une analyse point-dans-polygone. Ne pas en déduire automatiquement des quartiers ou des récompenses géographiques ; enregistrer un lieu dans Maps n'atteste pas non plus une visite. [Restrictions EEE §3.3.2](https://cloud.google.com/terms/maps-platform/eea).

Les Place IDs peuvent être conservés durablement ; ne pas appliquer cette exception aux réponses Places complètes. Prévoir un cache séparé avec `source`, `fetchedAt`, `expiresAt`, attribution et purge, y compris dans les sauvegardes/exportations. Ne pas faire entrer des coordonnées Places expirées dans une sauvegarde permanente du carnet ou dans le précache PWA. Un écran hors connexion ne devra plus utiliser les coordonnées devenues périmées. [Règles de cache](https://developers.google.com/maps/documentation/places/web-service/policies).

Maps Experience agent tools possède aussi ses conditions propres ; les règles de Grounded Output ne doivent pas être interprétées comme une permission générale d'extraire ou de conserver tous les résultats. Le test proposé se limite au résolveur REST et aux Place IDs, sans résumé génératif ni appel `search_places`. [Conditions et usage des agent tools](https://developers.google.com/maps/ai/maps-experience-agent-tools).

## Protocole des huit lieux : validé et exécuté

1. Vérifier la facturation EEE ou hors EEE et la franchise restante ; obtenir l'accord sur le lot et le plafond de la phase initiale. Garder les nouvelles clés côté serveur local, hors Git ; ne pas modifier le scope OAuth Data Portability.
2. Envoyer une seule requête `resolveMapsUrls` avec les huit URLs privées déjà importées. Enregistrer huit résultats alignés avec les CID d'origine : résolu ou échec, sans recherche de secours implicite.
3. Envoyer au plus huit Details, uniquement pour les succès, masque `id,location,attributions`. Valider les bornes GPS, l'attribution et l'expiration du cache. Arrêter en cas d'erreur, plutôt que multiplier les tentatives dans ce premier essai.
4. Revoir visuellement les huit liens source et les points proposés. Distinguer une commune d'un établissement précis ; aucun point ne constitue une preuve de visite ni un déclencheur XP.
5. Présenter le bilan : taux URL→ID, taux ID→GPS, cas ambigus, nombre réel de requêtes, estimation/facturation observée et durée de conservation. Répéter une lecture locale pour vérifier l'absence de requêtes ou de crédit XP supplémentaire.
6. S'il reste des échecs, soumettre une phase Text Search bornée, avec ses coûts et sa vue de confirmation. Ne jamais prendre automatiquement le premier résultat.

Critère de réussite : tous les lieux affichés correspondent à une identité résolue depuis l'URL ou explicitement confirmée, aucune ambiguïté masquée, coordonnées sourcées et non expirées, aucune requête hors lot approuvé. Huit correspondances correctes seraient un succès du test ; un échec explicite vaut mieux qu'un faux point sur la carte.

Pour la future architecture, proposer un connecteur local ou serveur séparé qui conserve les identités source et le mapping des Place IDs, gère les validations et le cache expirant. La PWA consomme uniquement les données autorisées et fraîches. Aucune intégration dans Gnouf n'a été effectuée. Le test Demo est limité au POC local ; les coordonnées sont conservées sept jours dans un cache distinct, sans copie dans les CSV ou les rapports permanents. Le bilan individuel reste privé dans `geo-test-result-private.json`.
