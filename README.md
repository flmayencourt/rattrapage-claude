# Rattrapages

Application web pour planifier les examens de rattrapage. Toutes les données restent dans le navigateur (IndexedDB) : rien n'est envoyé à un serveur.

## Déployer sur GitHub Pages

1. Crée un dépôt sur GitHub (par exemple `rattrapages`).
2. Décompresse le .zip et envoie **le contenu** du dossier à la racine du dépôt (`index.html` doit être à la racine).
3. Dans le dépôt : **Settings → Pages → Build and deployment** : source *Deploy from a branch*, branche `main`, dossier `/ (root)`.
4. Après une minute, l'application est disponible sur `https://TON-NOM.github.io/rattrapages/`.

Ouvrir `index.html` directement depuis le disque ne fonctionne pas (modules ES) : utilise GitHub Pages ou un serveur local (`python3 -m http.server`).

## Utilisation

- **Accueil** : tâches classées par urgence (à déposer, à préparer, à planifier, planifiés, déposés).
- **Étapes** : À planifier → Planifié → Examen préparé → Déposé au casier → Terminé. « Reculer » revient d'une étape ; « Élève indisponible, reporter » remet à planifier et garde l'ancienne date dans l'historique.
- **Mail type** : depuis la fiche, « Générer le mail » (modèle modifiable dans les réglages).
- **Archives** : les rattrapages terminés peuvent être archivés, restaurés ou supprimés.

## Sauvegarde

Vider les données du navigateur efface la base. Exporte régulièrement un fichier JSON (Réglages → Exporter). L'import peut fusionner ou remplacer.

## Installation sur smartphone

Sur Android (Chrome), menu → *Installer l'application*. Les notifications fiables en arrière-plan nécessiteront un emballage natif (voir plus tard) ; pour l'instant, une pastille d'icône et une bannière d'accueil signalent les tâches urgentes.
