# SOJIF Compta — Sénégal

Application Next.js pour un seul compte autorisé gérant plusieurs sociétés. Le dépôt ne contient ni données de démarrage ni identifiants. La démo précédente reste dans l’historique Git (a1eff94). Ses 25 pages dépendantes des données simulées, ses écrans de connexion et les trois fichiers mock-data ont été retirés. Les fonctions de paie, stocks, rapprochement et déclarations de cette maquette ne sont pas disponibles.

## Mise en ligne

Le projet Supabase OMA Compta (Paris, kqgtpwphbeinefosszui) dispose déjà des deux tables de schema.sql et de la fonction oma-books. Ne pas réexécuter le schéma sur ce projet. Les paramètres publics sont dans lib/supabase-public.ts. Aucune clé secrète Supabase ni variable Vercel n’est nécessaire. Ne pas utiliser cette configuration de production pour une préproduction avec des données d’essai.

1. Le projet actuel impose un seul compte professionnel via single-account.sql. Le déclencheur refuse les inscriptions libres et associe automatiquement le compte créé par le processus d’activation administrateur à oma_access. Ce script est déjà appliqué. Sur une base distincte, remplacer __owner_email__ par l’adresse autorisée en minuscules avant exécution. Ne pas insérer de compte directement dans auth.users.
2. La page locale temporaire transmet le mot de passe par HTTPS à oma-setup avec une preuve aléatoire conservée en mémoire. Cette fonction est limitée au premier compte et expire automatiquement. L’adresse est approuvée par l’administrateur, sans validation par mail. Ne pas relancer le script local seul, car une nouvelle activation nécessite une nouvelle empreinte serveur. Après activation, vérifier le compte et sa liaison, puis tester la connexion. Prévoir une procédure de récupération sécurisée.
3. Vérifier les sauvegardes, la restauration et le quota. Prévoir un projet de test séparé et remplacer ses paramètres publics. La fonction Supabase valide le jeton avec Auth avant chaque lecture ou écriture, puis vérifie l’UUID dans oma_access. Le contrôle JWT historique de la passerelle est désactivé car la fonction gère elle-même cette authentification. Toute évolution de lib/books.ts nécessite de redéployer oma-books et de reconstruire Next.js. Pour la fonction, utiliser la configuration Deno fournie ou regrouper lib/books.ts avec index.ts en adaptant le chemin et en important npm:zod@4.6.7.
4. Sur Vercel, déployer le dossier contenant package.json avec le préréglage Next.js. L’adresse prévue est https://oma-compta.vercel.app. L’ancien chemin /facturation/factures redirige vers l’accueil.
5. Vérifier le refus d’un second compte, la création d’un dossier, les brouillons, la validation, le PDF A4, le paiement partiel et le solde sur un autre appareil en préproduction. Contrôler le refus des modifications concurrentes et la persistance après reconnexion. Ne pas créer de factures de test en production.
## Utilisation

Dans **Paramètres et sociétés → Délais et prestations habituelles**, définir les jours calendaires de paiement des nouvelles ventes et la durée de validité des offres. Zéro signifie le jour même. Après conversion, le brouillon prend le délai de paiement du dossier à partir du jour de conversion. Une date saisie manuellement reste prioritaire dans les limites de validité du document.

Ajouter les prestations récurrentes avec leur prix unitaire en francs CFA, hors taxe pour un dossier TVA. Une seule prestation peut être proposée par défaut. Les autres se choisissent dans les lignes du document. Cliquer sur **Enregistrer les réglages** avant de quitter. Ces réglages restent propres à la société et ne modifient aucune pièce déjà enregistrée.

Dans **Archives → Historique**, rechercher un tiers, un NINEA ou une référence, filtrer par type et par période (dates incluses). Les opérations sont classées par date de pièce et les statuts sont actualisés. Une facture et ses paiements apparaissent séparément, donc ne pas additionner les lignes pour obtenir le chiffre d’affaires. Cet écran présente les opérations conservées, sans reconstituer les modifications successives d’un brouillon supprimé.

