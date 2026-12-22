# Lot 5A — Stabilisation locale

Branche `codex/stabilisation-lot5a`, base publiée `95a7eaf` (code du Lot 4 `97d61b7`). Arbre initial : uniquement `poc/` et `docs/Google-Maps-Integration.md` non suivis, préservés et exclus de ce commit. Aucun push ni publication de ce lot.

## Analyse de départ

Les **56 tests métier et 82 parcours Chromium/WebKit** passent avant modification. Le code confirme trois problèmes : le garde `run()` peut abandonner une action, `featureCommit()` refuse une écriture en cours, et plusieurs composants préparent des états complets depuis des props devenues anciennes. Les boucles d’attente locales ne forment pas une file commune.

La sauvegarde automatique attendait 350 ms et dépendait des changements React/navigation, sans tentative dédiée sur `pagehide`/`visibilitychange`. Le statut se déduisait d’un booléen et pouvait manquer de précision après erreur ou ajout de photo. Enfin, la classification des événements ne comparait pas la référence `place` d’une expérience : un changement d’adresse sans changement du texte libre pouvait devenir une correction au lieu d’un bonus.

## C1 — File de mutations

`mutation-queue.ts` fournit une FIFO par instance de l’application. Une erreur est renvoyée à son appelant sans casser la suite. Les doubles validations d’un même formulaire en vol partagent une opération ; deux actions ordinaires successives ne sont pas fusionnées. Les contrôles IndexedDB de révision et de date restent actifs pour les autres fenêtres : un conflit externe est signalé, sans écrasement automatique.

`run`, les photos, `featureCommit`, les brouillons, la sauvegarde et la récupération empruntent cette file. Les modifications d’envies, souvenirs, classements, quêtes, organisations, lieux et corbeilles deviennent des fonctions calculées sur l’état courant **au moment de leur exécution**. Les exports et récupérations lisent également l’état courant à leur tour. Les modifications de classement filtré se recomposent sur ses rangs actuels, en conservant les éléments masqués.

Le compteur d’activité tient compte des opérations visibles en attente : la fin d’une écriture ne réactive pas prématurément l’interface si une autre reste engagée. La mise à jour PWA attend son tour ; elle reste masquée pendant les formulaires non protégés, comme auparavant.

## C2 — Dernières saisies

Le formulaire tient une référence synchrone de la dernière saisie, une session et une révision. La tentative automatique démarre après 200 ms et immédiatement sur `pagehide` ou passage du document à l’état masqué. Une même révision déjà en vol n’est pas écrite deux fois. Une ancienne tentative ne peut pas recréer le brouillon après validation ou fermeture du formulaire.

La navigation attend les photos en cours et la confirmation de la dernière révision. Une erreur conserve la saisie et le dernier brouillon valide ; une nouvelle tentative reste possible. Si une nouvelle saisie survient pendant une écriture, elle n’est pas annoncée enregistrée par la réussite de la révision précédente.

Un test de décodage photo volontairement suspendu a montré que la note récente pouvait attendre derrière ce traitement. L’import protège désormais le brouillon de texte avant la conversion des fichiers, puis enregistre les photos prêtes. Ce test a échoué avant la correction (note encore absente du brouillon), puis passé sur Chromium et WebKit. La suspension du décodage est simulée avec un vrai PNG synthétique ; elle ne prétend pas valider le décodage HEIC sur appareil.

Le statut distingue modifications en attente, écriture, confirmation locale, photos en cours et échec. **« Brouillon enregistré sur cet appareil » apparaît après la résolution de l’écriture**, pas après sa simple programmation. Ce n’est ni une sauvegarde externe ni une promesse de survie à la perte du téléphone.

Limite incontournable : iOS peut arrêter le processus sans laisser finir une opération asynchrone ou sans émettre les événements attendus. La fenêtre est réduite, pas supprimée. Les fichiers encore en décodage ne sont pas déclarés sauvegardés ; lors du retour/fin de traitement en arrière-plan, une nouvelle tentative protège les photos prêtes. Attendre la confirmation avant une fermeture volontaire reste nécessaire.

