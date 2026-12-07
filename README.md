# IMOMEET

Plateforme immobilière web et mobile pour la Côte d'Ivoire : **trouvez, reprenez, emménagez**.

## Ce que fait la plateforme

| Besoin | Où c'est dans l'application |
|---|---|
| Une personne qui déménage publie son logement actuel (caractéristiques, date de départ) | Publier → « Déménagement / reprise de logement » |
| Le nouveau locataire reprend le logement et rembourse la caution au sortant, **avec l'accord du propriétaire** | Fiche annonce → « Demander la reprise », puis Mon espace → Reprises |
| Offres classées par commune et quartier, recherche et filtres (type, prix, chambres, équipements, meublé, visite virtuelle) | Logements |
| Propriétaires et démarcheurs publient leurs biens disponibles et les nouvelles constructions | Publier → Location / Vente / Nouvelle construction |
| Messagerie interne **anonyme** : pseudos uniquement, numéros, emails et liens WhatsApp masqués automatiquement | Messages |
| Paiement pour **débloquer le contact** de l'annonceur avant la visite | Fiche annonce ou conversation → « Débloquer le contact » |
| Marketplace de matériaux de construction | Matériaux |
| Prestataires (nettoyage, remise en état, déménageurs) et **artisans avec leurs disponibilités** (jours, horaires, disponible maintenant, absence) | Artisans & services, Mon espace → Mes services |
| **Visite virtuelle payante** (vidéo ou lien 360° : YouTube, Matterport, Kuula…) | Fiche annonce → Visite virtuelle |

### Le parcours de reprise de logement

1. Le locataire sortant publie une annonce « Déménagement » (loyer, caution, date de départ, coordonnées privées du propriétaire).
2. Un intéressé discute anonymement, peut payer la visite virtuelle ou débloquer le contact pour visiter.
3. Il clique sur **Demander la reprise**. Le sortant **accepte**.
4. IMOMEET génère un **lien d'accord** que le sortant envoie à son propriétaire (SMS / WhatsApp). Le propriétaire, sans créer de compte, voit l'identité des deux locataires et **approuve ou refuse**.
5. Après approbation, le nouveau locataire **verse la caution sur IMOMEET** (séquestre).
6. À la remise des clés, il confirme : la caution est reversée au sortant (moins la commission IMOMEET, 5 % par défaut) et l'annonce passe en « louée ».

## Version 2 : administration et accès à distance

- **Espace administrateur** (`/admin` sur le site, réservé aux comptes administrateurs) : tableau de bord (revenus, cautions en séquestre, reversements à faire, signalements), gestion des membres (suspendre, réactiver, changer le profil), modération des annonces (suspendre avec motif, mettre en avant), matériaux et services, **reprises et cautions** (enregistrer le reversement au sortant ou rembourser le repreneur avec la référence mobile money), paiements, **tarifs modifiables en direct**, journal des actions.
- Le compte administrateur est créé automatiquement au démarrage à partir de `ADMIN_PHONE` et `ADMIN_PASSWORD` dans `apps/api/.env` (fichier privé, jamais publié dans git).
- **Signalements** : bouton « Signaler » sur les annonces, conversations, articles et artisans (arnaque, demande de paiement hors plateforme…).
- **Notifications** : nouveaux messages, demandes et étapes de reprise, paiements, décisions de modération (cloche sur le site, onglet Compte sur mobile).
- **Sécurité** : comptes suspendus bloqués, limitation des tentatives de connexion, en-têtes de sécurité, secret JWT aléatoire.

### Accéder à IMOMEET depuis n'importe où

```powershell
cd E:\KOUAKOU\IMOMEET
```

```powershell
npm run remote
```

La commande compile le site, démarre le serveur (site + API sur le port 4000) et ouvre un **tunnel Cloudflare** (`cloudflared`, déjà installé sur ce PC). L'adresse publique `https://….trycloudflare.com` s'affiche dans la fenêtre et est enregistrée dans `ADRESSE-DISTANTE.txt`. Elle fonctionne depuis n'importe quel téléphone ou ordinateur, **tant que le PC reste allumé et la fenêtre ouverte**. Elle change à chaque relance.

Pour une adresse fixe et un service disponible 24 h/24 : héberger IMOMEET sur un serveur (VPS) avec un nom de domaine (ex. `imomeet.ci`), ou créer un tunnel Cloudflare nommé avec votre domaine. Dans ce cas, renseignez `PUBLIC_URL` dans `apps/api/.env`.

Pour que l'application mobile utilise le serveur distant : `$env:EXPO_PUBLIC_API_URL="https://….trycloudflare.com"; npx expo start`.

## Architecture

```
IMOMEET/
├── apps/api      API REST Node.js (Express 5) + SQLite intégré à Node (node:sqlite)
├── apps/web      Application web React 19 + Vite
├── apps/mobile   Application mobile Expo (React Native, Expo Router), Android et iOS
└── scripts/dev.mjs  Lance l'API et le web ensemble
```