Le tableau de bord centralise les indicateurs du dossier. Dans Ventes, créer un client puis préparer un devis ou une pro forma. La conversion crée un brouillon à relire avant validation. Les relances se préparent à partir des échéances et l’utilisateur envoie le message depuis sa messagerie. Achats regroupe les fournisseurs et leurs factures.

Dans Trésorerie, comparer les mouvements de banque avec le relevé CSV et contrôler chaque pointage. La caisse est consultable séparément. Comptabilité donne accès au journal, au grand livre, à la balance et au plan. Le classeur Excel exporté est un fichier de travail.

Dans Paramètres et sociétés, activer les copies locales dans Chrome ou Edge à chaque session. Choisir un dossier privé sur un support indépendant et conserver le mot de passe séparément. Ces copies chiffrées dépendent du navigateur ouvert et de l’accès en écriture au dossier. Vérifier leur présence après une modification.

Consulter [la revue comptable et les limites des états préparatoires](REVUE-SYSCOHADA.md). Les justificatifs sont enregistrés séparément dans le bucket privé oma-evidence créé au premier dépôt. Exporter les fichiers séparément de la sauvegarde JSON.

- Créer une société avec son NINEA, son adresse et son régime vérifié. Sélectionner ensuite le dossier dans le menu. Aucun partage entre comptes utilisateurs. Le compte autorisé accède à tous ses dossiers.
- Factures → Nouvelle facture. Saisir les coordonnées du client, la date, l’échéance, les lignes et le taux applicable. Vérifier la référence d’exonération, le cas échéant. Une facture correspond à une nature de vente et un taux. La quantité admet trois décimales. La remise et le taux en admettent deux. Arrondi du net par ligne puis de la taxe sur le total, au franc le plus proche.
- Enregistrer un brouillon avant de quitter la page. La validation attribue un numéro continu par société à partir de FA-000001 par défaut. Pour une série existante, saisir le prochain numéro dans Exercice avant tout brouillon. Ouvrir le numéro pour imprimer, enregistrer en PDF ou saisir un règlement. Les écritures découlent des pièces. Ne pas les ressaisir. Pour corriger un règlement, ouvrir la pièce puis annuler le règlement avec un motif. Une écriture négative est passée au jour de la correction. Une extourne interne est possible quand aucun règlement actif ne subsiste. Elle ne génère pas d’avoir fiscal.
- Achats → Nouvel achat. Utiliser seulement la part de TVA déductible applicable. En absence de droit à déduction, saisir le coût TTC au taux zéro. Utiliser Immobilisations pour enregistrer l’acquisition séparément.
- Comptabilité propose le journal, les soldes de période, le grand livre par compte et les écritures simples. Les comptes saisis manuellement doivent être vérifiés. Immobilisations calcule les dotations linéaires au prorata des jours réels sur la durée complète, pour exercices calendaires. Valider chaque dotation après le 31 décembre.
- Les sessions restent en mémoire. Rechargement et inactivité de 30 minutes imposent une nouvelle connexion. Les modifications des autres appareils sont visibles à la prochaine connexion. En cas de conflit, conserver les renseignements non sauvegardés et se reconnecter.
- Sociétés → Exporter tous les dossiers fournit une copie JSON confidentielle à protéger. Pas de restauration dans l’interface. Chaque modification insère une version complète et conserve les précédentes. Surveiller le stockage et le coût. Limite de 4 000 000 octets par version pour tous les dossiers réunis. Prévoir une migration vers des tables par pièce avant cette limite. La suppression ou le remplacement du compte nécessite une migration des données.

## Périmètre à valider avant exploitation

