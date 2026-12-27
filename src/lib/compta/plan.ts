/**
 * Plan comptable SYSCOHADA révisé (neuf classes), pré-chargé à l'installation.
 * Les comptes livrés sont « officiels » : on peut les désactiver ou les subdiviser, jamais les modifier.
 * Les intitulés doivent être relus par un expert-comptable avant la mise en production.
 */
import type { CompteGeneral, NatureCompte } from "./types";

export const CLASSES: Record<string, string> = {
  1: "Ressources durables", 2: "Actif immobilisé", 3: "Stocks", 4: "Tiers", 5: "Trésorerie",
  6: "Charges des activités ordinaires", 7: "Produits des activités ordinaires", 8: "Autres charges et autres produits (HAO)", 9: "Engagements hors bilan et analytique",
};

const BRUT = `
10 Capital
101 Capital social
1011 Capital souscrit, non appelé
1012 Capital souscrit, appelé, non versé
1013 Capital souscrit, appelé, versé, non amorti
1014 Capital souscrit, appelé, versé, amorti
102 Capital par dotation
103 Capital personnel
104 Compte de l'exploitant
105 Primes liées au capital social
1051 Primes d'émission
1052 Primes d'apport
1053 Primes de fusion
106 Écarts de réévaluation
1061 Écarts de réévaluation légale
1062 Écarts de réévaluation libre
109 Apporteurs, capital souscrit, non appelé
11 Réserves
111 Réserve légale
112 Réserves statutaires ou contractuelles
113 Réserves réglementées
118 Autres réserves
1181 Réserves facultatives
12 Report à nouveau
121 Report à nouveau créditeur
129 Report à nouveau débiteur
13 Résultat net de l'exercice
130 Résultat en instance d'affectation
1301 Résultat en instance d'affectation : bénéfice
1309 Résultat en instance d'affectation : perte
131 Résultat net : bénéfice
139 Résultat net : perte
14 Subventions d'investissement
141 Subventions d'équipement
1411 Subventions d'équipement, État
1417 Subventions d'équipement, entreprises et organismes privés
148 Autres subventions d'investissement
15 Provisions réglementées et fonds assimilés
151 Amortissements dérogatoires
152 Plus-values de cession à réinvestir
154 Provisions spéciales de réévaluation
155 Provisions réglementées relatives aux immobilisations
156 Provisions réglementées relatives aux stocks
158 Autres provisions et fonds réglementés
16 Emprunts et dettes assimilées
161 Emprunts obligataires
162 Emprunts et dettes auprès des établissements de crédit
163 Avances reçues de l'État
164 Avances reçues et comptes courants bloqués
165 Dépôts et cautionnements reçus
166 Intérêts courus
1662 Intérêts courus sur emprunts auprès des établissements de crédit
168 Autres emprunts et dettes
17 Dettes de location-acquisition
172 Dettes de location-acquisition, crédit-bail immobilier
173 Dettes de location-acquisition, crédit-bail mobilier
174 Dettes de location-acquisition, location-vente
176 Intérêts courus sur location-acquisition
178 Autres dettes de location-acquisition
18 Dettes liées à des participations et comptes de liaison
181 Dettes liées à des participations
184 Comptes permanents bloqués des établissements et succursales
185 Comptes permanents non bloqués des établissements et succursales
19 Provisions pour risques et charges
191 Provisions pour litiges
192 Provisions pour garanties données aux clients
194 Provisions pour pertes de change
195 Provisions pour impôts
196 Provisions pour pensions et obligations similaires
197 Provisions pour restructuration
198 Autres provisions pour risques et charges
21 Immobilisations incorporelles
211 Frais de développement
212 Brevets, licences, concessions et droits similaires
2121 Brevets
2122 Licences
213 Logiciels et sites internet
2131 Logiciels
2132 Sites internet
214 Marques
215 Fonds commercial
216 Droit au bail
217 Investissements de création
218 Autres droits et valeurs incorporels
219 Immobilisations incorporelles en cours
2193 Logiciels et sites internet en cours
22 Terrains
221 Terrains agricoles et forestiers
222 Terrains nus
223 Terrains bâtis
224 Travaux de mise en valeur des terrains
226 Terrains aménagés
229 Aménagements de terrains en cours
23 Bâtiments, installations techniques et agencements
231 Bâtiments industriels, agricoles, administratifs et commerciaux sur sol propre
2311 Bâtiments industriels sur sol propre
2313 Bâtiments administratifs et commerciaux sur sol propre
232 Bâtiments sur sol d'autrui
233 Ouvrages d'infrastructure
234 Aménagements, agencements et installations techniques
2345 Aménagements et agencements des bâtiments
235 Aménagements de bureaux
2351 Installations générales
238 Autres installations et agencements
239 Bâtiments, aménagements, agencements et installations en cours
2391 Bâtiments en cours
2394 Aménagements et installations techniques en cours
24 Matériel, mobilier et actifs biologiques
241 Matériel et outillage industriel et commercial
2411 Matériel industriel
2412 Outillage industriel
2413 Matériel commercial
242 Matériel et outillage agricole
243 Matériel d'emballage récupérable et identifiable
244 Matériel et mobilier
2441 Matériel de bureau
2442 Matériel informatique
2443 Matériel bureautique
2444 Mobilier de bureau
245 Matériel de transport
2451 Matériel automobile
246 Actifs biologiques
2461 Cheptel, animaux de trait
2462 Cheptel, animaux reproducteurs
2465 Plantations agricoles
247 Agencements et aménagements du matériel
248 Autres matériels
249 Matériels et actifs biologiques en cours
2491 Matériel et outillage industriel et commercial en cours
2494 Matériel et mobilier de bureau en cours
2495 Matériel de transport en cours
2496 Actifs biologiques en cours
25 Avances et acomptes versés sur immobilisations
251 Avances et acomptes versés sur immobilisations incorporelles
252 Avances et acomptes versés sur immobilisations corporelles
26 Titres de participation
261 Titres de participation dans des sociétés sous contrôle exclusif
263 Titres de participation dans des sociétés conférant une influence notable
266 Parts dans des groupements d'intérêt économique
268 Autres titres de participation
27 Autres immobilisations financières
271 Prêts et créances
272 Prêts au personnel
273 Créances sur l'État
274 Titres immobilisés
275 Dépôts et cautionnements versés
276 Intérêts courus
277 Créances rattachées à des participations et avances à des GIE
278 Immobilisations financières diverses
28 Amortissements
281 Amortissements des immobilisations incorporelles
2811 Amortissements des frais de développement
2812 Amortissements des brevets, licences et droits similaires
2813 Amortissements des logiciels et sites internet
2818 Amortissements des autres droits et valeurs incorporels
282 Amortissements des terrains
2824 Amortissements des travaux de mise en valeur des terrains
283 Amortissements des bâtiments, installations techniques et agencements
2831 Amortissements des bâtiments sur sol propre
2832 Amortissements des bâtiments sur sol d'autrui
2834 Amortissements des aménagements et installations techniques
2835 Amortissements des aménagements de bureaux
284 Amortissements du matériel
2841 Amortissements du matériel et outillage industriel et commercial
2842 Amortissements du matériel et outillage agricole
2844 Amortissements du matériel et mobilier
2845 Amortissements du matériel de transport
2846 Amortissements des actifs biologiques
2848 Amortissements des autres matériels
29 Dépréciations des immobilisations
291 Dépréciations des immobilisations incorporelles
2913 Dépréciations des logiciels et sites internet
2918 Dépréciations des autres droits et valeurs incorporels
292 Dépréciations des terrains
2922 Dépréciations des terrains nus
293 Dépréciations des bâtiments, installations techniques et agencements
2931 Dépréciations des bâtiments sur sol propre
2934 Dépréciations des aménagements et installations techniques
294 Dépréciations du matériel, du mobilier et des actifs biologiques
2941 Dépréciations du matériel et outillage industriel et commercial
2944 Dépréciations du matériel et mobilier
2945 Dépréciations du matériel de transport
2946 Dépréciations des actifs biologiques
295 Dépréciations des avances et acomptes versés sur immobilisations
296 Dépréciations des titres de participation
297 Dépréciations des autres immobilisations financières
31 Marchandises
311 Marchandises A
32 Matières premières et fournitures liées
321 Matières A
33 Autres approvisionnements
331 Matières consommables
332 Fournitures d'atelier et d'usine
335 Emballages
34 Produits en cours
341 Produits en cours
35 Services en cours
351 Études en cours
36 Produits finis
361 Produits finis A
37 Produits intermédiaires et résiduels
371 Produits intermédiaires
38 Stocks en cours de route, en consignation ou en dépôt
381 Marchandises en cours de route
387 Stock en consignation ou en dépôt
39 Dépréciations des stocks et encours de production
391 Dépréciations des stocks de marchandises
392 Dépréciations des stocks de matières premières et fournitures liées
396 Dépréciations des stocks de produits finis
40 Fournisseurs et comptes rattachés
401 Fournisseurs, dettes en compte
4011 Fournisseurs
4012 Fournisseurs, groupe
4017 Fournisseurs, retenues de garantie
402 Fournisseurs, effets à payer
408 Fournisseurs, factures non parvenues
4081 Fournisseurs, factures non parvenues (biens et services)
409 Fournisseurs débiteurs
4091 Fournisseurs, avances et acomptes versés
4094 Fournisseurs, créances pour emballages et matériels à rendre
4098 Rabais, remises, ristournes et autres avoirs à obtenir
41 Clients et comptes rattachés
411 Clients
4111 Clients
4112 Clients, groupe
4114 Clients, État et collectivités publiques
4117 Clients, retenues de garantie
412 Clients, effets à recevoir en portefeuille
4121 Clients, effets à recevoir
414 Créances sur cessions courantes d'immobilisations
415 Clients, effets escomptés non échus
416 Créances clients litigieuses ou douteuses
4161 Créances litigieuses
4162 Créances douteuses
418 Clients, produits à recevoir
4181 Clients, factures à établir
419 Clients créditeurs
4191 Clients, avances et acomptes reçus
4198 Rabais, remises, ristournes et autres avoirs à accorder
42 Personnel
421 Personnel, avances et acomptes
4211 Personnel, avances
422 Personnel, rémunérations dues
423 Personnel, oppositions, saisies-arrêts
424 Personnel, œuvres sociales internes
425 Représentants du personnel
427 Personnel, dépôts
428 Personnel, charges à payer et produits à recevoir
4281 Dettes provisionnées pour congés à payer
4286 Autres charges à payer au personnel
43 Organismes sociaux
431 Sécurité sociale
4311 Prestations familiales
4313 Caisse de retraite obligatoire
432 Caisses de retraite complémentaire
433 Autres organismes sociaux
438 Organismes sociaux, charges à payer et produits à recevoir
4386 Organismes sociaux, autres charges à payer
44 État et collectivités publiques
441 État, impôt sur les bénéfices
442 État, autres impôts et taxes
4426 Droits de douane
443 État, TVA facturée
4431 TVA facturée sur ventes
4432 TVA facturée sur prestations de services
4433 TVA facturée sur travaux
4434 TVA facturée sur production livrée à soi-même
4435 TVA sur factures à établir
444 État, TVA due ou crédit de TVA
4441 État, TVA due
4449 État, crédit de TVA à reporter
445 État, TVA récupérable
4451 TVA récupérable sur immobilisations
4452 TVA récupérable sur achats
4453 TVA récupérable sur transport
4454 TVA récupérable sur services extérieurs et autres charges
4455 TVA récupérable sur factures non parvenues
447 État, impôts retenus à la source
4471 Impôt général sur le revenu
4472 Impôts sur salaires
4478 Autres impôts et contributions retenus à la source
448 État, charges à payer et produits à recevoir
4486 État, charges à payer
4487 État, produits à recevoir
449 État, créances et dettes diverses
4492 État, avances et acomptes versés sur impôts
4494 État, subventions d'investissement à recevoir
45 Organismes internationaux
451 Opérations avec les organismes africains
46 Apporteurs, associés et groupe
461 Apporteurs, opérations sur le capital
462 Associés, comptes courants
465 Associés, dividendes à payer
466 Groupe, comptes courants
47 Débiteurs et créditeurs divers
471 Débiteurs et créditeurs divers
4711 Débiteurs divers
4712 Créditeurs divers
4718 Comptes d'attente
472 Créances et dettes sur titres de placement
474 Répartition périodique des charges et des produits
476 Charges constatées d'avance
477 Produits constatés d'avance
478 Écarts de conversion, actif
4781 Diminution des créances d'exploitation
4782 Augmentation des dettes d'exploitation
479 Écarts de conversion, passif
4791 Augmentation des créances d'exploitation
4792 Diminution des dettes d'exploitation
48 Créances et dettes hors activités ordinaires (HAO)
481 Fournisseurs d'investissements
4811 Fournisseurs d'investissements, immobilisations incorporelles
4812 Fournisseurs d'investissements, immobilisations corporelles
4818 Fournisseurs d'investissements, factures non parvenues
482 Fournisseurs d'investissements, effets à payer
484 Autres dettes HAO
485 Créances sur cessions d'immobilisations
4851 Créances sur cessions d'immobilisations incorporelles
4852 Créances sur cessions d'immobilisations corporelles
488 Autres créances HAO
49 Dépréciations et provisions pour risques à court terme (tiers)
490 Dépréciations des comptes fournisseurs
491 Dépréciations des comptes clients
4911 Dépréciations des créances litigieuses
4912 Dépréciations des créances douteuses
497 Dépréciations des comptes de débiteurs divers
498 Dépréciations des comptes de créances HAO
499 Provisions pour risques à court terme
50 Titres de placement
501 Titres du trésor et bons de caisse à court terme
502 Actions
506 Obligations
51 Valeurs à encaisser
511 Effets à encaisser
512 Effets à l'encaissement
513 Chèques à encaisser
514 Chèques à l'encaissement
515 Cartes de crédit à encaisser
52 Banques
521 Banques locales
5211 Banque principale
5212 Banque secondaire
522 Banques autres États de la région
524 Banques hors zone monétaire
526 Banques, intérêts courus
53 Établissements financiers et assimilés
531 Chèques postaux
532 Trésor
54 Instruments de trésorerie
541 Options de taux d'intérêt
55 Instruments de monnaie électronique
551 Monnaie électronique, carte carburant
552 Monnaie électronique, téléphone portable
554 Porte-monnaie électronique
56 Banques, crédits de trésorerie et d'escompte
561 Crédits de trésorerie
565 Escompte de crédits ordinaires
57 Caisse
571 Caisse siège social
5711 Caisse en monnaie nationale
572 Caisse succursale A
58 Régies d'avances, accréditifs et virements internes
581 Régies d'avance
582 Accréditifs
585 Virements de fonds
588 Autres virements internes
59 Dépréciations et provisions pour risques à court terme (trésorerie)
590 Dépréciations des titres de placement
592 Dépréciations des comptes banques
599 Provisions pour risque à court terme à caractère financier
60 Achats et variations de stocks
601 Achats de marchandises
6011 Achats de marchandises dans la région
6012 Achats de marchandises hors région
6013 Achats de marchandises aux entités du groupe dans la région
6015 Frais sur achats de marchandises
6019 Rabais, remises et ristournes obtenus sur marchandises
602 Achats de matières premières et fournitures liées
6021 Achats de matières premières dans la région
603 Variations des stocks de biens achetés
6031 Variations des stocks de marchandises
6032 Variations des stocks de matières premières et fournitures liées
6033 Variations des stocks d'autres approvisionnements
604 Achats stockés de matières et fournitures consommables
6041 Matières consommables
6042 Matières combustibles
605 Autres achats
6051 Fournitures non stockables, eau
6052 Fournitures non stockables, électricité
6053 Fournitures non stockables, autres énergies
6054 Fournitures d'entretien non stockables
6055 Fournitures de bureau non stockables
6056 Achats de petit matériel et outillage
608 Achats d'emballages
61 Transports
612 Transports sur ventes
613 Transports pour le compte de tiers
614 Transports du personnel
616 Transports de plis
618 Autres frais de transport
6181 Voyages et déplacements
62 Services extérieurs
621 Sous-traitance générale
622 Locations, charges locatives
6222 Locations de bâtiments
6223 Locations de matériels et outillages
623 Redevances de location-acquisition
624 Entretien, réparations, remise en état et maintenance
6241 Entretien et réparations des biens immobiliers
6242 Entretien et réparations des biens mobiliers
6243 Maintenance
625 Primes d'assurance
6251 Assurances multirisques
626 Études, recherches et documentation
627 Publicité, publications, relations publiques
628 Frais de télécommunications
63 Autres services extérieurs
631 Frais bancaires
6318 Autres frais bancaires
632 Rémunérations d'intermédiaires et de conseils
6324 Honoraires des professions réglementées
633 Frais de formation du personnel
634 Redevances pour brevets, licences, logiciels et concessions
635 Cotisations
637 Rémunérations de personnel extérieur à l'entité
638 Autres charges externes
6384 Missions
64 Impôts et taxes
641 Impôts et taxes directs
6411 Impôts fonciers et taxes annexes
6412 Patentes, licences et taxes annexes
6413 Taxes sur appointements et salaires
645 Impôts et taxes indirects
646 Droits d'enregistrement
647 Pénalités, amendes fiscales
648 Autres impôts et taxes
65 Autres charges
651 Pertes sur créances clients et autres débiteurs
652 Quote-part de résultat sur opérations faites en commun
654 Valeurs comptables des cessions courantes d'immobilisations
656 Pertes de change sur créances et dettes commerciales
657 Pénalités et amendes pénales
658 Charges diverses
6582 Dons
659 Charges pour dépréciations et provisions pour risques à court terme d'exploitation
6591 Charges pour risques à court terme
6593 Charges pour dépréciations des stocks
6594 Charges pour dépréciations des créances
66 Charges de personnel
661 Rémunérations directes versées au personnel national
6611 Appointements, salaires et commissions
6612 Primes et gratifications
6613 Congés payés
662 Rémunérations directes versées au personnel non national
663 Indemnités forfaitaires versées au personnel
664 Charges sociales
6641 Charges sociales sur rémunération du personnel national
667 Rémunération transférée de personnel extérieur
668 Autres charges sociales
67 Frais financiers et charges assimilées
671 Intérêts des emprunts
6712 Intérêts des emprunts auprès des établissements de crédit
672 Intérêts dans loyers de location-acquisition
673 Escomptes accordés
674 Autres intérêts
675 Escomptes des effets de commerce
676 Pertes de change financières
677 Pertes sur titres de placement
678 Pertes et charges sur risques financiers
679 Charges pour dépréciations et provisions pour risques à court terme financières
68 Dotations aux amortissements
681 Dotations aux amortissements d'exploitation
6812 Dotations aux amortissements des immobilisations incorporelles
6813 Dotations aux amortissements des immobilisations corporelles
69 Dotations aux provisions et aux dépréciations
691 Dotations aux provisions et aux dépréciations d'exploitation
6911 Dotations aux provisions pour risques et charges
6913 Dotations aux dépréciations des immobilisations incorporelles
6914 Dotations aux dépréciations des immobilisations corporelles
697 Dotations aux provisions et aux dépréciations financières
6971 Dotations aux provisions pour risques et charges financiers
6972 Dotations aux dépréciations des immobilisations financières
70 Ventes
701 Ventes de marchandises
7011 Ventes de marchandises dans la région
7012 Ventes de marchandises hors région
7013 Ventes de marchandises aux entités du groupe dans la région
7019 Rabais, remises, ristournes accordés
702 Ventes de produits finis
7021 Ventes de produits finis dans la région
703 Ventes de produits intermédiaires
704 Ventes de produits résiduels
705 Travaux facturés
7051 Travaux facturés dans la région
706 Services vendus
7061 Services vendus dans la région
707 Produits accessoires
7073 Locations
71 Subventions d'exploitation
711 Subventions d'exploitation sur produits à l'exportation
718 Autres subventions d'exploitation
72 Production immobilisée
721 Production immobilisée, immobilisations incorporelles
722 Production immobilisée, immobilisations corporelles
73 Variations des stocks de biens et de services produits
734 Variations des stocks de produits en cours
735 Variations des en-cours de services
736 Variations des stocks de produits finis
737 Variations des stocks de produits intermédiaires et résiduels
75 Autres produits
752 Quote-part de résultat sur opérations faites en commun
754 Produits des cessions courantes d'immobilisations
756 Gains de change sur créances et dettes commerciales
758 Produits divers
759 Reprises de charges pour dépréciations et provisions à court terme d'exploitation
7591 Reprises sur risques à court terme
7593 Reprises sur dépréciations des stocks
7594 Reprises sur dépréciations des créances
77 Revenus financiers et produits assimilés
771 Intérêts de prêts et créances diverses
772 Revenus de participations et autres titres immobilisés
773 Escomptes obtenus
776 Gains de change financiers
779 Reprises de charges pour dépréciations et provisions à court terme financières
78 Transferts de charges
781 Transferts de charges d'exploitation
787 Transferts de charges financières
79 Reprises de provisions, de dépréciations et autres
791 Reprises de provisions et dépréciations d'exploitation
7911 Reprises de provisions pour risques et charges
7913 Reprises de dépréciations des immobilisations incorporelles
7914 Reprises de dépréciations des immobilisations corporelles
797 Reprises de provisions et dépréciations financières
7971 Reprises de provisions pour risques et charges financiers
7972 Reprises de dépréciations des immobilisations financières
798 Reprises d'amortissements
81 Valeurs comptables des cessions d'immobilisations
811 Valeurs comptables des cessions d'immobilisations incorporelles
812 Valeurs comptables des cessions d'immobilisations corporelles
816 Valeurs comptables des cessions d'immobilisations financières
82 Produits des cessions d'immobilisations
821 Produits des cessions d'immobilisations incorporelles
822 Produits des cessions d'immobilisations corporelles
826 Produits des cessions d'immobilisations financières
83 Charges hors activités ordinaires
831 Charges HAO constatées
834 Pertes sur créances HAO
835 Dons et libéralités accordés
839 Charges pour dépréciations et provisions pour risques à court terme HAO
84 Produits hors activités ordinaires
841 Produits HAO constatés
845 Dons et libéralités obtenus
848 Transferts de charges HAO
849 Reprises de charges pour dépréciations et provisions HAO
85 Dotations hors activités ordinaires
851 Dotations aux provisions réglementées
852 Dotations aux amortissements HAO
853 Dotations aux dépréciations HAO
854 Dotations aux provisions pour risques et charges HAO
86 Reprises de charges, provisions et dépréciations HAO
861 Reprises de provisions réglementées
862 Reprises d'amortissements HAO
863 Reprises de dépréciations HAO
864 Reprises de provisions pour risques et charges HAO
865 Reprises de subventions d'investissement
87 Participation des travailleurs
871 Participation légale aux bénéfices
88 Subventions d'équilibre
881 Subventions d'équilibre, État
89 Impôts sur le résultat
891 Impôts sur les bénéfices de l'exercice
892 Rappels d'impôts sur résultats antérieurs
895 Impôt minimum forfaitaire
899 Dégrèvements et annulations d'impôts sur résultats antérieurs
90 Engagements obtenus et engagements accordés
901 Engagements de financement obtenus
902 Engagements de garantie obtenus
903 Engagements réciproques
904 Autres engagements obtenus
905 Engagements de financement accordés
906 Engagements de garantie accordés
907 Engagements réciproques accordés
908 Autres engagements accordés
91 Contreparties des engagements
911 Contrepartie des engagements de financement obtenus
912 Contrepartie des engagements de garantie obtenus
914 Contrepartie des autres engagements obtenus
915 Contrepartie des engagements de financement accordés
916 Contrepartie des engagements de garantie accordés
918 Contrepartie des autres engagements accordés
92 Comptes réfléchis
93 Comptes de reclassements
94 Comptes de coûts
95 Comptes de stocks (analytique)
96 Comptes d'écarts sur coûts préétablis
97 Comptes de différences de traitement comptable
98 Comptes de résultats (analytique)
99 Comptes de liaisons internes
`;