## C8 — Adresse et bonus

La référence `place` entre maintenant dans les champs de bonus comparés par `recordTransition`. Ajouter une adresse à une expérience sans texte de localisation peut ajouter son bonus de 20 % ; remplacer une adresse par une autre ne le double pas ; retirer la dernière localisation retire uniquement ce bonus. Ces opérations sont des événements `bonus`, y compris un delta nul, sans nouvelle réalisation ni influence supplémentaire. Les ordinaux et les autres règles sont inchangés.

## Conservation et périmètre

Ni schéma ni base Dexie, origine, chemin, photos, sauvegardes, seuils, coefficients ou avatars acquis ne changent dans ce lot. Les transactions existantes et la protection des références (brouillons, corbeilles et points) restent utilisées. Pas d’optimisation de nettoyage photo ou de checkpoint XP avant les mesures prévues dans les lots suivants.

La courbe Longue à 10 000 XP et les répétitions à 10 % sont validées pour **5B**, avec migration préalable ; elles ne sont pas activées ici. [Plan des décisions](Consolidation-Plan.md). Le deuxième export Maps n’a pas été exécuté d’après les fichiers disponibles : [constat réel](Maps-Deuxieme-Export-Constat.md). Aucun retrait du carnet manuel ni intégration définitive Maps.

## Validation et recette

**Résultats finaux : 60/60 tests métier et 92/92 parcours Chromium/WebKit**, TypeScript et build réussis. Une première régression de 90 parcours passait ; le cas supplémentaire de décodage lent a ensuite échoué avant correction, puis les dix parcours ciblés ont passé et la suite finale de 92 a été réexécutée avec succès. Les deux erreurs initiales d’un nouveau scénario provenaient du libellé de bouton utilisé par le test, corrigé pour la commande existante.

Nouveaux contrôles : FIFO, reprise après rejet, validation unique en vol, changements d’adresse/bonus, note zéro + photo + navigation, événements de cycle de vie simulés, échec puis nouvelle tentative, texte protégé avant décodage lent et deux soumissions immédiates. Les anciens parcours de sauvegarde ZIP complète/fractionnée, restauration interrompue, migrations historiques, récupération des photos/avatars, mise à jour PWA et sous-chemin hors connexion passent. Aucune donnée personnelle utilisée dans les essais.

Commandes exécutées : `node --test tests/*.mjs`, `node node_modules/typescript/bin/tsc`, `node node_modules/vite/bin/vite.js build`, `node precache.mjs`, `node node_modules/@playwright/test/cli.js test --workers=2`. Avertissement de taille préexistant : module application d’environ 507 ko et module commun de 333 ko minifiés. Aucune nouvelle dépendance. Prévisualisation sur [la même adresse locale](http://127.0.0.1:4173/), en appliquant **Mettre à jour** quand proposé, sans effacer les données. Capture mobile WebKit du brouillon avec données fictives conservée pour la revue.

Recette physique à effectuer sur une session d’essai dans la PWA iPhone : saisir une note et un récit, joindre une photo, changer rapidement d’onglet, rouvrir le brouillon ; revenir à l’accueil puis rouvrir ; fermer volontairement après confirmation ; essayer une fermeture forcée avant confirmation en notant la dernière saisie réellement retrouvée. Tester aussi capture/photothèque et une image HEIC réelle. Exporter un ZIP dans Fichiers puis restaurer une copie sur une session d’essai. Conserver l’archive originale. Ne pas effacer l’installation contenant le voyage réel.

Les événements de cycle de vie des tests sont déclenchés dans un navigateur : ils ne démontrent ni un arrêt forcé iOS, ni le clavier, la capture ou les HEIC d’un vrai iPhone. Les tests de gros volumes avec milliers de vrais fichiers synthétiques restent au Lot 6C. Le Lot 5A est présenté pour recette locale ; sa publication nécessite la validation du propriétaire.
