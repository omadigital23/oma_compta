# SOJIF Compta — Revue du 17 décembre 2026

## Suivi après corrections

Le plan reprend les 1 339 entrées de la [nomenclature SYSCOHADA révisée](https://plan-comptable-ohada.com/nouvelle-norme-2016/plan-comptable-syscohada.html). Les écritures manuelles utilisent les classes 1 à 8. Contrôler les subdivisions utilisées et le classement des comptes propres au dossier.

Le bilan, le résultat, les flux et les notes servent à préparer les états annuels. Vérifier les écarts, les comparatifs, les reclassements et les tableaux annexes requis. Utiliser le modèle officiel applicable pour le dépôt suivant le [guide SEN-ETAFI](https://sen-etafi.dgid.sn/assets/guide/sen-etafi_guide%20d%27utilisation_contribuable.pdf). L’export Excel ne réalise ni la certification ni le dépôt.

La grille ci-dessous décrit le diagnostic initial. Les changements suivants le complètent.

- **Facturation.** Date de prestation, reprise de numérotation sur dossier vide, avoirs partiels et totaux imprimables, remboursements, avances sur services, retenues et références de récépissés. Le règlement saisi est le net versé. Une retenue exige une attestation. Les taux, l’éligibilité et les justificatifs restent à contrôler.
- **Exercice.** Saisie des soldes initiaux, plan extensible, inventaire et notes, comparaison N et N−1, résultat et flux classés par contrepartie. La clôture de décembre solde les classes 6 à 8 vers 131 ou 139 et conserve les soldes au bilan. Les reclassements de bilan, les cas complexes de flux, les annexes réglementaires et l’affectation du résultat restent à vérifier. Le journal de trésorerie ne constitue pas la liasse SMT.
- **Fiscalité.** Préparation mensuelle de TVA, corrections et reports saisis, suivi des dépôts externes et export JSON. Le calcul exclut les mouvements associés au 444. Vérifier les dates d’exigibilité, les règlements d’impôts et les ventilations. Pas de télétransmission DGID.
- **Immobilisations.** Fiches par composant, acquisition via 481, perte de valeur et sortie hors activités ordinaires. Vérifier les dotations de sortie en cours d’année, reprises de pertes et écarts fiscaux. Le plan linéaire répartit la perte sur la durée restante à partir du lendemain.
- **Archives.** Fichiers privés jusqu’à 2 Mo, empreinte SHA-256, contrôle de relecture JSON sans réinjection dans le dossier actif. Conserver les fichiers séparément. La rétention décennale, la restauration complète après incident et la capacité de stockage exigent un suivi opérationnel.

## Décision d’utilisation initiale

La version locale permet de contrôler les factures, les règlements et les écritures courantes sur le périmètre testé. Elle ne couvre pas toute la tenue légale des livres et des états de fin d’exercice. Ne pas la prendre comme seule source de déclaration, de dépôt ou d’archivage. Les évolutions ci-dessous sont locales, par rapport à la version publique 4625877. Aucune pièce réelle n’a été modifiée pour cette revue.

La référence générale pour une entreprise commerciale ordinaire au Sénégal est le SYSCOHADA révisé, annexé à l’AUDCIF de 2017, applicable depuis le 1er janvier 2018 aux comptes personnels des entités concernées. Le SYSCOA est le référentiel historique de l’UEMOA. Ne pas mélanger ses anciennes règles et celles du SYSCOHADA révisé. Vérifier d’abord les éventuels référentiels sectoriels. Voir la [publication officielle OHADA](https://www.ohada.org/publication-du-nouvel-acte-uniforme-relatif-au-droit-comptable-et-a-l-information-financiere-audcif/) et le [guide d’audit de l’UEMOA](https://www.e-docucenter.uemoa.int/sites/default/files/2026-05/UEMOA_Guide%20audit%20financier_V7.pdf#page=25).

## Paramètres à établir avec les documents du cabinet

| Justificatif ou information | Décision à prendre |
|---|---|
| NINEA, immatriculation, forme juridique, identité complète et adresse exacte | Comparer les documents originaux avec les mentions de la facture. La ville et le seul nom commercial du [site de SOJIF](https://www.sojifconsulting.com/fr) ne suffisent pas. |
| Activité, chiffre d’affaires HT de l’exercice, dates de l’exercice et éventuelle option | Pour des services, l’[article 13 de l’AUDCIF](https://lex.cameroun.cc/fr/ohada/audcif-2017/art-13) fixe un seuil strictement inférieur à 30 millions FCFA HT annuels pour le système minimal de trésorerie, sauf option. Le moteur actuel comptabilise des créances et dettes dès validation. Il ne produit pas le SMT. L’exercice supposé est calendaire. |
| Situation fiscale DGID et nature des prestations | Vérifier l’assujettissement à la TVA et les exceptions. Le taux général de [18 %](https://www.lexenegal.sn/code/code-general-impots/cgi-article-369) ne détermine pas le régime du cabinet. Ne pas sélectionner la CGU pour une personne morale ou pour une activité exclue, notamment les BNC. Voir les [articles 135](https://www.lexenegal.sn/code/code-general-impots/cgi-article-135) et [136](https://www.lexenegal.sn/code/code-general-impots/cgi-article-136) du CGI. |
| Dernière facture de chaque série, balance d’ouverture et liste des créances | Ne pas redémarrer une série en cours à FA-000001. Prévoir une reprise contrôlée et rapprocher les soldes sans enregistrer deux fois les ventes. |
| Statut du prestataire et du payeur, attestations de retenue et dates des avances | Examiner l’[article 200 du CGI](https://www.lexenegal.sn/code/code-general-impots/cgi-article-200) dans les cas visés, notamment certaines prestations de personnes physiques résidentes à partir de 25 000 FCFA, taux de 5 % du brut HT sous conditions. Aucune retenue automatique. Un règlement net de retenue ne suffit pas à solder correctement la créance. Les avances peuvent anticiper le fait générateur de TVA selon l’[article 362](https://www.lexenegal.sn/code/code-general-impots/cgi-article-362). |

## Contrôles par domaine

| Domaine | Résultat et portée | Risque restant |
|---|---|---|
| Facture sénégalaise | Identité, date, numérotation continue par dossier pour les ventes validées, prix TTC, montant et taux de TVA dans le cas taxable. Les brouillons ne consomment aucun numéro. Un champ distinct de référence légale est demandé localement pour les ventes à taux nul hors CGU. La CGU ne ventile pas de TVA. | Les mentions ne sont pas authentifiées. Contrôler la réalité de la livraison, sa date, la taxe spécifique éventuelle, la justification et les régimes particuliers. Un taux par document. [CGI art. 447](https://drs-sfd.gouv.sn/sitedrs/documents/Loi_2012-31_relatif_au_CGI.pdf#page=169) et [texte consolidé](https://www.lexenegal.sn/code/code-general-impots/cgi-article-447). |
| Correction commerciale | L’annulation interne conserve le numéro. | Un document rectificatif doit identifier clairement la facture initiale et comporter les mentions exigées. La duplication ou l’extourne seule ne produit pas un avoir fiscal. Prévoir aussi les avoirs partiels et remboursements. |
| Facturation électronique | Impression et enregistrement PDF disponibles. | La [loi de finances 2025, art. 25](https://budget.sec.gouv.sn/documents/public_download/675c6efd-98cc-4b1c-8188-41250a2a028a/telechargement#page=38) ajoute le II à l’article 447. Aucun raccordement à un dispositif fiscal dans cette version. Les modalités, le calendrier et l’éligibilité du cabinet restent à confirmer auprès de la DGID. L’absence d’arrêté trouvé ne vaut pas dispense. |
| Journal, grand livre et balance | Écritures à deux comptes, calculs au franc, contrôle d’égalité débit-crédit dans les tests. Ajout local des soldes d’ouverture et de fin avec mouvements débiteurs et créditeurs, y compris les comptes sans mouvement. [AUDCIF art. 19](https://lex.cameroun.cc/fr/ohada/audcif-2017/art-19). | La balance reprend les mouvements disponibles. Pour une nouvelle année, les reports exigent les écritures de clôture et d’ouverture correctes. Pas de livre d’inventaire complet ni de génération des états annuels et notes. |
| Correction d’erreur | Pour les nouvelles corrections de l’exercice courant, mêmes comptes et montants négatifs. L’ancienne méthode sur comptes inversés est conservée uniquement pour lire les anciennes corrections sans réécrire leur historique. [AUDCIF art. 20](https://www.droit-afrique.com/uploads/OHADA-Acte-uniforme-2017-droit-comptable-information-financiere.pdf#page=8). | Ressaisir la bonne opération après correction. Les erreurs antérieures sont bloquées dans le parcours automatique. Analyser le caractère significatif, le report à nouveau et les notes annexes. Ne pas assimiler retour commercial et erreur de saisie. |
| Clôture informatique | Validation dès comptabilisation. Ajout local d’un verrou mensuel volontaire et séquentiel. La date d’origine est conservée pour les opérations tardives reportées au premier jour ouvert. Nouvelle facture de vente antidatée en période fermée bloquée. [AUDCIF art. 22](https://lex.cameroun.cc/fr/ohada/audcif-2017/art-22). | La validation ne doit pas dépasser le mois. La clôture informatique intervient au moins trimestriellement, au plus tard à la fin du trimestre suivant. Le logiciel ne garantit pas que l’utilisateur réalisera l’opération dans les délais. Pas de clôture annuelle automatisée. Vérifier les justificatifs, rapprochements et sauvegardes avant verrouillage. |
| Immobilisations | Linéaire au prorata des jours sur la durée, coût moins valeur résiduelle, contrôle de fin de tableau et blocage du doublon de dotation. [Guide d’application SYSCOHADA](https://www.ohada.com/uploads/actualite/3504/Guide-d-application-du-SYSCOHADA.pdf#page=64). | L’écriture d’acquisition reste manuelle. Vérifier date de disponibilité, durée utile, composants, dépréciations, cessions et différences fiscales. Le calcul retenu n’est pas une règle fiscale universelle. |
| Conservation | Versions successives dans PostgreSQL, accès applicatif limité, export JSON. | L’[article 24](https://lex.cameroun.cc/fr/ohada/audcif-2017/art-24) prévoit dix ans pour les livres et justificatifs. Les versions ne prouvent pas cette conservation. Tester restauration, intégrité, exports indépendants et archivage des pièces. La limite actuelle de 4 000 000 octets par version pour tous les dossiers nécessite de surveiller la capacité. |

## Correspondance du plan de comptes

Les numéros suivants servent de repères pour les opérations prises en charge. Contrôler les subdivisions du dossier à partir du [guide SYSCOHADA](https://www.ohada.com/uploads/actualite/3504/Guide-d-application-du-SYSCOHADA.pdf) et de l’[index de comptes](https://nigercompta.com/comptes/). Le module de saisie manuelle valide la forme du numéro, pas son existence ni son adéquation à la pièce.

| Opération | Débit | Crédit |
|---|---|---|
| Services taxables à crédit | 411 TTC | 706 HT et 4432 TVA |
| Vente de marchandises | 411 TTC | 701 HT et 4431 TVA |
| Achat de marchandises à crédit, TVA intégralement déductible | 601 HT et 4452 TVA | 401 TTC |
| Prestations externes admissibles | Compte de charge adapté, 4454 si déductible | 401 |
| Règlement reçu | 521 banque, 5711 espèces en monnaie nationale ou 552 mobile | 411 |
| Paiement fournisseur | 401 | Compte de trésorerie concerné |
| Dotation corporelle | 6813 | 2831, 2844 ou 2845 suivant la catégorie suivie |

Les anciennes écritures en 571 ou 55 restent à leurs comptes. Rapprocher les soldes avant toute ventilation. Les comptes 443 et 445 ne déterminent pas à eux seuls une déclaration de TVA. Vérifier exigibilité, crédits antérieurs et droit à déduction.

## Reproduction des contrôles

Exécuter npm test, npm run lint et npm run build dans le dossier du projet. Les tests de base utilisent PostgreSQL en mémoire. Aucun accès en écriture au dossier du cabinet. Les contrôles métier figurent dans [tests/books.mjs](tests/books.mjs), le traitement dans [lib/books.ts](lib/books.ts) et la présentation dans [app/reports.tsx](app/reports.tsx).

La simulation isolée de 250 000 HT donne 45 000 de TVA à 18 % et 295 000 TTC. Après 100 000 puis 195 000 reçus, la créance est nulle. Pour une erreur intégralement annulée dans la même période, les mouvements sur 411, 706 et 4432 reviennent à zéro. Le test d’ouverture distinct porte sur une créance de 1 593, un versement de 1 000 et un solde de 593 FCFA. Un règlement de valeur 20 janvier reçu dans le système après verrouillage du 31 janvier est enregistré au 1er février avec conservation du 20 janvier.

Ces scénarios vérifient le comportement du logiciel, pas les pièces authentiques de SOJIF. Avant mise en service des changements, déployer ensemble la fonction comptable et l’interface en préproduction, vérifier le parcours connecté, les impressions et la restauration. Ne jamais tester une clôture sur le dossier réel.
