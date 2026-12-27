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
  | "import"
  | "groupe"
  | "production"
  | "atelier"
  | "comptabilite"
  | "immobilisations";

/* ---------- Organisation, rôles, utilisateurs ---------- */

export type Societe = {
  nom: string; activite: string; rccm: string; niu: string; adresse: string; telephone: string; email: string; banque: string; rib: string;
};
/* ---------- Groupe multi-pays ---------- */

export type Devise = { code: string; nom: string; symbole: string; /** valeur d'une unité en euros */ tauxEur: number };
export type Groupe = { nom: string; deviseConsolidation: string; tauxMisAJour: string };
export type Region = { id: string; nom: string; dirigeant: string };
/** Filiale = société (entité juridique) d'un pays. */
export type Filiale = {
  id: string; nom: string; pays: string; codePays: string; regionId: string; devise: string; tva: number; mentionTva: string;
  rccm: string; idFiscalLibelle: string; idFiscal: string; adresse: string; telephone: string; email: string; banque: string; rib: string; dirigeant: string;
};
export type Agence = { id: string; code: string; nom: string; ville: string; responsable: string; siege: boolean; filialeId: string; adresse?: string; telephone?: string };
export type Entrepot = { id: string; agenceId: string; nom: string };

/** Droits particuliers, en plus de l'accès aux modules. */
export type Droit =
  | "conge.responsable" | "conge.rh" | "temps.valider" | "rh.taux"
  | "achat.agence" | "achat.filiale" | "achat.region" | "achat.groupe"
  | "production.lancer"
  | "compta.saisir" | "compta.valider" | "compta.cloturer" | "compta.parametrer" | "compta.tiers" | "compta.tresorerie"
  | "immo.gerer" | "immo.valider" | "immo.inventaire" | "immo.parametrer";

/** Périmètre d'un utilisateur, résolu dynamiquement en liste d'agences. */
export type NiveauPerimetre = "groupe" | "region" | "filiale" | "agence";
export type Perimetre = { niveau: NiveauPerimetre; ids: string[] };

export type Role = { id: string; nom: string; description: string; modules: ModuleId[]; droits: Droit[]; externe?: boolean };

export type Utilisateur = {
  id: string; nom: string; email: string; roleId: string; perimetre: Perimetre;
  employeId: string | null; fournisseurId: string | null; actif: boolean;
};

/** Utilisateur connecté, avec son rôle et son périmètre résolus. */
export type Profil = Utilisateur & {
  role: string; roleNom: string; modules: ModuleId[]; droits: Droit[]; externe: boolean;
  /** "all" = tout le groupe, sinon la liste des agences accessibles */
  scope: "all" | string[];
};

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
  /** renseigné quand le client est une autre filiale du groupe (vente interne) */
  interneFilialeId?: string | null;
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
/** « Avoir » : facture soldée par un avoir, sans mouvement de trésorerie. */
export type MoyenPaiement = "Virement" | "Carte" | "Mobile Money" | "Espèces" | "Chèque" | "Effet de commerce" | "Avoir";
export type Paiement = { id: string; date: string; montant: number; moyen: MoyenPaiement; reference: string; /** écriture déjà passée par la comptabilité */ pieceId?: string };
export type Facture = {
  id: string; numero: string; agenceId: string; clientId: string; devisId: string | null; date: string; echeance: string;
  /** commande et bon de livraison facturés (facture issue d'une livraison) */
  commandeId?: string | null; livraisonId?: string | null;
  lignes: Ligne[]; montant: number; paye: number; paiements: Paiement[];
  statut: "Payée" | "Partielle" | "En attente" | "En retard"; moyen: string;
};

/** Ligne de commande client : quantité commandée, livrée et facturée. */
export type LigneCommande = Ligne & { livre: number; facture: number };
export type StatutCommandeClient = "Confirmée" | "Livrée partiellement" | "Livrée" | "Facturée" | "Annulée";
/** Commande client : née d'un devis accepté, elle réserve le stock jusqu'à la livraison. */
export type CommandeClient = {
  id: string; numero: string; agenceId: string; clientId: string; devisId: string | null; entrepotId: string;
  date: string; livraisonPrevue: string; commercial: string; adresseLivraison: string; reference: string;
  lignes: LigneCommande[]; montant: number; statut: StatutCommandeClient; note: string;
};
export type LigneLivraison = { ligneId: string; articleId: string | null; designation: string; quantite: number; lots: { numero: string; quantite: number }[] };
/** Bon de livraison : il sort le stock ; la facture est faite à partir de lui. */
export type Livraison = {
  id: string; numero: string; commandeId: string; agenceId: string; clientId: string; entrepotId: string; date: string; par: string;
  transporteur: string; receptionnaire: string; lignes: LigneLivraison[]; factureId: string | null;
};

/* ---------- Achats ---------- */

