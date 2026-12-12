# Correctifs GENESIX

## Fichiers corrigés
- `statut.html` : la photo d'un statut est maintenant téléversée dans Firebase Storage. La base Realtime Database ne reçoit plus une énorme image Base64.
- `profil.html` : photo de profil et couverture téléversées dans Storage, puis seules les URL sont enregistrées dans Realtime Database. Le profil lit aussi `publicProfiles` en parallèle pour accélérer l'affichage.
- `database.rules.genesix.json` : autorise les propriétaires à gérer leurs statuts, et chaque membre à ajouter sa propre vue/réaction. Autorise aussi les profils publics et les messages image/audio dans les conversations.
- `storage.rules.genesix.txt` : règles Storage à appliquer.

## À faire dans Firebase Console
1. Realtime Database > Règles : fusionner le contenu du bloc `genesix` du fichier `database.rules.genesix.json` avec les règles existantes. Ne remplace pas les données Davbot.
2. Storage > Règles : ajouter/adapter les règles du fichier `storage.rules.genesix.txt`. Elles autorisent uniquement les utilisateurs connectés à écrire dans leur propre dossier `genesix/{uid}/`, avec une limite de 20 Mo.
3. Vérifier que Firebase Storage est bien activé pour le projet configuré dans `assets/js/firebase.js`.
4. Redéployer le dossier du site.

Les anciennes photos enregistrées en Base64 ne sont pas supprimées automatiquement. Quand tu changes ta photo de profil/couverture, elles sont remplacées par des URL Storage plus légères.
