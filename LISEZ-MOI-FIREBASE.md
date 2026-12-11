# GENESIX — Firebase (projet `davbot-v2`)

## Ce qui a été fait (rien supprimé)
- **Ajouté** `assets/js/firebase.js` : module Firebase complet (Auth, Realtime Database, Storage, Messaging, Analytics) avec la config web de Davbot. Toutes les pages l'importaient déjà, mais il n'existait pas.
- **Ajouté** `forgot-password.html` (lien « Mot de passe oublié ? » de la connexion), `firebase-messaging-sw.js` (push), `database.rules.genesix.json` (règles).
- **login.html / register.html** : le message « Firebase pas encore configuré » est remplacé par la vraie connexion / création de compte.
- **Corrigé** : imports `../assets/js/…` → `./assets/js/…` ; redirections `connexion.html` (inexistante) → `login.html` ; texte parasite en fin de script dans `parametres-profil.html`.

## À faire dans la console Firebase (une seule fois)
1. Authentication → Méthode de connexion → activer **E-mail/Mot de passe**.
2. Authentication → Paramètres → Domaines autorisés → ajouter le domaine où Genesix est hébergé.
3. Realtime Database → Règles → **fusionner** le bloc `"genesix"` de `database.rules.genesix.json` dans vos règles actuelles (ne remplacez pas tout : Davbot utilise la même base).
4. Storage → règles : autoriser `genesix/{uid}/**` en écriture au propriétaire.

## Données
Tout est rangé sous `genesix/` dans la base (`genesix/users/<uid>`, `genesix/statuses`…), séparé des données Davbot. Pour changer : `DB_ROOT` dans `assets/js/firebase.js`.

## Sécurité
La clé privée du compte de service (dans `backend/firebase.js` de Davbot) n'a **pas** été copiée : elle ne doit jamais figurer dans un site statique. Comme elle est visible dans le dépôt Davbot, pensez à la régénérer dans Firebase → Comptes de service.
