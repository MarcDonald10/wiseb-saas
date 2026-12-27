# ERP WISED — Services attendus par chaque écran

Version du 11 décembre 2026. Ce document sert de point de départ au serveur (semaines du 14 et du 21 décembre).

Chaque écran lit ses données par `useApp().data` et écrit par `maj(action)`. Les fonctions de [`src/lib/actions.ts`](../src/lib/actions.ts) décrivent la règle métier attendue. Au branchement, chaque fonction devient un appel à l'API ci-dessous et la même règle s'exécute sur le serveur. Les contrôles faits dans l'interface (droits, périmètre, doublons) restent un confort : **le serveur les refait tous**.

## Conventions communes

Les conventions de l'API suivent le cahier des charges technique, section 6.4.

- **Chemins** : `/v1/...`, en JSON. Les erreurs suivent la RFC 9457 et portent un champ `code` lisible par l'interface : `DOUBLON`, `STOCK_INSUFFISANT`, `HORS_PERIMETRE`, etc.
- **Périmètre** : le serveur filtre toujours selon le périmètre de l'utilisateur (groupe, sous-région, filiale ou agence).
  - Le paramètre `perimetre=r:<id>|f:<id>|<agence>` restreint la vue à une partie de ce périmètre.
  - Sans ce paramètre, l'API renvoie tout le périmètre de l'utilisateur.
- **Montants** : chaque document est stocké dans la devise de sa filiale.
  - Le paramètre `devise=XAF` convertit les agrégats (tableaux de bord, rapports) au taux du jour.
- **Écritures** : le serveur accepte l'en-tête `Idempotency-Key`. Il est obligatoire pour la file d'envoi hors ligne.
- **Verrou optimiste** : chaque ressource a un champ `version`. Une modification concurrente renvoie `409 CONFLIT`.
- **Numérotation** : le serveur attribue les numéros (`DEV-`, `CC-`, `BL-`, `FAC-`, `BC-`, `REC-`, `TRF-`, `INV-`, `OF-`). Ils sont continus par agence et par année.
- **Pagination** : par curseur (`?apres=…&limite=50`), avec recherche `q` et tri `tri=-date`.

---

## 1. Connexion et sécurité (semaine du 14, mardi)

| Écran | Service | Rôle |
|---|---|---|
| Connexion `/login` | `POST /v1/auth/connexion` `{ email, motDePasse }` | Renvoie `{ etape: "code", jeton2fa }` ou ouvre la session. La réponse est identique pour un compte inconnu ou un mauvais mot de passe. |
| | `POST /v1/auth/code` `{ jeton2fa, code }` | Double vérification. 3 essais au plus, code valable 5 minutes. |
| | `POST /v1/auth/code/renvoi` | Au plus 1 envoi toutes les 30 s. |
| Mot de passe oublié | `POST /v1/auth/oubli` `{ email }` | Envoie un lien à usage unique valable 30 minutes. Renvoie toujours 202. |
| | `POST /v1/auth/reinitialisation` `{ jeton, motDePasse }` | Applique les règles de la politique et ferme les autres sessions. |
| Toutes les pages | `GET /v1/moi` | Profil, rôle, modules, droits, périmètre résolu (liste des agences), devise par défaut. |
| | `POST /v1/auth/deconnexion` | Journalise l'événement (`Déconnexion` ou `Session expirée`). |
| Mon profil `/profil` | `POST /v1/moi/mot-de-passe` `{ actuel, nouveau }` | Vérifie le mot de passe actuel, puis applique les règles. |
| | `POST /v1/moi/double-verification` `{ telephone }` puis `/confirmation` `{ code }` | Active la double vérification ou change de numéro. |
| | `DELETE /v1/moi/double-verification` | Refusé (`403`) si le rôle l'impose. |
| | `GET /v1/moi/evenements?limite=10` | Activité du compte. |
| Utilisateurs, onglet Sécurité | `GET/PUT /v1/securite/politique` | Fin de session (5 à 480 min), longueur minimale (8 à 64), essais (3 à 20), durée du blocage, rôles soumis à la double vérification. |
| | `GET /v1/securite/comptes` | État des comptes : bloqué, double vérification, dernière connexion. |
| | `POST /v1/utilisateurs/{id}/deblocage`, `POST /v1/utilisateurs/{id}/reinitialisation` | Actions de l'administrateur, journalisées. |

Règles du serveur :
- empreintes Argon2id ;
- blocage après N échecs, puis déblocage automatique après la durée prévue ;
- la fin de session pour inactivité est aussi contrôlée côté serveur, avec un jeton de rafraîchissement court ;
- chaque événement de sécurité est journalisé avec l'appareil et l'adresse IP.

## 2. Organisation et groupe (semaine du 14, lundi)

