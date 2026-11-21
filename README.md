# ERP WISED — interface web du MVP

Interface du MVP (modules 11, 16, 1, 2, 3, 4) avec gestion multi-agences et vue consolidée.
Elle fonctionne sans serveur métier : les données de démonstration sont générées dans `src/lib/mock.ts`
et les essais sont conservés dans le navigateur. Le bouton « Données de démonstration », en haut à droite, remet tout à zéro.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:3000 et choisir un compte.

| Compte | Rôle et périmètre | Pour montrer |
|---|---|---|
| Marc Essomba | Direction générale, toutes les agences | Vue consolidée, validation des achats au niveau groupe, utilisateurs, import, Gantt |
| Aïcha Njoya | Direction d'agence, Yaoundé | Validation des congés (étape responsable) et des achats (niveau agence) |
| Paul Tchoua | Commercial, Douala | Devis, facture, lien de paiement |
| Brice Fotso | Magasinier, Bafoussam | Application magasinier (`/magasin`) |
| Carine Mbarga | Ressources humaines, toutes les agences | Validation finale des congés, feuilles de temps |
| Thierry Tchoua | Chef de projet, Douala | Projets, validation des temps |
| Joël Talla | Employé, Douala | Espace employé : badgeage, congés, feuille de temps |
| Linda Ngo | Fournisseur SolarTech Afrique | Portail fournisseur (`/fournisseur`) |

## Écrans

| Domaine | Écrans |
|---|---|
| RH (module 11) | Mon espace (`/moi`), RH : congés et circuit de validation, feuilles de temps, pointage, salariés, organigramme |
| Ventes (module 2) | Liste, fiche client, éditeur de devis, facture imprimable, page de paiement client (`/payer/[id]`) |
| Achats (module 1) | Commandes avec circuit de validation, réception, demandes d'achat et de prix, factures fournisseurs, portail fournisseur |
| Stocks (module 3) | Articles, alertes de rupture et de péremption, fiche article (lots FEFO/FIFO, séries, code-barres), application magasinier |
| Projets (module 4) | Gantt interactif (glisser, dépendances, jalons, chemin critique), Kanban, rentabilité |
| Administration (module 16) | Utilisateurs et rôles, circuits de validation, import CSV avec rapport d'erreurs, intégrations, agences |

## Organisation du code

| Dossier | Contenu |
|---|---|
| `docs/` | Cahier des charges technique, plan de la semaine |
| `src/app/(app)` | Écrans de l'ERP, avec la navigation |
| `src/app/magasin`, `fournisseur`, `payer` | Applications à part : magasinier, portail fournisseur, paiement client |
| `src/components` | Design system (`ui.tsx`), tableaux, Kanban, feuille de temps, documents de vente, codes-barres |
| `src/lib/store.tsx` | Session, périmètre d'agences, rôles et droits, sauvegarde locale |
| `src/lib/actions.ts` | Règles métier : circuits de validation, réception, inventaire, paiements |
| `src/lib/calculs.ts`, `import.ts` | Calculs (totaux, heures supplémentaires, péremption) et import CSV |

## Brancher le serveur métier

Les écrans lisent par `useApp().data` et écrivent par `maj(action)`, avec les fonctions de `src/lib/actions.ts`.
Chacune correspond à un appel d'API à venir (`POST /v1/conges/{id}/decision`, `POST /v1/commandes/{id}/receptions`…).
Les droits affichés ici ne sont qu'un confort d'interface : le serveur doit les vérifier.
