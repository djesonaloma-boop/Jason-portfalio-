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

## Discussions entre amis (ajout)
- Pages ajoutées : `nouvelle-discussion.html` (choisir un ami) et `conversation.html` (chat en temps réel).
- Données : `genesix/conversations/<uidA_uidB>/{members,messages}` + `genesix/userConversations/<uid>/<id>` (liste affichée dans Messages).
- **À refaire dans la console** : fusionner à nouveau le bloc `"genesix"` de `database.rules.genesix.json` (nouvelles règles `conversations` et `userConversations/$uid/$cid`).

## Session
- La session reste ouverte dans tous les onglets et après fermeture du navigateur ; seule la déconnexion volontaire (Paramètres → Se déconnecter) la termine.

## Icônes
- `assets/js/icons.js` remplace les pictogrammes texte par de vraies icônes SVG ; les emojis du contenu sont conservés.

## Correctifs : fichiers, statuts et appels
- **Obligatoire** : publier le nouveau bloc `"genesix"` de `database.rules.genesix.json` dans Realtime Database → Règles (garder les règles Davbot hors de ce bloc).
- Cloudinary : preset `genesix` en mode « Unsigned ». Pour ouvrir les PDF/ZIP : Settings → Security → « Allow delivery of PDF and ZIP files ».
- Appels : sonnent quand GENESIX est ouvert. Application fermée : il faut un serveur de notifications push (non inclus). Sur réseau mobile, un serveur TURN peut être nécessaire (`assets/js/calls.js`, `ICE`).

## Administration (admin.html)
1. Realtime Database → Règles : remplacer le bloc `"genesix"` par celui de `database.rules.genesix.json` (garder les règles Davbot) puis Publier.
2. Ouvrir `admin.html`, entrer le code d'accès, se connecter : la page affiche ton identifiant (UID).
3. Realtime Database → Données : créer `genesix/admins/<UID>` = `true` (booléen), puis recharger.

Le code d'accès seul ne protège rien (un site statique est lisible par tous) : ce sont les règles et `genesix/admins` qui protègent.
Les mots de passe ne sont jamais lisibles (Firebase ne les fournit pas) : utiliser « Réinitialiser mot de passe ».
« Supprimer » efface profil et statuts et bloque le compte ; l'identifiant de connexion se supprime dans Firebase → Authentication.