export type Fournisseur = {
  id: string; nom: string; categorie: string; categoriesArticles: string[]; ville: string; delaiJours: number; note: number;
  contact: string; email: string; telephone: string;
};
export type DemandeAchat = {
  id: string; numero: string; agenceId: string; articleId: string; quantite: number;
  origine: "Automatique (seuil)" | "Manuelle" | "Besoin de production"; statut: "À valider" | "Validée" | "Commandée"; date: string; demandeur: string;
};
export type LigneAchat = { id: string; articleId: string; quantite: number; prixUnitaire: number; recu: number; projetId: string | null };
/** 1 direction d'agence · 2 DG de filiale · 3 DG de sous-région · 4 PDG */
export type NiveauValidation = 1 | 2 | 3 | 4;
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
/** Seuils de validation des achats d'une filiale, HT dans sa devise. */
export type SeuilsAchat = { libre: number; agence: number; filiale: number; region: number };

/* ---------- Stocks ---------- */

export type Article = {
  id: string; ref: string; ean: string; nom: string; categorie: string; unite: string; prixAchat: number; prixVente: number;
  suivi: "Lot" | "Série" | "Aucun"; rotation: "FIFO" | "FEFO"; /** durée de conservation en jours */ conservation: number | null;
  /** produit fabriqué dans nos ateliers (il a une fiche produit) */
  fabrique?: boolean;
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

/* ---------- Sécurité des comptes ---------- */

/** Données de connexion d'un utilisateur. En démonstration, l'empreinte du mot de passe est calculée dans le navigateur ; le serveur utilisera Argon2. */
export type Compte = {
  utilisateurId: string; empreinte: string; doubleFacteur: boolean; telephone: string;
  echecs: number; bloqueJusqua: string | null; derniereConnexion: string | null; motDePasseModifie: string;
};
export type EvenementSecurite = {
  id: string; utilisateurId: string; date: string; appareil: string;
  type: "Connexion" | "Échec de connexion" | "Compte bloqué" | "Déconnexion" | "Session expirée" | "Mot de passe modifié" | "Mot de passe réinitialisé" | "Double vérification activée" | "Double vérification désactivée";
};
export type PolitiqueSecurite = {
  /** déconnexion automatique après ce nombre de minutes sans activité */
  inactivite: number; longueurMin: number; tentativesMax: number; /** minutes de blocage après trop d'échecs */ blocage: number;
  /** rôles pour lesquels la double vérification est obligatoire */
  doubleFacteurRoles: string[];
};

/* ---------- Intégrations ---------- */

export type Connecteur = { id: string; nom: string; description: string; actif: boolean; mvp: boolean };
export type Webhook = { id: string; url: string; evenement: string; actif: boolean; derniereLivraison: string; succes: number };
export type Regle = { id: string; nom: string; quand: string; alors: string; actif: boolean; executions: number };
export type CleApi = { id: string; nom: string; prefixe: string; perimetre: string; creeLe: string; dernierUsage: string };

/* ---------- Production ---------- */

export type Poste = {
  id: string; nom: string; agenceId: string; atelier: string; type: "Manuel" | "Machine";
  /** heures disponibles par jour ouvré */ capacite: number; coutHoraire: number; actif: boolean;
};
export type Composant = { articleId: string; quantite: number; /** taux de perte, 0,05 = 5 % */ perte: number };
export type Operation = { id: string; nom: string; posteId: string; /** minutes par lancement */ reglage: number; /** minutes par unité */ unitaire: number; consignes: string };
export type FicheProduit = { articleId: string; composants: Composant[]; operations: Operation[]; lotEconomique: number; delaiJours: number; misAJour: string };

export type StatutOF = "Planifié" | "Lancé" | "En cours" | "Terminé" | "Clôturé" | "Annulé";
export type OperationOF = {
  operationId: string; nom: string; posteId: string; /** minutes prévues */ prevu: number;
  statut: "À faire" | "En cours" | "Terminée"; qteBonne: number; qteRebut: number; debut: string | null; tempsReel: number; operateur: string | null;
};
export type ConsommationOF = { articleId: string; prevue: number; consommee: number; lots: { numero: string; quantite: number }[] };
export type EvenementOF = {
  date: string; type: "Création" | "Lancement" | "Démarrage" | "Déclaration" | "Fin d'opération" | "Arrêt" | "Fin" | "Clôture" | "Annulation";
  texte: string; par: string; posteId?: string; motif?: string; duree?: number; qteBonne?: number; qteRebut?: number;
};
export type OrdreFabrication = {
  id: string; numero: string; agenceId: string; entrepotId: string; articleId: string; quantite: number; debut: string; fin: string;
  statut: StatutOF; origine: "Commande client" | "Stock sous le seuil" | "Manuel"; devisId: string | null; priorite: "Normale" | "Urgente";
  operations: OperationOF[]; consommations: ConsommationOF[]; journal: EvenementOF[];
  lot: string | null; qteProduite: number; creePar: string; lanceLe: string | null; termineLe: string | null; clotureLe: string | null;
};
export type ParametresProduction = {
  motifsRebut: string[]; motifsArret: string[];
  cout: { mainOeuvre: boolean; machine: boolean; /** en % des coûts directs */ fraisGeneraux: number };
  /** moment où les composants sortent du stock */
  consommation: "Au démarrage" | "À la fin";
};
