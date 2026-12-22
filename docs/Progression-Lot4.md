# Lot 4 — Progression, proposition locale

> Rapport historique du Lot 4, encore représentatif de la version publiée. La courbe **Longue 10 000 XP, exposant 1,9** et les répétitions à 10 % ont depuis été validées et activées dans le [Lot 5B local](Progression-Lot5B.md), qui retire l’atelier public de la distribution. Les outils internes de simulation sont conservés. Voir [le plan actuel](Consolidation-Plan.md).

Branche `codex/progression-lot4`, code `97d61b7`, issue du Lot 3 `833912a`. Après la présentation locale, le propriétaire a autorisé le push et la publication des lots 2 à 4 pour les essais iPhone. Aucun backend ou appel Google ajouté. Le POC Maps et son deuxième export programmé restent indépendants et exclus de ce lot. Voir [Publication](Publication.md).

## Séparation des décisions

Le carnet conserve **exactement les 30 seuils actuels, de 0 à 528 XP**. Les bonus, difficultés, coefficients de répétition et règles des tampons restent inchangés. Aucun nouveau catalogue, quête ou avatar n’est ajouté au voyage.

L’atelier est une entrée Vite indépendante : [progression.html](http://127.0.0.1:4173/progression.html). Il ne charge pas `store.ts`, ne lit ni n’écrit IndexedDB, ne conserve pas ses réglages et n’appelle aucun réseau distant. Il génère des objets fictifs en mémoire. Le JSON exportable ne contient ni données personnelles ni identifiants/noms/images des futurs avatars. Le lien figure dans les réglages avancés. Le cache PWA comprend cet outil, disponible sous `/Korea/` et hors connexion après installation du cache.

## Hypothèses et résultats

26 semaines, date de départ **hypothétique** au 1er mars 2027, graine reproductible 42. Répartitions de difficulté : 25/40/25/8/2 % pour les bases 10/20/40/80/120 XP. Chaque semaine distribue ses expériences sur sept jours. La probabilité de répétition cherche une quête antérieure de la catégorie ; les numéros restent immuables et la cinquième réalisation et les suivantes rapportent zéro. Les bonus sont tirés indépendamment, puis calculés par le vrai `visitXP`, avec son arrondi final.

L’import initial optionnel de 193 lieux est une **hypothèse issue du POC**, pas une lecture ni une synchronisation réelle. Il ajoute 1 930 XP fictifs au premier jour. Les nouveaux lieux hebdomadaires sont supposés uniques, sans retrait ; le POC séparé reste responsable de tester la déduplication et la complétude d’un export. Le laboratoire ne simule pas une intégration Google prête à l’emploi.

La répétition reste volontairement limitée en XP : une base 20 sans bonus rapporte 20, puis 10, 5, 2 et 0 XP. Modifier ou supprimer une visite ne renouvelle pas cette série. Dans le profil Supérette, 22 des 260 expériences fictives rapportent zéro ; modifier la courbe des niveaux ne corrige pas cette limite. Aucun coefficient ultérieur n’est changé implicitement.

| Profil | Expériences/semaine | Répétition visée | Probabilité par bonus | Nouveaux lieux/semaine |
| --- | ---: | ---: | ---: | ---: |
| Occasionnel | 3 | 30 % | 25 % | 1 |
| Équilibré | 7 | 25 % | 60 % | 2 |
| Gastronomie | 9 | 45 % | 60 % | 2 |
| Supérette | 10 | 55 % | 45 % | 1 |
| Culture | 7 | 20 % | 60 % | 3 |
| Vie locale | 8 | 35 % | 60 % | 2 |
| Beaucoup de Maps | 7 | 25 % | 60 % | 30 |
| Photos et évaluations | 7 | 25 % | 95 % | 2 |

Trois propositions strictement croissantes : `arrondi(final × ((niveau − 1) / 29)^exposant)`. La courbe actuelle linéaire reste visible comme témoin. Les mêmes événements sont rejoués pour chaque courbe : changer les seuils ne change pas les XP gagnés.

| Courbe | Seuil niveau 30 | Exposant | Niveaux 2 / 6 / 11 / 16 / 21 / 26 |
| --- | ---: | ---: | --- |
| Douce | 7 000 | 1,3 | Voir les 30 seuils dans le JSON |
| Équilibrée | **8 000** | **1,6** | **37 / 480 / 1 456 / 2 786 / 4 415 / 6 309** |
| Longue | 10 000 | 1,9 | Voir les 30 seuils dans le JSON |

| Profil | XP quêtes | XP Maps | Actuelle | Douce | Équilibrée | Longue |
| --- | ---: | ---: | --- | --- | --- | --- |
| Occasionnel | 2 861 | 2 190 | S1 | Niv. 23 à S26 | Niv. 22 à S26 | Niv. 21 à S26 |
| Équilibré | 6 978 | 2 450 | S1 | S17 | **S21** | Niv. 29 à S26 |
| Gastronomie | 7 756 | 2 450 | S1 | S16 | S20 | S26 |
| Supérette | 6 440 | 2 190 | S1 | S21 | S25 | Niv. 27 à S26 |
| Culture | 6 685 | 2 710 | S1 | S16 | S20 | Niv. 29 à S26 |
| Vie locale | 6 926 | 2 450 | S1 | S18 | S22 | Niv. 29 à S26 |
| Beaucoup de Maps | 6 978 | 9 730 | S1 | S9 | S10 | S14 |
| Photos et évaluations | 8 226 | 2 450 | S1 | S15 | S17 | S24 |

L’atelier affiche pour chaque profil/courbe : XP par semaine (première semaine import compris), niveaux des six mois calendaires, dates des cinq évolutions, répartition XP/unités par catégorie, mélange des quatre branches aux paliers et date du niveau 30. Le sixième mois est borné à la fin des 26 semaines ; les dates sont celles du scénario, pas une prédiction d’usage réel. Aucun nom de futur avatar n’est révélé.

**Recommandation : Équilibrée, 8 000 XP, exposant 1,6**, à valider avant migration. Le profil équilibré de référence atteint le niveau 30 le **22 juillet 2027, semaine 21**, soit environ 81 % du séjour. Sensibilité supplémentaire sur les graines 1 à 20, mêmes hypothèses : niveau 30 entre S19 et S25, 20/20 avant la fin. Cette plage reflète seulement les tirages du modèle, pas les comportements humains.

Sans les 193 lieux initiaux, le même profil finit à 7 498 XP, niveau 28 : le calibrage dépend donc beaucoup de cette hypothèse. Le profil Maps intensif atteint le niveau 30 en S10. Un poids Culture réduit ne ralentit pas les XP globaux. Il n’existe pas de courbe fixe qui garantisse simultanément S21 à tous ces rythmes tout en conservant 10 XP par lieu sans plafond.

## Influence et limites à valider

La configuration active de géographie reste **zéro**. Le simulateur passe explicitement au moteur une proposition de **0,05 unité Culture par lieu**, plafonnée à **10 % des unités de quêtes** dans chacune des fenêtres historique et récente. Sans quête dans une fenêtre, son apport Maps est nul. Le plafond représente au plus 9,1 % du total d’unités après ajout ; il ne signifie pas un plafond des XP. La pondération 70 % récente / 30 % historique et Aventure → Culture restent inchangées.

Avec les quatre profils spécialisés, le dernier palier simulé reste respectivement Gastronomie, Snack, Culture et Vie locale ; le test massif ne force pas Culture. Mais **avec la courbe Équilibrée, les 1 930 XP initiaux franchissent les niveaux 6 et 11 avant toute quête**, avec le départage historique Gastronomie si aucune influence de quête n’existe. Cette conséquence est affichée dans l’atelier. Décision proposée avant une future activation : différer le choix de branche lorsqu’un palier n’a aucune influence de quête, jusqu’à une première réalisation significative. Ce changement de règle n’est pas appliqué dans ce lot ; il doit être arbitré avec la migration et l’intégration Maps.

Le moteur reçoit maintenant le poids/plafond comme paramètres pour ces essais. Il continue à préserver les choix persistés. La comparaison brute/unités/racine corrige une référence erronée à la méthode globale : l’option `sqrt` utilise bien la racine demandée. La méthode active `units` et les choix existants ne changent pas.

## Évolutions et conservation

Une nouvelle révélation apparaît après la **persistance réussie d’un choix live inédit** : personnage, surnom et décor coréen correspondant, arrivée lumineuse puis texte, fermeture manuelle ou après dix secondes visibles. Plusieurs paliers sont révélés dans l’ordre. Le panneau est intégré à la page, sans voler le focus ni bloquer la navigation. Les décors du Profil s’adaptent par fondu. Le mouvement réduit affiche directement le résultat ; le panneau met ses animations en pause quand le document est masqué.

Les choix persistés servent de preuve d’acquisition, sans nouvelle table ni drapeau fragile de lecture. Rechargement, reconstruction historique, restauration, import et refranchissement du même palier ne relancent pas la révélation. Une fermeture forcée entre sauvegarde et affichage peut donc manquer la cérémonie ; l’avatar reste dans l’album. Un remplacement de sauvegarde abandonne la file d’animation de l’ancien voyage.

En baisse d’XP, le niveau est recalculé avec la courbe active et l’avatar actif revient au plus haut choix acquis compatible avec ce niveau, ou Tourisgnouf en dessous du niveau 6. L’album et l’historique gardent tous les choix acquis. Leur remontée réutilise le même choix, sans nouveau déblocage. Ces règles existaient et sont de nouveau testées.

Le contrôle de départ a reproduit le clic de cœur intermittent du Lot 3 sous WebKit (73/74). Les mutations de l’album attendent désormais une écriture en cours et se calculent sur l’état courant, plutôt que passer par le garde qui ignorait une action concurrente. Le scénario ciblé a passé cinq reprises consécutives après ce changement.

## Migration et validation avant activation

Aucune migration dans ce lot : seuils et poids actif sont conservés, schéma/Dexie/origine/chemin/photos/sauvegardes inchangés. Après choix de la courbe, préparer une version explicite de règles dans la sauvegarde, un point de récupération, un aperçu ancien/nouveau niveau et une migration idempotente. Ne pas convertir les XP ni recalculer les anciens choix d’avatars. Conserver les choix acquis même si leur niveau de palier n’est plus atteint avec les nouveaux seuils. Tester les anciens ZIP, restaurations, conflits et retours arrière avant d’activer.

Implémentation : `progression-config.ts`, `progression-simulation.ts`, `progression-lab.tsx` et son CSS ; `evolution-events.ts`, `evolution-reveal.tsx` et son CSS ; adaptation bornée du moteur d’avatars, du Profil et du point de persistance. Aucune nouvelle dépendance. L’ancien `npm run simulate` est conservé. `npm run simulate:progression` génère un rapport Markdown et un JSON fictif dans `simulation-output/`, ignoré par Git.

Validation finale : **56/56 tests métier et 82/82 parcours Chromium/WebKit**, TypeScript et build réussis. L’ancien simulateur et le nouveau rapport CLI s’exécutent. Contrôles nouveaux : reproductibilité, soldes XP, 30 seuils stricts, six mois, dates non inventées, méthodes d’influence, limites Culture, branches spécialisées, révélation après acquisition seulement, multi-paliers, rétrogradation/restauration sans répétition, laboratoire sans base personnelle ni requête distante, export JSON, 320 px et `/Korea/progression.html` hors connexion.

Le service worker distingue maintenant les deux entrées HTML connues ; auparavant il ramenait toute navigation au carnet. La navigation du carnet conserve son comportement. Pour un cache ancien, ouvrir d’abord le carnet et appliquer **Mettre à jour** avant d’ouvrir l’atelier. Ne pas effacer les données ni changer d’origine.

Captures WebKit de l’atelier avec données fictives. Le build répartit le code entre l’application (environ 505 ko), le module commun (333 ko) et l’atelier (14 ko), minifiés ; l’avertissement antérieur de taille reste présent. Les essais Chromium/WebKit ne valent pas une recette sur iPhone physique : vérifier sur appareil la révélation, sa reprise au premier plan, le défilement, le curseur et les tableaux.

Validation du propriétaire requise avant activation des seuils, modification du départage sans influence ou Lot 5. La publication du frontend de test est autorisée ; la proposition à 8 000 XP n’est pas appliquée au carnet réel.
