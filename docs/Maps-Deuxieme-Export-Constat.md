# Constat du deuxième export Google Maps

> Mise à jour du 22 décembre 2026 à 21:52 UTC : le deuxième export réel a depuis réussi. Voir [le résultat et ses limites](Maps-Deuxieme-Export-Resultat.md). Le constat ci-dessous est conservé comme état historique avant cette exécution.

Lecture locale non destructive du dossier privé du POC lors de la préparation du Lot 5A, le 22 décembre 2026. Aucune nouvelle demande d’export, aucun appel Places et aucune écriture dans Gnouf.

## Éléments réellement présents

- État du POC : `READY`, sans erreur enregistrée.
- **Un seul export réel** figure dans les exécutions enregistrées.
- Le deuxième test est marqué **`executed: false`**.
- Aucun fichier de rapport `sync-validation-result-private.json` n’est présent.
- Le plan approuvé concerne Road trip + Fait, sans modification volontaire de Google Maps. Il reste séparé du frontend et n’est pas modifié dans ce lot.

Le délai prévu est passé au moment de cette inspection. Les fichiers ne démontrent pas la cause de la non-exécution ; une programmation ne constitue pas un résultat réussi. Aucun message d’erreur OAuth pour un deuxième job n’est disponible puisque ce job n’est pas enregistré comme lancé.

## Ce qui peut être affirmé

Le premier POC a récupéré les collections et positionné huit lieux sur huit. L’union initiale Road trip + Fait comptait 193 lieux uniques et six doublons entre listes ; les 1 930 XP correspondants sont restés une simulation indépendante. Ces observations ne démontrent pas un renouvellement réussi ni la détection réelle des changements entre deux exports.

Le deuxième export **n’est donc pas validé**. Il n’existe pas de résultat réel d’ajout, retrait, réajout ou modification à présenter. Les tests fictifs de déduplication et d’idempotence ne sont pas assimilés à cette validation réelle. Même un prochain export identique au premier ne prouverait pas un retrait/réajout, puisque le plan n’impose aucune modification des listes.

## Conséquence pour le Lot 5C

L’intégration définitive et le backend restent bloqués. Avant leur développement/déploiement : obtenir et comparer le deuxième export réel, vérifier le renouvellement, les changements réellement observés et la complétude, puis revérifier la documentation officielle actuelle sur l’éligibilité France/Corée, les quotas, la conservation et l’attribution des coordonnées, et l’enveloppe financière.

Ce constat ne renouvelle aucune affirmation réglementaire ou tarifaire des documents antérieurs. Aucun backend, nouvelle facturation ou import Takeout de secours n’est créé. Les identifiants, jetons, exports bruts, noms et notes de lieux personnels restent hors Git. Le travail de stabilisation de Gnouf se poursuit indépendamment.
