# Validation de la consolidation, des avatars et des icônes

État testé : branche locale `develop/fiabilite-carnet`, avec les changements de consolidation, le manifeste V2 des avatars et le pack de 21 icônes fourni. Publication GitHub Pages autorisée ensuite par le propriétaire ; voir [Publication](Publication.md). Les décisions et limites sont détaillées dans [Consolidation.md](Consolidation.md).

## Résultats finaux

| Vérification | Résultat observé |
| --- | --- |
| Installation reproductible depuis le verrouillage | `npm ci` réussi |
| TypeScript | Réussi |
| Tests métier et migrations | **42/42 réussis** |
| Playwright Chromium | **26/26 réussis** |
| Playwright WebKit | **26/26 réussis** |
| Suite navigateur complète | **52/52 réussis**, environ 2 min avec deux workers |
| Sélection de couverture/export PNG WebKit répétés | Trois parcours consécutifs supplémentaires réussis |
| Production Vite + génération du service worker | Réussie |
| Décodage des 21 PNG 512 × 512 et téléchargement exact | Réussi sur les deux moteurs, sous `/Korea/`, hors connexion |
| Lancement via Raccourcis iOS dans la PWA installée | **Non validé**, instructions de lancement non activées conformément au choix du propriétaire |
| Décodage des 21 WebP en 768 × 1024 | Réussi sur les deux moteurs, sous `/Korea/`, hors connexion |
| Catalogue public et copie de démarrage | Identiques, aucune quête ajoutée |
| Manifeste source et copie publique | Identiques |
| Simulateur : trois scénarios de 26 semaines | Réussi, résultats reproductibles, cinq évolutions par scénario |
| GitHub Actions distant | Vérification demandée à la publication ; voir [Publication.md](Publication.md) |
| iPhone physique | Non testé |

L’environnement local dispose de Node ; l’installation a utilisé une CLI npm temporaire. Les commandes de compilation ont été exécutées directement avec les binaires TypeScript/Vite du projet puis `node precache.mjs`. Le workflow préparé utilise les commandes npm standards sur Node 24.

## Extension icônes iPhone

Les trois tests métier et six parcours navigateur ajoutés contrôlent la correspondance 1:1, les 21 PNG 512 × 512, les noms et aperçus obtenus uniquement, les fichiers téléchargés exacts, les données/XP inchangés, le retour après rechargement, rétrogradation et import, le cache sous `/Korea/` et l’ouverture de l’image seule. Le partage natif est simulé pour vérifier les branches succès, annulation et erreur : ce n’est pas une recette de Raccourcis ou du partage iOS physique. Aucun lien de lancement expérimental ni remplacement automatique de l’icône installée. Voir [Icones-iPhone.md](Icones-iPhone.md).

## Parcours vérifiés

- Formulaire rapide, les cinq difficultés, note zéro, date manuelle, répétitions, modification d’une expérience existante et enrichissement sans gain répété.
- Brouillon avec photos, changement de navigation, reprise après fermeture/réouverture hors ligne et erreur de stockage conservant le formulaire.
- Migration réelle IndexedDB v1, anciens ZIP et points historiques conservés. Migration des étoiles réalisées en coups de cœur distincts des envies, sans perte.
- Journal par visite, Top par moyenne, notes absentes exclues, filtres tags/coups de cœur réellement appliqués au classement, galerie et comparateur.
- Cinq tier lists de catégorie automatiques, création secondaire, sélection/rang et glisser-déposer, conservation des listes personnelles, image PNG locale.
- Tags canoniques, recherche globale sans accents, recommandations, couvertures réutilisant les blobs existants et export de consultation avec photos/CSV/GeoJSON.
- Fusion avec aperçu, identifiants de souvenirs/photos conservés, montants XP inchangés, références mises à jour et récupération immédiate.
- Adresses/quartiers/villes, parents et évaluations indépendants, découverte manuelle unique, absence de découverte implicite des parents, quartier normalisé non crédité deux fois.
- Carte avec repère manuel, clic ouvrant sa fiche, liste et liens Google Maps conservés après redémarrage hors ligne, filtres du carnet.
- Corbeille des expériences, quêtes personnelles et lieux ; restauration sans second gain ; exclusion des lieux supprimés des statistiques ; purge refusée tant que des références subsistent.
- ZIP fractionnés : parties manquantes ou mélangées refusées ; restauration complète avec photos ; erreur finale annulant la transaction sans détruire les photos actuelles.
- Point local avant import, récupération de l’état précédent avec ses photos et avatars, sans duplication des blobs.
- Paliers 6/11/16/21/26, niveau 30 sans nouvelle illustration, dominance/inversion, égalités, Aventure rattachée à Culture, plusieurs paliers dans un événement et séquence globale pour timestamps identiques.
- Choix d’avatar persistants après rechargement, suppression/restauration, rétrogradation et refranchissement ; les bonus de complétude n’ajoutent pas d’influence de réalisation ; les 21 avatars sont tous atteignables dans les fixtures.
- Mise à jour PWA pendant un brouillon photo : aucune activation forcée en édition, bouton explicite après sortie, puis souvenir et brouillon disponibles hors ligne.
- Écrans de 320, 375 et 390 px, chemins relatifs sous `/Korea/`, cache et réduction des animations.