| Écran | Service |
|---|---|
| Groupe et pays `/groupe` | `GET/PUT /v1/groupe`, `GET/POST/PATCH /v1/regions`, `GET/POST/PATCH /v1/filiales`, `GET/POST/PATCH /v1/devises` (taux), `GET /v1/rapports/consolide?periode=&devise=` |
| Agences `/agences` | `GET/POST/PATCH /v1/agences`, `GET /v1/entrepots` |
| Utilisateurs `/utilisateurs` | `GET/POST/PATCH /v1/utilisateurs` (l'invitation envoie un lien de création du mot de passe), `GET/POST/PATCH /v1/roles`, `GET/PUT /v1/seuils-achat/{filiale}` |
| Sélecteur de périmètre | `GET /v1/perimetre` : arbre groupe → sous-régions → filiales → agences, limité aux droits |
| Tableau de bord | `GET /v1/indicateurs?perimetre=&devise=` : CA, encaissements, encours, stocks, achats, projets. Les ventes internes sont neutralisées en consolidation. |
| Import `/import` | `POST /v1/import/{type}` (CSV, contrôle à blanc puis validation), `GET /v1/import/{id}/rapport` |

## 3. Stocks et achats (semaine du 14, mercredi)

| Écran | Service | Règle portée par le serveur |
|---|---|---|
| Stocks `/stocks` | `GET /v1/stocks?perimetre=`, `GET /v1/mouvements`, `GET /v1/alertes-stock` | Disponible = physique − réservé |
| Fiche article | `GET /v1/articles/{id}` (lots, séries, mouvements) | |
| **Fiche article (création, modification)** | `POST /v1/articles`, `PATCH /v1/articles/{id}`, `PUT /v1/articles/{id}/seuils` `[{ entrepotId, seuil, emplacement }]` | Référence et EAN-13 uniques, clé de contrôle vérifiée, EAN généré s'il est vide. La durée de conservation est obligatoire en FEFO. Une ligne de stock est créée dans chaque entrepôt. |
| Transferts | `POST /v1/transferts`, `POST /v1/transferts/{id}/expedition`, `POST /v1/transferts/{id}/reception` | La sortie a lieu à l'expédition, l'entrée à la réception |
| Inventaire | `POST /v1/comptages` `{ entrepotId, lignes: [{ articleId, compte }] }` | Le stock théorique est relu par le serveur au moment de valider |
| Achats `/achats` | `GET/POST /v1/demandes-achat`, `GET/POST /v1/demandes-prix`, `POST /v1/demandes-prix/{id}/reponses` | Demande automatique sous le seuil |
| Commande fournisseur | `POST /v1/commandes-fournisseurs`, `POST /…/{id}/soumission`, `POST /…/{id}/decision` `{ approuve, commentaire }`, `POST /…/{id}/receptions` | Circuit sur 4 niveaux selon les seuils de la filiale ; la décision n'est possible qu'au niveau en cours |
| **Fiche fournisseur** | `POST /v1/fournisseurs`, `PATCH /v1/fournisseurs/{id}` | Nom unique ; les catégories doivent exister |
| Factures fournisseurs, portail | `GET/POST /v1/factures-fournisseurs` (dépôt de PDF), `PATCH …/{id}` (contrôle) | Le fournisseur ne voit que ses commandes |

## 4. Ventes (semaine du 14, jeudi)

| Écran | Service | Règle portée par le serveur |
|---|---|---|
| Ventes, clients | `GET /v1/clients`, `GET /v1/clients/{id}` (historique, encours, délai moyen de paiement) | |
| **Fiche client** | `POST /v1/clients`, `PATCH /v1/clients/{id}` | Pas deux clients du même nom dans une filiale |
| **Opportunités** | `GET/POST /v1/opportunites`, `PATCH /v1/opportunites/{id}` (étape, montant) | |
| Devis | `GET/POST /v1/devis`, `PATCH /v1/devis/{id}` (seulement en brouillon), `POST /v1/devis/{id}/envoi`, `POST /v1/devis/{id}/refus`, `POST /v1/devis/{id}/copie` | TVA et mentions de la filiale |
| **Commande client** | `POST /v1/devis/{id}/commande` `{ entrepotId, livraisonPrevue, adresseLivraison, reference, note }` | Le devis passe à « Accepté ». Les articles sont réservés dans l'entrepôt, même au-delà du disponible (le manque est signalé). |
| | `GET /v1/commandes-clients`, `GET /v1/commandes-clients/{id}` (avec disponibilité ligne à ligne) | |
| | `PATCH /v1/commandes-clients/{id}/entrepot` | La réservation du reste à livrer suit l'entrepôt |
| | `POST /v1/commandes-clients/{id}/annulation` | Possible seulement si rien n'est livré ; la réservation est libérée |
| **Livraison** | `POST /v1/commandes-clients/{id}/livraisons` `{ lignes: [{ ligneId, quantite }], transporteur, receptionnaire }` | Quantité ≤ reste ≤ disponible. Sortie de stock, réservation libérée, lots pris en FEFO ou FIFO **hors lots périmés**, mouvement `Sortie` lié au BL. |
| | `GET /v1/livraisons`, `GET /v1/livraisons/{id}` (PDF du bon : `GET …/{id}.pdf`) | |
| **Facture depuis livraison** | `POST /v1/livraisons/{id}/facture` | On facture la quantité livrée aux prix de la commande. Une seule facture par BL. La commande passe à « Facturée » quand tout est livré et facturé. |
| Facture | `GET /v1/factures/{id}`, `POST /v1/factures/{id}/paiements`, `GET /v1/factures/{id}.pdf` | |
| Paiement client `/payer/[id]` | `GET /v1/public/factures/{jeton}`, `POST /v1/public/factures/{jeton}/paiement` (Mobile Money, carte) | Lien signé, sans session |

## 5. RH et projets (semaine du 14, vendredi)

| Écran | Service | Règle portée par le serveur |
|---|---|---|
| **Fiche salarié** | `POST /v1/salaries`, `PATCH /v1/salaries/{id}` | Matricule attribué par le serveur ; e-mail unique. Le taux horaire n'est lu et écrit qu'avec le droit `rh.taux`. |
| RH `/rh` | `GET /v1/salaries`, `GET /v1/pointages?date=`, `GET /v1/conges`, `GET /v1/feuilles-temps`, `GET /v1/organigramme` | |
| Congés | `POST /v1/conges`, `POST /v1/conges/{id}/decision` | Circuit responsable puis RH ; personne ne valide sa propre demande |
| Mon espace `/moi`, **Badgeage** `/badgeage` | `POST /v1/pointages` `{ horodatage, appareil }` | **L'heure retenue est celle du badgeage envoyée par le téléphone**, pas celle de la réception. Tolérance et contrôle de cohérence (pas de sortie avant l'entrée). |
| Feuilles de temps | `PUT /v1/feuilles-temps/{semaine}`, `POST …/soumission`, `POST …/decision` | Majorations selon les règles de temps |
| Projets | `GET /v1/projets`, `POST /v1/projets`, **`PATCH /v1/projets/{id}`**, `GET/PUT /v1/projets/{id}/taches` | Fin après début ; avancement à 100 % au statut « Terminé » |

