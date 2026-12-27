/** Types du module Finance : comptabilité générale, tiers et immobilisations (SYSCOHADA révisé). */

/* ---------- Paramétrage ---------- */

export type SystemeComptable = "Normal" | "Allégé" | "Minimal de trésorerie";
export type StatutPeriode = "Ouvert" | "Clôturé provisoirement" | "Clôturé définitivement";
export type Periode = { mois: string; statut: StatutPeriode };
export type Exercice = {
  id: string; societeId: string; debut: string; fin: string; statut: StatutPeriode; periodes: Periode[];
  /** balance figée (exercice repris de l'ancien logiciel) : compte → solde débiteur positif, créditeur négatif */
  soldes?: Record<string, number>;
  /** états figés à la clôture définitive */
  archive?: { date: string; par: string; resultat: number; empreinte: string };
};
export type ParametresSociete = {
  societeId: string; systeme: SystemeComptable; exigibilite: "Facturation" | "Encaissement"; formulaireTva: string;
  /** durée légale de conservation, en années */ conservation: number;
  /** blocage (sinon simple alerte) quand un client dépasse son plafond */ blocagePlafond: boolean;
  tranchesAgees: number[];
  /** dépréciation des créances selon l'ancienneté du retard */ reglesCreances: { jours: number; taux: number }[];
  seuilCapitalisation: number; fiscalParallele: boolean;
  /** coefficients du dégressif selon la durée, en années */ coefficients: { jusqua: number; coefficient: number }[];
};

export type NatureCompte = "Bilan" | "Tiers" | "Trésorerie" | "Gestion" | "HAO" | "Hors bilan";
export type CompteGeneral = { numero: string; intitule: string; nature: NatureCompte; sens: "D" | "C"; officiel: boolean; actif: boolean };
export type TypeJournal = "Ventes" | "Achats" | "Banque" | "Caisse" | "Opérations diverses" | "À-nouveaux" | "Paie" | "Immobilisations" | "Stocks" | "Clôture";
export type Journal = { code: string; nom: string; type: TypeJournal };
export type Schema = { id: string; operation: string; critere: string; compte: string };
export type Taxe = { id: string; societeId: string; libelle: string; taux: number; collectee: string; deductible: string; actif: boolean };
export type TauxChange = { id: string; devise: string; date: string; /** valeur d'une unité en francs CFA */ taux: number };

/* ---------- Écritures ---------- */

export type LigneEcriture = {
  id: string; compte: string; libelle: string; debit: number; credit: number;
  tiersId?: string; echeance?: string;
  /** MAJUSCULES = lettrage soldé, minuscules = lettrage partiel */ lettre?: string;
  devise?: string; montantDevise?: number;
  /** sections analytiques : axe → section */ an?: Record<string, string>;
  /** ligne de relevé bancaire pointée */ pointe?: string;
  litige?: string;
};
export type PieceJointe = { nom: string; taille: number };
export type Piece = {
  id: string; societeId: string; agenceId: string; exerciceId: string; journal: string; numero: string; date: string; dateValeur?: string;
  reference: string; libelle: string; etat: "Brouillard" | "Validée"; lignes: LigneEcriture[];
  /** clé du document à l'origine de l'écriture automatique */ origine?: string;
  /** facture rattachée (vente et ses règlements) */ doc?: string;
  jointes?: PieceJointe[]; creePar: string; creeLe: string; valideePar?: string;
  contrePasse?: string; contrePasseePar?: string;
  /** écriture de détermination du résultat : exclue du compte de résultat */ cloture?: boolean;
};
export type NouvelleLigne = Omit<LigneEcriture, "id">;
export type NouvellePiece = Omit<Piece, "id" | "exerciceId" | "numero" | "etat" | "lignes" | "creePar" | "creeLe"> & { lignes: NouvelleLigne[] };
export type Anomalie = { id: string; date: string; origine: string; motifs: string[]; piece: NouvellePiece };
export type Modele = { id: string; nom: string; societeId: string; journal: string; libelle: string; recurrence: "Aucune" | "Mensuelle"; /** dernier mois généré */ dernier?: string; lignes: NouvelleLigne[] };

/* ---------- Tiers ---------- */

