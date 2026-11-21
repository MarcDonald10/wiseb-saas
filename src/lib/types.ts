export type ModuleId =
  | "tableau-de-bord"
  | "moi"
  | "ventes"
  | "achats"
  | "stocks"
  | "magasin"
  | "projets"
  | "rh"
  | "agences"
  | "integrations"
  | "utilisateurs"
  | "import";

/* ---------- Organisation, rôles, utilisateurs ---------- */

export type Societe = {
  nom: string; activite: string; rccm: string; niu: string; adresse: string; telephone: string; email: string; banque: string; rib: string;
};
export type Agence = { id: string; code: string; nom: string; ville: string; responsable: string; siege: boolean; adresse?: string; telephone?: string };
export type Entrepot = { id: string; agenceId: string; nom: string };

/** Droits particuliers, en plus de l'accès aux modules. */
export type Droit = "conge.responsable" | "conge.rh" | "temps.valider" | "achat.agence" | "achat.groupe" | "rh.taux";

export type Role = { id: string; nom: string; description: string; modules: ModuleId[]; droits: Droit[]; externe?: boolean };

export type Utilisateur = {
  id: string; nom: string; email: string; roleId: string;
  /** "all" = périmètre groupe (vue consolidée autorisée), sinon liste d'agences */
  scope: "all" | string[];
  employeId: string | null; fournisseurId: string | null; actif: boolean;
};

/** Utilisateur connecté, avec son rôle résolu. */
export type Profil = Utilisateur & { role: string; roleNom: string; modules: ModuleId[]; droits: Droit[]; externe: boolean };

/* ---------- RH ---------- */

export type Employe = {
  id: string; matricule: string; agenceId: string; nom: string; poste: string; departement: string;
  contrat: "CDI" | "CDD" | "Stage"; dateEntree: string; tauxHoraire: number; email: string; telephone: string;
  /** jours de congé acquis sur l'année en cours */
  congesAcquis: number;
  statut: "Présent" | "Absent" | "En congé";
};
export type EtapeConge = "Responsable" | "RH";
export type Conge = {
  id: string; agenceId: string; employeId: string; type: string; debut: string; fin: string; jours: number; motif: string;
  statut: "En attente" | "Approuvé" | "Refusé";
  /** étape en cours du circuit ; null une fois la décision prise */
  etape: EtapeConge | null;
  historique: { etape: EtapeConge | "Demande"; decision: string; par: string; date: string }[];
};
export type Pointage = {
  id: string; agenceId: string; employeId: string; date: string; entree: string; sortie: string | null;
  heures: number; heuresSup: number;
};
export type LigneTemps = { id: string; projetId: string | null; activite: string; heures: number[] };
export type FeuilleTemps = {
  id: string; employeId: string; agenceId: string; /** lundi de la semaine */ semaine: string;
  lignes: LigneTemps[]; /** heures de nuit (incluses dans les heures), par jour */ nuit: number[];
  statut: "Brouillon" | "Soumise" | "Validée" | "Rejetée"; commentaire: string;
};
export type ReglesTemps = {
  dureeLegale: number;
  tranches: { jusqua: number | null; taux: number }[];
  majorationNuit: number; nuitDebut: string; nuitFin: string;
};

/* ---------- Ventes ---------- */

export type Contact = { nom: string; fonction: string; telephone: string; email: string };
export type Client = {
  id: string; agenceId: string; nom: string; secteur: string; ville: string; adresse: string;
  contact: string; telephone: string; email: string; contacts: Contact[];
};
export type Etape = "Prospect" | "Qualifié" | "Proposition" | "Négociation" | "Gagné";
export type Opportunite = {
  id: string; agenceId: string; clientId: string; titre: string; montant: number; etape: Etape; commercial: string;
};
/** Ligne de devis ou de facture. remise et tva sont des taux (0,1 = 10 %). */
export type Ligne = { id: string; articleId: string | null; designation: string; quantite: number; prixUnitaire: number; remise: number; tva: number };
export type Devis = {
  id: string; numero: string; agenceId: string; clientId: string; date: string; validite: string; commercial: string;
  lignes: Ligne[]; montant: number; notes: string;
  statut: "Brouillon" | "Envoyé" | "Accepté" | "Refusé";
};
export type MoyenPaiement = "Virement" | "Carte" | "Mobile Money" | "Espèces";
export type Paiement = { id: string; date: string; montant: number; moyen: MoyenPaiement; reference: string };
export type Facture = {
  id: string; numero: string; agenceId: string; clientId: string; devisId: string | null; date: string; echeance: string;
  lignes: Ligne[]; montant: number; paye: number; paiements: Paiement[];
  statut: "Payée" | "Partielle" | "En attente" | "En retard"; moyen: string;
};

