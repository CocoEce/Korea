# Backend minimal Google Maps OAuth + Data Portability + Places

Backend Node.js minimal (sans Firestore ni Cloud Scheduler) pour connecter Gnouf in Korea à un compte Google et synchroniser les listes **Gnouf** et **Gnouf à faire**.

## API Google officielles utilisées

1. **Google OAuth 2.0 (PKCE)** — scope unique `https://www.googleapis.com/auth/dataportability.saved.collections`.
2. **Google Data Portability API** (`portabilityArchive:initiate` + `portabilityArchiveState`) — seule API officielle Google permettant d'accéder aux listes enregistrées Google Maps.
3. **Maps Tools Resolution API** (`resolveMapsUrls`) — résolution URL Google Maps → Place ID (lots de 20).
4. **Places API (New) Details Essentials** (`id,location,attributions`) — coordonnées temporaires (TTL 7 jours, jamais stockées dans les sauvegardes permanentes ZIP).

## Limitations officielles Google

- **Asynchrone** : la génération d'archive Data Portability prend généralement 2 à 10 minutes après clic sur « Synchroniser mes listes ». L'application interroge `/status` automatiquement jusqu'à complétion (aucun Cloud Scheduler requis).
- **Délai de 24 h** : Google autorise au maximum un export Data Portability toutes les 24 heures.
- **Expiration du consentement** : en mode OAuth *Testing*, le jeton expire au bout de 7 jours (reconnexion simple en un clic).
- **Corée du Sud** : la Corée du Sud n'est pas listée parmi les pays éligibles à Data Portability (la France l'est ; l'éligibilité suit la région du compte Google).

## Configuration locale (`.env.local`, jamais commité)

```env
GOOGLE_OAUTH_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=GOCSPX-...
MAPS_API_KEY=AIza...
```

URL de redirection OAuth à ajouter dans Google Cloud Console (APIs & Services → Credentials → OAuth 2.0 Web Client) :
- Local : `http://127.0.0.1:4175/api/maps/callback`
- Cloud Run (après déploiement approuvé) : `https://<service-run-app>/callback`