export function natureCompte(numero: string): NatureCompte {
  const c = numero[0];
  if (c === "4") return "Tiers";
  if (c === "5") return "Trésorerie";
  if (c === "6" || c === "7") return "Gestion";
  if (c === "8") return "HAO";
  if (c === "9") return "Hors bilan";
  return "Bilan";
}
const CREDITEURS = ["1", "28", "29", "39", "401", "402", "408", "419", "422", "423", "427", "428", "43", "441", "442", "443", "4441", "447", "4486", "4712", "465", "462", "477", "479", "481", "482", "484", "49", "56", "59", "6019", "7", "82", "84", "86", "88", "899", "901", "902", "903", "904", "915", "916", "917", "918"];
const DEBITEURS = ["109", "129", "1309", "139", "7019"];
/** Sens normal du solde, pour l'alerte de solde anormal. */
export function sensCompte(numero: string): "D" | "C" {
  if (DEBITEURS.some((p) => numero.startsWith(p))) return "D";
  return CREDITEURS.some((p) => numero.startsWith(p)) ? "C" : "D";
}
/** Comptes dont le solde peut légitimement changer de sens : pas d'alerte. */
export const SENS_LIBRE = ["12", "13", "185", "441", "462", "466", "471", "472", "474", "52", "585", "603", "73"];

export const PLAN: CompteGeneral[] = BRUT.trim().split("\n").map((l) => {
  const i = l.indexOf(" ");
  const numero = l.slice(0, i);
  return { numero, intitule: l.slice(i + 1), nature: natureCompte(numero), sens: sensCompte(numero), officiel: true, actif: true };
});

/** Comptes collectifs : chaque ligne doit porter un tiers (compte auxiliaire). */
export const COLLECTIFS = ["401", "402", "408", "409", "411", "412", "416", "418", "419", "481", "485"];
export const estCollectif = (compte: string) => COLLECTIFS.some((p) => compte.startsWith(p));
