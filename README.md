# AFRIBUSINESS AI

Application de gestion commerciale pour PME : comptes, entreprises, catalogue, stock, ventes, clients et dépenses.

## Prérequis

- Node.js 22.13 ou supérieur.
- npm.

La base SQLite est intégrée à Node.js via `node:sqlite`; aucun serveur SQL séparé n’est nécessaire pour le développement local.

## Démarrage local

```powershell
npm install
npm run dev
```

Ouvrir http://localhost:3000, créer un compte et enregistrer une entreprise. Le schéma est initialisé automatiquement au premier appel API.

## Données

- Fichier local : `data/afribusines.sqlite` (configurable avec `DATABASE_PATH`).
- Données reliées à une entreprise : utilisateurs, sessions, produits, mouvements de stock, ventes, lignes de vente, clients, fournisseurs et dépenses.
- Les ventes et les changements de stock sont enregistrés dans des transactions SQL; les requêtes métier vérifient l’entreprise liée à la session.
- Le module d’approvisionnement gère les fournisseurs, les commandes multi-produits et les réceptions partielles. Chaque réception met à jour le stock et son coût moyen dans une transaction; les réessais d’une même réception ne doublent pas les quantités. Ces opérations nécessitent une connexion au serveur.
- L’ancien fichier d’authentification JSON est importé une fois lors de l’initialisation, s’il est présent.
- Le navigateur conserve un cache local par entreprise et une file d’opérations hors ligne. Les opérations ne sont retirées qu’après confirmation du serveur.
- La récupération de mot de passe envoie un lien à usage unique, valable une heure, par SMTP. Configurez les variables suivantes dans l’environnement du serveur; ne versionnez jamais les identifiants réels :

  ```env
  APP_URL=https://votre-domaine.example
  SMTP_HOST=smtp.votre-fournisseur.example
  SMTP_PORT=587
  SMTP_SECURE=false
  SMTP_USER=votre-compte-smtp
  SMTP_PASSWORD=votre-mot-de-passe-ou-mot-de-passe-application
  SMTP_FROM=AFRIBUSINESS AI <noreply@votre-domaine.example>
  ```

  `SMTP_USER` et `SMTP_PASSWORD` sont facultatifs ensemble si le serveur n’exige pas d’authentification. `SMTP_SECURE` est facultatif (par défaut activé sur le port 465). En production, `APP_URL` doit utiliser HTTPS. Limite : trois demandes par compte et par heure. Aucun mot de passe n’est envoyé par e-mail.
- Le tableau de bord signale les produits sous leur seuil de stock et peut préparer un récapitulatif à partager dans WhatsApp. L’utilisateur choisit le destinataire et confirme lui-même l’envoi; l’automatisation nécessite WhatsApp Business Cloud API et une configuration Meta.
- Sauvegarder le fichier de base avec l’application arrêtée, ou avec un outil SQLite qui prend en charge les journaux WAL.

Cette configuration convient à un déploiement sur un seul serveur persistant. Pour une exploitation SaaS multi-instance, migrer vers PostgreSQL géré et configurer les sauvegardes, TLS et secrets du fournisseur avant la mise en production.

## Déploiement pilote Netlify + Neon

Le projet utilise PostgreSQL lorsque `DATABASE_URL` est défini et conserve SQLite pour le développement local. La configuration Netlify est dans `netlify.toml`; créez une base Neon et ajoutez ces variables dans **Netlify > Site configuration > Environment variables** :

- `DATABASE_URL` : chaîne de connexion PostgreSQL Neon, de préférence l’URL avec pooler.
- `APP_URL` : URL HTTPS publique du site.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` et `SMTP_FROM` : paramètres du fournisseur d’e-mail si la récupération de mot de passe doit être activée.

Ne placez jamais ces valeurs dans le dépôt et ne les partagez pas dans un ticket ou une conversation. Le déploiement pilote gratuit peut se mettre en veille et a des quotas; configurez des sauvegardes et vérifiez les limites avant d’y stocker des données commerciales importantes.

Pour transférer la base SQLite locale vers Neon, configurez temporairement `DATABASE_URL` dans PowerShell avec la chaîne Neon, puis lancez :

```powershell
$env:DATABASE_URL = "postgresql://...votre-connexion-Neon..."
npm run db:migrate:postgres
Remove-Item Env:DATABASE_URL
```

Le script lit `data/afribusines.sqlite` (ou `DATABASE_PATH`), refuse toute cible dont une table applicative n’est pas vide et effectue le transfert dans une transaction. Vérifiez le résultat dans l’application avant de configurer le domaine. Ne lancez pas la migration une seconde fois après un transfert réussi sans avoir préparé une base cible vide.

## Applications Windows et Android

Les paquets Tauri et Capacitor ouvrent le serveur web de l’application; ils n’embarquent pas le serveur Node.js ni la base SQLite. Au premier lancement, indiquez l’adresse du serveur, de préférence en HTTPS. Les données restent sur ce serveur et sont partagées entre les appareils. L’APK debug peut être installé pour tester; une diffusion Android de production nécessite une clé de signature dédiée.

Le petit écran de connexion au serveur utilisé par Tauri et Capacitor se trouve dans `mobile/`. Le site Next.js sur Netlify utilise ses propres routes web à la racine; ne replacez pas cet écran dans `public/index.html`, car il masquerait le tableau de bord.

## Vérification et build

```powershell
npm run lint
npm run build
```

Les paquets Android et iOS sont des projets Capacitor; la compilation Android nécessite également Android SDK et JDK.
