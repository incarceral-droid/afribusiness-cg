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
- Chaque compte crée un espace d’entreprise isolé par `company_id` dans la base PostgreSQL centrale; toute lecture ou écriture métier est limitée à l’entreprise de la session. Les nouveaux espaces démarrent sur la formule `FREE`.
- Le module d’approvisionnement gère les fournisseurs, les commandes multi-produits et les réceptions partielles. Les opérations prises en charge sont conservées localement hors connexion, puis envoyées automatiquement au serveur; les identifiants d’opération rendent les réessais idempotents.
- L’ancien fichier d’authentification JSON est importé une fois lors de l’initialisation, s’il est présent.
- Le navigateur et les applications natives conservent un cache local par entreprise et une file d’opérations hors ligne. Une première connexion en ligne est nécessaire sur chaque appareil. Les opérations ne sont retirées qu’après confirmation du serveur; les conflits ou refus serveur sont affichés et restent en attente. Le tableau de bord et les modules actifs se rafraîchissent toutes les 15 secondes lorsqu’ils sont en ligne.
- La formule Gratuit limite le catalogue à 30 produits. Les formules payantes sont visibles sur `/tarifs`, mais leur encaissement et leur activation restent désactivés tant qu’un prestataire de paiement n’a pas été choisi et configuré.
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

Les paquets Tauri et Capacitor ouvrent `https://afribusiness-cg.netlify.app/login`; ils n’embarquent pas le serveur Node.js ni la base PostgreSQL. Après une première connexion en ligne, l’interface et les données de l’entreprise sont mises en cache sur l’appareil. Les opérations hors connexion sont synchronisées dès le retour du réseau. Les appareils d’un même compte partagent les données du serveur; les données créées hors connexion ne sont visibles par les autres appareils qu’après synchronisation. Les données du cache local dépendent de la protection de l’appareil.

Le petit écran de démarrage utilisé par Tauri et Capacitor se trouve dans `mobile/`; il ouvre la connexion et permet de modifier l’adresse du serveur si nécessaire. Le site Next.js utilise ses propres routes web; ne replacez pas cet écran dans `public/index.html`, car il masquerait le tableau de bord.

## Vérification et build

```powershell
npm run lint
npm run build
```

Pour synchroniser et compiler Android sous Windows (APK debug installable pour test) :

```powershell
npx cap sync android
Set-Location android
.\gradlew.bat assembleDebug
```

Le résultat est `android/app/build/outputs/apk/debug/app-debug.apk`. Une publication Android de production exige un APK signé avec une clé de signature dédiée, à conserver en lieu sûr. Pour le binaire Windows :

```powershell
npm run desktop:build
```

La compilation Android nécessite Android SDK et JDK; Tauri nécessite Rust et les composants de build Windows. Ces paquets sont des clients du serveur en ligne; le mode hors connexion utilise le cache local et doit être initialisé après une première connexion réseau.
