# Icônes iPhone liées aux avatars

Extension locale sur `develop/fiabilite-carnet`. Publication GitHub Pages autorisée ensuite par le propriétaire ; voir [Publication](Publication.md). Le propriétaire a choisi de laisser le lancement via Raccourcis **non validé**, faute de test sur un iPhone réel pour cette passe.

## Fonctionnement livré

Dans Profil, ouvrir le détail discret **Icône iPhone**, sous le nom de l’avatar. L’aperçu correspond à l’avatar actif. **Mes icônes obtenues** permet de choisir uniquement parmi les avatars déjà acquis ; Tourisgnouf est disponible dès le départ. Une rétrogradation affiche son avatar courant tout en conservant la collection déjà obtenue.

Le téléchargement et le partage utilisent les PNG originaux fournis dans le ZIP, sans recomposition ni redimensionnement à la volée. L’image est préparée avant le geste de partage, pour conserver l’activation utilisateur. Si le partage de fichier est indisponible ou échoue, un téléchargement PNG reste disponible. L’annulation du partage n’affiche pas d’erreur. Une ouverture de l’image seule est également proposée. Les liens de téléchargement/ouverture utilisent une URL Blob locale, sans naviguer vers une URL Gnouf ou lancer une autre session de l’application.

Les 21 PNG sont disponibles hors connexion après l’installation complète du cache. Les assets sont publics, comme les avatars. L’interface ne propose aucun nom, aperçu ou téléchargement d’une branche non obtenue, y compris les autres avatars du même palier. Il ne s’agit pas d’un secret cryptographique.

Le déblocage est déduit des choix persistés du moteur d’avatars, par `avatarId`. Aucun état de progression supplémentaire n’est créé. Télécharger une icône n’écrit pas dans IndexedDB, ne donne aucun XP, ne modifie aucun choix d’évolution et ne remplace pas un rappel de sauvegarde. Les icônes acquises réapparaissent après rechargement ou restauration d’une sauvegarde contenant ces choix.

## Limite importante : Raccourcis et les souvenirs

[Apple documente](https://support.apple.com/guide/shortcuts/apd735880972/ios) le choix d’une photo ou d’un fichier pour personnaliser l’icône d’un raccourci ajouté à l’écran d’accueil. Cela confirme la personnalisation graphique, pas l’ouverture de l’instance PWA souhaitée.

[WebKit documente](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/) que les données du site ne sont pas partagées après création de la web app. La [présentation Apple sur les web apps](https://developer.apple.com/videos/play/wwdc2023/10120/) précise également que le stockage et les cookies d’une PWA iOS sont séparés du navigateur. Ouvrir simplement une URL HTTPS ne constitue donc pas une preuve d’accès au carnet de la PWA installée.

Le schéma `webapp://` rencontré dans un [exemple communautaire](https://scrawlit.com/blog/ios-18-pwa) n’est pas une garantie documentée par Apple. Aucune URL de lancement expérimentale, aucun raccourci importable, aucune redirection vers Safari et aucune procédure de lancement ne sont activés dans l’application. Le panneau précise que cette partie reste non validée et invite à utiliser l’icône installée d’origine pour accéder aux souvenirs.

**Ne pas désinstaller la PWA, supprimer son icône d’installation ou effacer les données du site pour essayer une autre image.** Enregistrer un PNG ne remplace pas automatiquement l’icône système d’une PWA déjà installée. Les icônes d’installation actuelles restent inchangées ; l’option facultative de remplacer l’icône Tourisgnouf à la nouvelle installation n’a pas été appliquée.

## Recette physique avant activation future

Cette recette reste à faire, sans publication préalable implicite. Utiliser une PWA de test à une adresse stable, avec données fictives, ou une sauvegarde vérifiée avant tout essai sur le carnet réel.

1. Noter le modèle d’iPhone, sa version d’iOS et l’adresse exacte de l’instance installée. Ne pas mélanger deux installations de Gnouf.
2. Depuis l’icône originale de la PWA, enregistrer un souvenir et une photo fictifs. Noter le nombre de souvenirs, les XP et un élément permettant de reconnaître sans ambiguïté ce carnet.
3. Vérifier si **Ouvrir l’app** dans Raccourcis permet réellement de sélectionner cette instance. Si aucune méthode fiable ne permet de viser la bonne PWA, conserver le statut non validé. Ne pas remplacer silencieusement ce lancement par une URL HTTPS.
4. Ajouter le raccourci à l’écran d’accueil avec le PNG obtenu. Vérifier l’ouverture en mode autonome **et** la présence du même souvenir, de la même photo et des mêmes XP. Le mode autonome seul ne suffit pas à prouver l’identité du stockage.
5. Ajouter un second souvenir fictif depuis ce lancement puis le retrouver via l’icône originale. Refaire le contrôle après fermeture complète et en mode avion. Vérifier aussi qu’une autre PWA installée n’est pas ouverte à sa place.
6. Consigner le résultat et les versions utilisées. Tant que ces contrôles ne passent pas, les instructions de lancement doivent rester masquées. Conserver l’icône originale de la PWA même après réussite ; si l’on remplace un ancien raccourci, supprimer uniquement l’icône de ce raccourci.

Aucun de ces essais physiques n’a été réalisé ici. Playwright Chromium/WebKit ne valide ni le fonctionnement de Raccourcis iOS ni la sélection de l’instance installée.

## Fichiers de cette extension

- `public/icons/*.png`, `public/icons.json`, `src/icon-manifest.json` : les 21 images et leurs correspondances exactes ; aucun prompt, ZIP ou aperçu global du pack n’est publié.
- `src/iphone-icons.ts` : sélection pure des icônes acquises par identifiant.
- `src/iphone-icon-panel.tsx` : aperçu, collection obtenue, partage PNG, téléchargement et aide limitée au statut vérifié.
- `src/avatar-room.tsx`, `src/style.css` : intégration discrète dans le Profil.
- `package.json` : copie du manifeste public à la compilation. `precache.mjs` inclut déjà automatiquement tous les fichiers compilés, sans changement du scope ni du mécanisme de mise à jour.
- `tests/iphone-icons.mjs`, `tests/iphone-icons.spec.js` : dimensions et correspondance 1:1, confidentialité de l’interface, fichiers exacts, absence d’effets sur le carnet, partage simulé, repli, hors connexion et restauration.

Le moteur XP, les seuils, le modèle de données, les identifiants d’avatar, `manifest.id`, `start_url`, `scope`, l’origine et le nom de base IndexedDB ne sont pas modifiés par cette extension.

## Lancement local

Après compilation, `node local.mjs`, puis http://127.0.0.1:4173/. Utiliser **Mettre à jour** quand le cache est prêt. Profil → **Icône iPhone**. Ne pas effacer les données du site pour charger cette version.

Pour la recette automatisée : `npm test`, `npm run build`, puis `npm run test:mobile`. Les résultats de cette passe sont consignés dans [Validation.md](Validation.md).