## 6. Production (semaine du 21, lundi)

| Écran | Service |
|---|---|
| Ordres de fabrication | `GET/POST /v1/ordres-fabrication`, `POST …/{id}/lancement` (réservation), `POST …/{id}/annulation`, `POST …/{id}/cloture` |
| Écran atelier `/atelier` | `POST /v1/ordres-fabrication/{id}/operations/{op}/demarrage`, `…/declaration` `{ bonnes, rebuts, motif }`, `…/fin`, `POST /v1/postes/{id}/arrets` |
| Fiches produits | `GET/POST/PATCH /v1/fiches-produits` (composants, étapes), `GET /v1/fiches-produits/{id}/cout` |
| Postes et paramètres | `GET/POST/PATCH /v1/postes`, `GET/PUT /v1/production/parametres`, `GET /v1/production/charge`, `POST /v1/production/besoins` |

## 7. Intégrations et journal (semaine du 21, mardi)

`GET/POST/DELETE /v1/cles-api`, `GET/POST/PATCH /v1/webhooks`, `GET/POST/PATCH /v1/regles`, `GET/PATCH /v1/connecteurs`, `GET /v1/journal?ressource=&utilisateur=`.

Les événements publiés sont : `commande_client.creee`, `livraison.creee`, `facture.creee`, `paiement.recu`, `stock.sous_seuil`, `commande_fournisseur.validee`, `conge.decide`, `of.termine`.

## 8. Travail sans réseau (branchement, semaine du 21, jeudi)

L'application magasinier (`/magasin`) et le badgeage (`/badgeage`) appliquent chaque saisie sur le téléphone, puis la placent dans une file d'envoi. Voir [`src/lib/hors-ligne.ts`](../src/lib/hors-ligne.ts).

| Service | Rôle |
|---|---|
| `POST /v1/synchronisation` `{ operations: [{ cle, type, horodatage, donnees }] }` | Reçoit la file dans l'ordre. Chaque opération porte une clé d'idempotence : un renvoi ne crée pas de doublon. |
| Réponse | `[{ cle, statut: "ok" \| "conflit" \| "refus", message, ressource }]` |
| `GET /v1/magasin/{entrepot}/instantane` | Ce dont le téléphone a besoin pour travailler sans réseau : articles, stocks, lots, commandes attendues, transferts, commandes clients à livrer. |

Types d'opérations : `reception`, `transfert.expedition`, `transfert.reception`, `comptage`, `livraison`, `pointage`.

En cas de conflit, par exemple un stock déjà sorti par quelqu'un d'autre, le serveur refuse l'opération et l'explique. L'interface affiche alors l'opération refusée au magasinier.
