# Résolveur minimal de coordonnées Google Maps (sans état)

Service Node.js pur (zéro dépendance npm, zéro Firestore, zéro Cloud Scheduler, zéro OAuth) qui transforme les URL Google Maps issues d'un export Takeout / Data Portability en coordonnées GPS temporaires (TTL 7 jours) :

1. `POST https://mapstools.googleapis.com/v1:resolveMapsUrls` (lots de 20 URLs → Place IDs, SKU IDs Only).
2. `GET https://places.googleapis.com/v1/places/{placeId}` avec le masque strict `id,location,attributions` (Places Details Essentials).

Aucune donnée utilisateur (quêtes, souvenirs, photos, notes) n'est envoyée ou conservée par ce service.

## Test en local

Définir une clé API Google Maps serveur (limitée à **Maps Tools Resolution API** et **Places API (New)**) dans `.env.local` (jamais commité dans Git) :

```env
MAPS_API_KEY=votre_cle_api_google_maps
```

Puis lancer l'application avec `npm run dev` : Vite expose automatiquement `/api/maps/resolve-coordinates` en local.

## Déploiement Cloud Run minimal (sur accord explicite)

Une seule commande Cloud Run sans base de données ni tâche planifiée, avec `MAPS_API_KEY` stockée dans Secret Manager, puis renseigner l'URL HTTPS obtenue dans `public/maps-config.json` (`resolverUrl`).