export type RoleTiers = "Client" | "Fournisseur" | "Personnel" | "Organisme" | "Associé";
export type RegimeTiers = "Assujetti à la TVA" | "Exonéré" | "Retenue à la source";
export type ModeReglement = "Virement" | "Chèque" | "Espèces" | "Effet de commerce" | "Mobile Money" | "Carte";
export type Coordonnees = { banque: string; compte: string };
export type Tiers = {
  id: string; code: string; nom: string; roles: RoleTiers[]; clientId?: string; fournisseurId?: string; employeId?: string;
  /** société de rattachement ; absente si le tiers est commun au groupe */ societeId?: string;
  idFiscal: string; rccm: string; adresse: string; contact: string; telephone: string; email: string; devise: string;
  regime: RegimeTiers; retenue: number; mode: ModeReglement; tranches: { part: number; jours: number }[];
  coordonnees: Coordonnees; demande?: Coordonnees & { par: string; date: string };
  plafond: number; douteux: boolean; compteClient: string; compteFournisseur: string;
  historique: { date: string; par: string; texte: string }[];
};
export type Relance = { id: string; societeId: string; tiersId: string; date: string; niveau: 1 | 2 | 3; canal: "Courrier" | "E-mail" | "SMS"; montant: number; texte: string; par: string };

/* ---------- Trésorerie ---------- */

export type CompteTresorerie = { id: string; societeId: string; nom: string; type: "Banque" | "Caisse" | "Mobile Money"; compte: string; journal: string; identifiant: string };
export type LigneReleve = { id: string; date: string; libelle: string; reference: string; montant: number };
export type Releve = { id: string; societeId: string; tresorerieId: string; mois: string; initial: number; final: number; lignes: LigneReleve[]; valide?: { par: string; date: string } };
export type LotPaiement = {
  id: string; numero: string; societeId: string; tresorerieId: string; date: string; par: string; statut: "À valider" | "Payé" | "Refusé";
  lignes: { ligneId: string; tiersId: string; reference: string; montant: number }[]; decidePar?: string;
};

/* ---------- Fiscalité, inventaire, analytique ---------- */

export type DeclarationTva = { id: string; societeId: string; mois: string; collectee: number; deductible: number; report: number; aPayer: number; credit: number; pieceId: string; date: string; par: string; payee?: string };
export type TypeRegul = "Charge constatée d'avance" | "Produit constaté d'avance" | "Charge à payer" | "Produit à recevoir";
export type Regularisation = { id: string; societeId: string; type: TypeRegul; compte: string; montant: number; libelle: string; date: string; pieceId: string; extourne?: string };
export type Axe = { id: string; nom: string; sections: { id: string; nom: string; budget: number }[] };
export type Cle = { id: string; nom: string; axeId: string; prefixe: string; parts: { sectionId: string; part: number }[] };
export type Engagement = { id: string; societeId: string; sens: "Donné" | "Reçu"; nature: "Caution" | "Aval" | "Garantie" | "Crédit-bail" | "Financement"; tiers: string; objet: string; montant: number; date: string; echeance: string; leve?: string };
export type Audit = { id: string; date: string; par: string; action: string; objet: string; detail: string; motif?: string; empreinte: string };
export type RapportReprise = { id: string; societeId: string; type: string; date: string; par: string; lignes: number; debit: number; credit: number; ecart: number; pieceId?: string; signePar?: string };

export type Compta = {
  parametres: ParametresSociete[]; exercices: Exercice[]; plan: CompteGeneral[]; versionPlan: string; journaux: Journal[]; schemas: Schema[]; taxes: Taxe[]; tauxChange: TauxChange[];
  pieces: Piece[]; anomalies: Anomalie[]; modeles: Modele[]; compteurs: Record<string, number>; compteurLettre: number;
  tiers: Tiers[]; relances: Relance[]; tresoreries: CompteTresorerie[]; releves: Releve[]; lots: LotPaiement[];
  declarations: DeclarationTva[]; regularisations: Regularisation[]; axes: Axe[]; cles: Cle[]; engagements: Engagement[];
  /** commentaires des notes annexes : société:exercice:note → texte */ notes: Record<string, string>;
  /** ancien compte → compte SYSCOHADA */ correspondances: Record<string, string>;
  reprises: RapportReprise[]; audit: Audit[];
};

/* ---------- Immobilisations ---------- */

