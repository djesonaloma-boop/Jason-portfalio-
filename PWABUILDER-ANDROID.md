# GENESIX → application Android avec PWABuilder

1. Héberge le dossier en **HTTPS, à la racine d'un domaine** (ex. `https://genesix.exemple.com/`, ou Firebase Hosting).
   Un sous-dossier comme `.../Jason-portfalio/` ne marche pas bien : `assetlinks.json` doit être à la racine du domaine.
2. Firebase → Authentication → Paramètres → **Domaines autorisés** : ajoute ce domaine.
3. Va sur https://www.pwabuilder.com , colle le lien, **Package for stores → Android**.
4. Dans les options Android, garde **Notification delegation = activé** (permission de notifications Android 13+).
5. Télécharge le paquet, puis publie `assetlinks.json` fourni dans `/.well-known/assetlinks.json` de ton site
   (sans ça, la barre d'adresse Chrome reste visible dans l'app).
6. Au premier lancement connecté, GENESIX propose « Activer les notifications ».

Envoi réel des notifications (app fermée) : il faut un serveur qui envoie via FCM aux jetons enregistrés dans
`genesix/users/<uid>/fcmTokens` (non inclus).