Les tests utilisent des noms, lieux et images fictifs ou les icônes publiques de l’app. Les essais cartographiques interceptent les tuiles avec une image publique : ils vérifient l’interface et le mode dégradé, pas la disponibilité permanente du fournisseur.

## Corrections issues de la recette

La règle globale de dimension des icônes réduisait aussi le SVG de Leaflet ; le fond cartographique possède maintenant ses dimensions propres. La restauration WebKit lisait parfois l’état précédant l’export tout juste terminé : elle utilise l’état courant, en conservant la protection de révision entre fenêtres. Le téléchargement d’une tier list attend que son URL locale soit prête. Le choix de couverture dispose d’un bouton explicite distinct de l’agrandissement de photo.

L’animation de niveau n’est pas rejouée au chargement ; une restauration, un transfert de catégorie ou une fusion ne sont pas traités comme un nouvel accomplissement. Les données sources ne sont jamais effacées pour corriger une migration.

## Lecture du simulateur

| Scénario fictif | XP à 26 semaines | Niveau 30 atteint |
| --- | ---: | --- |
| Balades tranquilles | 3 350 | Semaine 6 |
| Voyage équilibré | 8 795 | Semaine 2 |
| Gastronomie et répétitions | 11 631 | Semaine 1 |

Ces résultats montrent que le seuil historique de 528 XP est bas pour un semestre avec géographie et créations libres. Il reste conservé conformément à la consigne. Aucun équilibrage définitif n’est déduit de ces fixtures : revoir les seuils après le catalogue final, avec le simulateur. Le rapport est dans `simulation-output/progression.html`, généré par `npm run simulate`, sans données du vrai carnet.

## Limites avant utilisation prolongée

Le bundle principal reste d’environ 814 ko minifiés ; Vite affiche un avertissement de taille. Le build réussit, mais un découpage supplémentaire pourra réduire le coût du premier chargement.

WebKit émulé ne remplace pas un essai Safari/PWA sur iPhone réel : clavier, partage, téléchargements multiples, photos HEIC, quota, mémoire et fermeture imposée par iOS restent à valider sur l’appareil avec une copie de sauvegarde. Les tests de milliers de photos sont volontairement reportés. La saisie d’un lieu reste en mémoire entre onglets et avertit à la fermeture ; seul le formulaire d’expérience dispose actuellement du brouillon photo persistant après arrêt forcé.

Les limites des archives et les points locaux bornés protègent les opérations, sans garantir l’espace disponible sur le téléphone. Vérifier les exports dans Fichiers et conserver une autre copie des originaux. Les points locaux ne constituent pas une sauvegarde iCloud.

Pour lancer la version compilée : `node local.mjs`, puis http://127.0.0.1:4173/. Garder la même adresse et le même navigateur. Aucun paquet supplémentaire n’est nécessaire pour ce lancement.