/* ---------- Achats ---------- */

export type Fournisseur = {
  id: string; nom: string; categorie: string; categoriesArticles: string[]; ville: string; delaiJours: number; note: number;
  contact: string; email: string; telephone: string;
};
export type DemandeAchat = {
  id: string; numero: string; agenceId: string; articleId: string; quantite: number;
  origine: "Automatique (seuil)" | "Manuelle"; statut: "À valider" | "Validée" | "Commandée"; date: string; demandeur: string;
};
export type LigneAchat = { id: string; articleId: string; quantite: number; prixUnitaire: number; recu: number; projetId: string | null };
export type NiveauValidation = 1 | 2;
export type Validation = {
  niveau: NiveauValidation; libelle: string; statut: "En attente" | "Approuvé" | "Refusé"; par: string | null; date: string | null; commentaire: string;
};
export type StatutCommande = "Brouillon" | "En validation" | "Refusée" | "Envoyée" | "Confirmée" | "Reçue partiellement" | "Reçue";
export type CommandeFournisseur = {
  id: string; numero: string; agenceId: string; fournisseurId: string; date: string; livraisonPrevue: string;
  lignes: LigneAchat[]; /** montant HT */ montant: number; statut: StatutCommande; validations: Validation[];
  creePar: string; note: string; confirmeeLe: string | null;
};
export type Reception = {
  id: string; numero: string; commandeId: string; agenceId: string; entrepotId: string; date: string; par: string;
  lignes: { ligneId: string; articleId: string; quantite: number; lot: string | null; peremption: string | null }[];
};
export type ReponsePrix = { fournisseurId: string; prixUnitaire: number; delaiJours: number; commentaire: string; date: string };
export type DemandePrix = {
  id: string; numero: string; agenceId: string; articleId: string; quantite: number; date: string; dateLimite: string;
  fournisseurIds: string[]; reponses: ReponsePrix[]; statut: "Ouverte" | "Clôturée"; retenu: string | null;
};
export type FactureFournisseur = {
  id: string; numero: string; fournisseurId: string; commandeId: string; agenceId: string; date: string; echeance: string;
  montant: number; fichier: string; statut: "À contrôler" | "Conforme" | "Écart";
};
/** Seuils de validation des achats d'une agence, en FCFA HT. */
export type SeuilsAchat = { libre: number; agence: number };

/* ---------- Stocks ---------- */

export type Article = {
  id: string; ref: string; ean: string; nom: string; categorie: string; unite: string; prixAchat: number; prixVente: number;
  suivi: "Lot" | "Série" | "Aucun"; rotation: "FIFO" | "FEFO"; /** durée de conservation en jours */ conservation: number | null;
};
export type Stock = {
  articleId: string; entrepotId: string; physique: number; reserve: number; seuil: number; emplacement: string; dernierComptage: string;
};
export type Lot = { id: string; articleId: string; entrepotId: string; numero: string; quantite: number; entree: string; peremption: string | null };
export type Mouvement = {
  id: string; date: string; agenceId: string; entrepotId: string; articleId: string;
  type: "Entrée" | "Sortie" | "Transfert" | "Ajustement"; quantite: number; reference: string; lot: string | null; par: string;
};
export type Transfert = {
  id: string; numero: string; deAgenceId: string; versAgenceId: string; articleId: string; quantite: number;
  statut: "Demandé" | "Expédié" | "En transit" | "Reçu"; date: string;
};
export type Comptage = {
  id: string; numero: string; date: string; agenceId: string; entrepotId: string; par: string;
  lignes: { articleId: string; theorique: number; compte: number }[];
};

/* ---------- Projets ---------- */

export type Projet = {
  id: string; code: string; nom: string; agenceId: string; clientId: string; chef: string; debut: string; fin: string;
  budget: number; prixVente: number; coutTemps: number; coutAchats: number; avancement: number;
  statut: "En cours" | "En retard" | "Terminé" | "Planifié";
};
export type StatutTache = "À faire" | "En cours" | "En revue" | "Terminé";
export type Tache = {
  id: string; projetId: string; titre: string; responsable: string; statut: StatutTache; debut: string; fin: string;
  dependances: string[]; jalon: boolean;
};

/* ---------- Intégrations ---------- */

export type Connecteur = { id: string; nom: string; description: string; actif: boolean; mvp: boolean };
export type Webhook = { id: string; url: string; evenement: string; actif: boolean; derniereLivraison: string; succes: number };
export type Regle = { id: string; nom: string; quand: string; alors: string; actif: boolean; executions: number };
export type CleApi = { id: string; nom: string; prefixe: string; perimetre: string; creeLe: string; dernierUsage: string };