Pas de certification SYSCOHADA, de clôture, de liasse officielle, de gestion complète des avoirs, de retenues, de déclarations ni de transmission électronique à la DGID. Les comptes automatiques sont limités aux cas pris en charge. Faire valider par un professionnel sénégalais les régimes, taxes, modèles, séquences, écritures, obligations de conservation et modalités de facturation électronique applicables.

Références utiles : [AUDCIF](https://www.ohada.org/acte-uniforme-relatif-au-droit-comptable-et-a-linformation-financiere-audcif/), [CGI, édition 2019, art. 447](https://dgid-digitale.dgid.sn/storage/docs/CGI-2019.pdf#page=192), [loi de finances 2025, art. 25](https://budget.sec.gouv.sn/articles/fichiers/675c8a36-1820-41b4-87c6-466e0a2a028a.pdf#page=38), [sécurité Supabase](https://supabase.com/docs/guides/security/production-checklist).

## Contrôles locaux

Utiliser Node 24 LTS, npm ci, npm test, npm run lint, npm run build et npm start. Les tests emploient des données isolées en mémoire et PostgreSQL PGlite. Ils ne contactent aucun projet distant. TypeScript reste sur la branche 6 compatible avec eslint-config-next 16.5.2.

## Gestion quotidienne

- Le bouton de préremplissage SOJIF propose les coordonnées publiques du cabinet. Compléter les informations officielles avant validation. Activer le logo seulement pour ce dossier. Les documents validés gardent les coordonnées de leur date de création.
- Les brouillons peuvent être modifiés ou supprimés. La duplication génère une nouvelle saisie sans numéro ni paiement. Les dossiers vides peuvent être supprimés. Les pièces validées restent consultables.
- La recherche agit sur les totaux et les lignes. Le filtre de statut agit sur les lignes. Une facture partielle échue est aussi visible dans le filtre des paiements partiels. Un paiement strictement identique exige une confirmation.
- Une écriture manuelle incorrecte se corrige par extourne motivée puis nouvelle saisie. Les immobilisations restent modifiables et supprimables avant comptabilisation de la première dotation.
- Utiliser Actualiser les dossiers après une intervention depuis un autre appareil. Sauver les brouillons avant de quitter.

## Préparation du compte

Dans Sociétés, ouvrir Sécurité du compte. Le titulaire associe son application TOTP, vérifie le code et conserve un moyen de récupération séparé. Après activation, le serveur exige une session aal2. En cas de perte, vérifier l’identité du titulaire avant toute réinitialisation par l’administrateur. Le contrôle de fuite depuis cette interface utilise le protocole par préfixe de Pwned Passwords. Le contrôle natif Supabase reste réservé aux offres compatibles.

Dans la fiche société, relever le NINEA, le régime et l’adresse exacte sur les justificatifs. Laisser le mode de facturation en attente tant que les modalités applicables restent inconnues. Le mode externe permet un suivi manuel, sans télétransmission. Renseigner les références des dépôts dans Fiscalité. Contrôler la série de numéros avant toute validation.

## Sauvegarde et reprise

### Serveur

Installer une seule fois `server-backups.sql` après `schema.sql` dans Supabase avant de déployer la fonction oma-books. Le travail `oma-server-backups` vérifie à la minute 05 de chaque heure si une copie est due. Par défaut, contrôle quotidien et conservation des sept dernières copies. Les révisions inchangées ne sont pas dupliquées automatiquement. Une copie manuelle réinitialise le délai. La pause suspend les nouvelles copies programmées. Les fichiers sources continuent à être dupliqués et dédupliqués par empreinte lors des dépôts, même en pause. Une suppression ne touche ni aux originaux, ni au journal, ni aux fichiers encore référencés. Une révision supprimée peut être copiée de nouveau au prochain contrôle si elle est toujours courante.

Les tables privées sont dans le même projet que les originaux. Leur accès passe par oma-books après vérification de l’identité et des droits. Le serveur conserve les données en base, sans chiffrement par phrase personnelle. Pour la reprise après perte du projet, télécharger régulièrement un export .sojif chiffré dans Paramètres et sociétés et suivre la procédure de restauration ci-dessous. Un export requiert un accès fonctionnel au service. Surveiller les quotas et les exécutions dans Supabase Cron. Garde-fous de l’application à 440 Mo de base pour les copies, 420 Mo pour les nouveaux justificatifs dupliqués et 100 Mo pour leur contenu cumulé. Les quotas du projet s’appliquent aussi aux autres données. Si des pièces manquent, utiliser Sauvegarder maintenant pour les reprendre par groupes de trois.

### Appareil privé

« Configuration mémorisée et relue » confirme la relecture des réglages après activation. À la connexion suivante, vérifier à la fois « Configuration retrouvée à la connexion » et « Sauvegarde automatique vérifiée ». Si le dossier ne peut pas être conservé, le mode facultatif « Navigateur uniquement » fonctionne sans autorisation de dossier. Il conserve la dernière copie chiffrée dans les données du site, au même endroit que la clé non exportable. Télécharger cette copie sur un autre support avant d’oublier la clé. L’oubli de la clé ne supprime pas la copie chiffrée. Une nouvelle activation dans ce mode remplace cette copie. Ce mode ne protège pas de la perte du profil, du poste ou des données du site.

Dans Paramètres et sociétés, ouvrir Copies automatiques sur cet appareil. Sur un poste privé uniquement, cocher « Mémoriser sur cet appareil privé ». Le navigateur conserve dans IndexedDB le dossier et une clé non exportable liée au compte. Le profil du navigateur peut utiliser cette clé, donc protéger le poste et conserver la phrase séparément. Les copies reprennent à la connexion et suivent les révisions reçues tant que la page reste ouverte. Si nécessaire, réautoriser le dossier. Effacer les données du site supprime la configuration locale. Arrêter et oublier le dossier retire cette configuration sans supprimer les fichiers déjà créés. Fermer les autres onglets actifs et retirer aussi l’autorisation du site dans le navigateur si nécessaire.

1. Dans Sociétés, créer une sauvegarde chiffrée après chaque journée de saisie et avant toute clôture. Saisir une phrase unique et longue, la conserver dans un gestionnaire de mots de passe indépendant. Vérifier le fichier téléchargé dans le même formulaire. Conserver plusieurs générations hors du poste et du projet Supabase.
2. Le fichier .sojif inclut les dossiers actuels et les justificatifs référencés, avec contrôle SHA-256, chiffrement AES-GCM et dérivation PBKDF2-SHA256. Les anciennes révisions, identifiants Auth, secrets TOTP et paramètres de plateforme ne sont pas inclus. Conserver aussi des exports des livres et une sauvegarde administrative des historiques. Le JSON simple est non chiffré et ne contient pas les fichiers.
3. Restaurer uniquement dans un projet de secours neuf. Recréer le schéma, les règles du compte unique, la fonction et un propriétaire vérifié. Ne pas ouvrir les saisies. Depuis un poste d’administration de confiance, injecter temporairement SOJIF_TARGET_REF, SOJIF_TARGET_KEY (clé secrète du projet de secours), SOJIF_TARGET_OWNER (UUID vérifié) et SOJIF_ARCHIVE_PASSWORD via un gestionnaire de secrets. Aucune clé dans le dépôt ni dans le navigateur.
4. Sous Node 22.18 ou ultérieur avec les dépendances installées, lancer `node --experimental-strip-types restore.mjs chemin/vers/archive.sojif`. La reprise refuse la production actuelle et une cible non vide. Les fichiers sont relus avant insertion de la révision initiale. En cas d’interruption, contrôler les objets et la base avant reprise. Retirer les variables et révoquer la clé temporaire.
5. Vérifier les soldes, la numérotation, les PDF et les pièces sur la cible privée avant toute bascule. Les tests automatisés de reprise utilisent PostgreSQL local et un stockage simulé. La reprise d’infrastructure réelle reste à exercer séparément.