export type MethodeAmort = "Linéaire" | "Dégressif" | "Unités d'œuvre" | "Non amortissable";
export type Convention = "Mois" | "Jours";
export type FamilleImmo = {
  id: string; nom: string; categorie: "Incorporelle" | "Corporelle" | "Financière";
  compteImmo: string; compteEnCours: string; compteAmort: string; compteDotation: string; compteDepreciation: string;
  compteDotDep: string; compteRepDep: string; compteVnc: string; compteProduit: string;
  /** durée d'utilité en mois */ duree: number; methode: MethodeAmort; /** part de la valeur d'origine */ residuelle: number; convention: Convention;
  /** durée fiscale en mois, par pays */ fiscale: Record<string, number>;
};
export type ModeAcquisition = "Achat" | "Production par l'entreprise" | "Apport" | "Don" | "Échange" | "Location-acquisition";
/** Tranche du plan d'amortissement : toute révision en ouvre une nouvelle, sans toucher au passé. */
export type Segment = { debut: string; base: number; /** mois d'utilisation à partir du début */ duree: number; methode: MethodeAmort; /** taux annuel (dégressif) */ taux: number };
export type TypeMouvement = "Acquisition" | "Mise en service" | "Dotation" | "Dépréciation" | "Reprise de dépréciation" | "Réévaluation" | "Changement d'estimation" | "Transfert" | "Reclassement" | "Ajustement de valeur" | "Cession" | "Mise au rebut" | "Décomposition" | "Remplacement de composant" | "Reprise de données" | "Annulation" | "Subvention";
export type MouvementImmo = { id: string; date: string; type: TypeMouvement; montant: number; detail: string; motif?: string; par: string; pieceId?: string; /** famille quittée (reclassement) */ de?: string; /** état antérieur, pour annuler le mouvement */ avant?: Partial<Bien> };
export type MotifSortie = "Cession" | "Rebut" | "Destruction" | "Vol" | "Perte";
export type Bien = {
  id: string; numero: string; societeId: string; agenceId: string; designation: string; familleId: string; parentId?: string;
  /** fiche principale : ses valeurs sont la somme de ses composants */ principal?: boolean;
  serie: string; code: string; fournisseurId?: string; facture: string; mode: ModeAcquisition;
  acquisition: string; service: string | null; valeur: number; detail: { prix: number; droits: number; transport: number; installation: number };
  residuelle: number; convention: Convention; segments: Segment[];
  unites?: { libelle: string; total: number; releves: Record<string, number> };
  affectation: { service: string; responsable: string; centre: string };
  statut: "En cours" | "En service" | "Sorti" | "Annulé";
  /** amortissements cumulés déjà comptabilisés avant l'exercice repris, à la date indiquée */ ouverture: number; dateOuverture?: string;
  /** dotations comptabilisées : mois → montant */ dotations: Record<string, number>;
  /** amortissements dérogatoires nets comptabilisés : année → montant (négatif = reprise) */ derogatoires: Record<string, number>;
  depreciation: number; indices?: string[]; reevaluation: number;
  subvention?: { montant: number; repris: number };
  sortie?: { date: string; motif: MotifSortie; prix: number; acquereur: string; vnc: number; amortissements: number; depreciation: number };
  jointes: PieceJointe[]; mouvements: MouvementImmo[];
};
export type TypeDemande = MotifSortie | "Changement d'estimation" | "Transfert";
export type DemandeImmo = {
  id: string; numero: string; bienId: string; type: TypeDemande; date: string; par: string; motif: string;
  donnees: Record<string, string>; avis?: { par: string; date: string; texte: string; favorable: boolean }; statut: "Demandée" | "Avis donné" | "Approuvée" | "Refusée"; decidePar?: string; decideLe?: string;
};
export type EtatInventaire = "À contrôler" | "Présent" | "Détérioré" | "Mal localisé" | "Absent";
export type LigneInventaire = { bienId: string; etat: EtatInventaire; note?: string; par?: string; /** régularisation décidée */ traite?: string };
export type Campagne = {
  id: string; numero: string; nom: string; societeId: string; agenceId: string; familleId: string; date: string; par: string; statut: "En cours" | "Terminée";
  lignes: LigneInventaire[]; enTrop: string[]; pv?: { date: string; signataires: string };
};
export type ContratLocation = {
  id: string; numero: string; societeId: string; agenceId: string; bienId?: string; bailleur: string; objet: string; type: "Location-acquisition" | "Location simple";
  debut: string; valeur: number; /** taux annuel */ taux: number; mois: number; option: number; loyer: number; payees: string[]; levee?: string;
};
export type Avance = { id: string; societeId: string; agenceId: string; fournisseurId: string; objet: string; montant: number; date: string; imputee?: string };
export type Immo = { familles: FamilleImmo[]; biens: Bien[]; demandes: DemandeImmo[]; campagnes: Campagne[]; contrats: ContratLocation[]; avances: Avance[]; services: string[] };
