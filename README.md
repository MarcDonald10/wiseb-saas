# ERP WISED — interface web

Interface de l'ERP WISED pour un groupe présent dans plusieurs pays : MVP (modules 11, 16, 1, 2, 3, 4) et module Production.
Elle fonctionne sans serveur métier : les données de démonstration sont générées dans `src/lib/mock.ts`
et les essais sont conservés dans le navigateur. Le bouton « Données de démonstration », en haut à droite, remet tout à zéro.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:3000. Tous les comptes de démonstration ont le mot de passe `Wised2026!` ; la liste « Comptes de démonstration » de la page de connexion remplit le formulaire.
Les comptes de direction (PDG, DG de sous-région, DG de filiale) demandent un code de double vérification : en démonstration, il s'affiche sous le champ.

Le groupe de démonstration compte 2 sous-régions, 4 filiales (Cameroun et Gabon en XAF, Côte d'Ivoire et Sénégal en XOF) et 7 agences.

| Compte | Rôle et périmètre | Pour montrer |
|---|---|---|
| Samuel Ekwalla | PDG, tout le groupe | Tableau de bord du groupe, sous-régions, pays, devises, rapport consolidé, dernier niveau de validation |
| Christelle Obiang | DG de sous-région, Afrique centrale | Cameroun et Gabon uniquement |
| Moussa Diallo | DG de sous-région, Afrique de l'Ouest | Côte d'Ivoire et Sénégal ; validation des achats de niveau 3 |
| Marc Essomba | DG de filiale, Cameroun | Les 4 agences du Cameroun |
| Aya Kouassi | DG de filiale, Côte d'Ivoire | Agence d'Abidjan, documents en XOF avec TVA à 18 % |
| Aïcha Njoya | Direction d'agence, Yaoundé | Validation des congés et des achats de niveau agence |
| Paul Tchoua | Commercial, Douala | Devis, facture, lien de paiement |
| Brice Fotso | Magasinier, Bafoussam | Application magasinier (`/magasin`) |
| Carine Mbarga | Ressources humaines, Cameroun | Validation finale des congés, feuilles de temps |
| Thierry Tchoua | Chef de projet, Douala | Projets, validation des temps |
| Gisèle Manga | Responsable de production, Douala | Ordres de fabrication, fiches produits, besoins, coûts, traçabilité |
| Rodrigue Ngando | Opérateur de production, Douala | Écran atelier (`/atelier`) |
| Joël Talla | Employé, Douala | Espace employé : badgeage, congés, feuille de temps |
| Linda Ngo | Fournisseur SolarTech Afrique | Portail fournisseur (`/fournisseur`) |

## Écrans

| Domaine | Écrans |
|---|---|
| Connexion et sécurité | Connexion par e-mail et mot de passe, double vérification, mot de passe oublié, blocage après plusieurs essais, fin de session après inactivité, page « Mon profil » (`/profil`), onglet « Sécurité des comptes » |
| Travail sans réseau | Applications installables sur le téléphone : magasinier (`/magasin`, avec la livraison des commandes clients) et badgeage (`/badgeage`). Sans réseau, les saisies sont gardées puis envoyées au retour de la connexion. |
| Groupe multi-pays | Sélecteur de périmètre (groupe, sous-région, pays, agence) et devise d'affichage ; Groupe et pays (`/groupe`) : organisation, filiales, devises et taux, rapport consolidé exportable |
| RH (module 11) | Mon espace (`/moi`), RH : congés et circuit de validation, feuilles de temps, pointage, salariés, organigramme |
| Ventes (module 2) | Clients et opportunités (création, modification), éditeur de devis (TVA du pays), commande client qui réserve le stock (`/ventes/commandes/[id]`), bon de livraison qui sort le stock (`/ventes/livraisons/[id]`), facture faite à partir de la livraison, page de paiement client (`/payer/[id]`) |
| Achats (module 1) | Commandes avec validation sur 4 niveaux (agence, filiale, sous-région, PDG), réception, demandes d'achat et de prix, factures fournisseurs, portail fournisseur |
| Stocks (module 3) | Articles, alertes, fiche article (lots FEFO/FIFO, séries, code-barres), transferts entre agences et entre pays, application magasinier |
| Production | Ordres de fabrication (`/production`), fiches produits (composants et étapes), postes et paramètres, planning de charge, besoins, coûts réels, traçabilité des lots, écran atelier |
| Projets (module 4) | Gantt interactif, Kanban, rentabilité |
| Administration (module 16) | Utilisateurs et rôles (périmètre sur 4 niveaux, droits), seuils de validation par filiale, import CSV, intégrations, agences |

## Ce qui est paramétrable dans l'application

Pays, filiales, sous-régions et dirigeants · devises, taux de change et devise de consolidation · TVA et mentions légales par pays ·
seuils de validation des achats par filiale · rôles et droits (dont « lancer les ordres de fabrication ») · postes et machines ·
motifs de rebut et d'arrêt · méthode de calcul du coût de revient · moment de sortie des composants du stock.

## Organisation du code

| Dossier | Contenu |
|---|---|
| `docs/` | Cahier des charges technique, services attendus du serveur (`SERVICES_API.md`), plans de travail |
| `tests/e2e.mjs` | Tests de bout en bout (Edge ou Chrome) : `npm run build`, `npx next start -p 3457`, puis `npm run test:e2e -- http://localhost:3457` |
| `src/app/(app)` | Écrans de l'ERP, avec la navigation |
| `src/app/magasin`, `atelier`, `fournisseur`, `payer` | Applications à part : magasinier, écran atelier, portail fournisseur, paiement client |
| `src/components` | Design system (`ui.tsx`), tableaux, Kanban, feuille de temps, documents de vente, codes-barres |
| `src/lib/store.tsx` | Session, périmètre (groupe, sous-région, pays, agence), devises, rôles et droits, sauvegarde locale |
| `src/lib/actions.ts` | Règles métier : circuits de validation, réception, inventaire, paiements, production |
| `src/lib/calculs.ts`, `import.ts` | Calculs (conversion des devises, consolidation, coûts de revient, charge des postes, heures supplémentaires, péremption) et import CSV |

## Brancher le serveur métier

Les écrans lisent par `useApp().data` et écrivent par `maj(action)`, avec les fonctions de `src/lib/actions.ts`. La liste complète des services, écran par écran, est dans [`docs/SERVICES_API.md`](docs/SERVICES_API.md).
Chacune correspond à un appel d'API à venir (`POST /v1/conges/{id}/decision`, `POST /v1/commandes/{id}/receptions`…).
Les droits affichés ici ne sont qu'un confort d'interface : le serveur doit les vérifier.
