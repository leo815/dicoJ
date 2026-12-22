# Mes Laguiole

Application web installable sur Android. Les données restent sur le téléphone.
Aucune compilation ni bibliothèque à installer : les fichiers sont le code.

## Les fichiers

| Fichier | Rôle |
|---|---|
| index.html | Structure de la page |
| style.css | Couleurs, tailles, apparence (les couleurs sont tout en haut) |
| app.js | Fonctionnement : écrans, recherche, sauvegarde |
| zip.js | Création et lecture des fichiers de sauvegarde |
| sw.js | Fonctionnement sans Internet |
| manifest.webmanifest, icon-*.png | Nom et icône sur le téléphone |

## Essayer sur votre ordinateur

1. Installer Python (python.org).
2. Ouvrir un terminal dans ce dossier.
3. Taper : `python -m http.server 8000` (ou `python3` sur Mac et Linux).
4. Ouvrir http://localhost:8000 dans Chrome.

Ne pas ouvrir index.html par un double-clic : utilisez toujours la méthode ci-dessus.
Un éditeur gratuit comme Visual Studio Code convient pour modifier les fichiers.
Les couteaux saisis sur l'ordinateur ne sont pas ceux du téléphone.

## Modifications courantes

- Couleurs : début de style.css.
- Caractéristiques proposées au départ : `DEPART`, début de app.js.
  Cette liste ne sert qu'au tout premier lancement. Ensuite, passez par
  Menu > Gérer les caractéristiques. Ne changez pas les `id` existants.

## Publier (GitHub Pages)

1. Créer un compte sur github.com.
2. « New repository », nom `mes-laguiole`, Public, cocher « Add a README ».
3. « Add file » > « Upload files » : déposer tous les fichiers, puis « Commit changes ».
4. « Settings » > « Pages » > « Deploy from a branch », branche `main`, dossier `/ (root)`, « Save ».
5. Après quelques minutes, l'adresse est https://VOTRE-NOM.github.io/mes-laguiole/

Le code est alors public, mais aucune donnée sur les couteaux n'est envoyée.

## Installer sur le téléphone

1. Ouvrir l'adresse dans Chrome.
2. Menu ⋮ > « Ajouter à l'écran d'accueil » > « Installer ».
3. Ouvrir l'application, puis vérifier qu'elle fonctionne en mode avion.

## Mettre à jour l'application

1. Faire d'abord une sauvegarde depuis le téléphone.
2. Dans sw.js, changer le numéro de version (par exemple `laguiole-v2` en `laguiole-v3`).
3. Envoyer les fichiers modifiés sur GitHub.
4. Sur le téléphone, avec Internet, ouvrir l'application, la fermer, la rouvrir.

Ne changez pas l'adresse de publication : les données sont liées à cette adresse.

## À ne pas faire sur le téléphone

Effacer les « données de navigation » ou les « données de site » de Chrome peut
supprimer la collection. Sauvegardez régulièrement et gardez une copie du .zip
ailleurs que sur le téléphone.