- **Authentification** : téléphone + mot de passe, jeton JWT. Chaque membre reçoit un **pseudo public** (ex. `Proprio-JMB03`) ; nom, téléphone et email ne sont jamais renvoyés par l'API sauf après paiement du déblocage.
- **Anti-contournement** : `apps/api/src/privacy.js` masque numéros (y compris écrits en lettres), emails, liens WhatsApp/Telegram/Facebook et pseudos `@` dans les messages tant que le contact n'est pas débloqué.
- **Paiements** : `apps/api/src/payments.js`. Deux modes :
  - `simulation` (par défaut) : une fausse page de paiement Orange Money / MTN / Moov / Wave / Carte, pour tester sans argent réel ;
  - `cinetpay` : vrai paiement mobile money via l'agrégateur [CinetPay](https://docs.cinetpay.com/api/1.0-fr/checkout/initialisation). Le webhook revérifie toujours le statut auprès de CinetPay avant de débloquer quoi que ce soit.
- **Montants** toujours calculés côté serveur (jamais envoyés par le client).
- Tarifs réglables dans `apps/api/.env` : déblocage annonce 2 000 FCFA, service 1 000, article 500, visite virtuelle 1 000 par défaut (l'annonceur peut fixer son prix), commission caution 5 %.

## Lancer le projet (Windows, PowerShell)

Prérequis : **Node.js 22.13 ou plus récent** (testé avec Node 24).

```powershell
cd E:\KOUAKOU\IMOMEET
```

```powershell
npm install
```

```powershell
Copy-Item apps\api\.env.example apps\api\.env
```

```powershell
npm run seed
```

```powershell
npm run dev
```

Ouvrez ensuite **http://localhost:5173** (l'API tourne sur http://localhost:4000).

### Comptes de démonstration

Mot de passe pour tous : `imomeet123`

| Téléphone | Rôle |
|---|---|
| 0701010101 | Awa, déménage de son 3 pièces à Angré (annonce de reprise) |
| 0502020202 | Yao, locataire à la recherche d'un logement |
| 0103030303 | Propriétaire (villa, appartements) |
| 0704040404 | Démarcheuse |
| 0505050505 | Artisan / prestataire |
| 0106060606 | Vendeur de matériaux |

Scénario conseillé : connectez-vous avec Yao, ouvrez l'annonce d'Awa à Angré, écrivez un message contenant un numéro (il sera masqué), débloquez le contact (paiement simulé), puis demandez la reprise. Connectez-vous ensuite avec Awa (Mon espace → Reprises) pour accepter et copier le lien du propriétaire, ouvrez ce lien pour approuver, puis revenez sur Yao pour verser la caution et confirmer la remise des clés.

### Application mobile

```powershell
cd E:\KOUAKOU\IMOMEET\apps\mobile
```

```powershell
npm install
```

```powershell
npx expo start
```

- Installez **Expo Go** sur votre téléphone (Play Store / App Store) et scannez le QR code.
- Le téléphone doit être sur le **même Wi-Fi** que l'ordinateur. L'application trouve l'API toute seule (adresse IP de l'ordinateur, port 4000). Si Windows demande d'autoriser Node.js dans le pare-feu, acceptez pour les réseaux privés.
- Pour pointer vers un autre serveur : `$env:EXPO_PUBLIC_API_URL="https://api.mondomaine.ci"; npx expo start`.
- Aperçu rapide dans le navigateur : `npx expo start --web`.
- Pour publier sur les stores : `npx eas build` (compte Expo requis).

### Tests

```powershell
npm test
```

Ils couvrent le masquage des coordonnées et le parcours complet : publication, recherche, messagerie, déblocage payé, visite virtuelle, reprise avec accord propriétaire, séquestre et remise des clés, marketplace et disponibilités des artisans.

## Passer en production

1. Créez un compte marchand CinetPay, récupérez `APIKEY` et `SITE_ID` (menu Intégrations), puis dans `apps/api/.env` :
   `PAYMENT_PROVIDER=cinetpay`, `CINETPAY_APIKEY=…`, `CINETPAY_SITE_ID=…`.
2. Définissez un `JWT_SECRET` long et aléatoire, `API_PUBLIC_URL` (URL publique HTTPS de l'API, nécessaire au webhook) et `WEB_PUBLIC_URL`.
3. `npm run build:web` : l'API sert alors aussi le site web compilé, un seul serveur suffit (`npm start --workspace apps/api` derrière Nginx + HTTPS).
4. Sauvegardez régulièrement le fichier SQLite et le dossier `apps/api/uploads`.

## Prochaines étapes recommandées

- Vérification du téléphone par **SMS OTP** à l'inscription, et vérification d'identité (KYC) des démarcheurs.
- **Reversement automatique** de la caution au sortant via l'API de transfert CinetPay (aujourd'hui l'administrateur l'effectue puis enregistre la référence dans `/admin`).
- Notifications push sur téléphone (Expo Notifications) et SMS, messagerie temps réel (WebSocket).
- Hébergement permanent avec nom de domaine.
- Carte des annonces, avis et notes sur les artisans, PostgreSQL et stockage d'images (S3) quand le volume augmentera.
