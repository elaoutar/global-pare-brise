'use client';

import React, { useState, useEffect } from 'react';
import { 
  Assurance, 
  Partenaire, 
  ArticleStock, 
  DossierSinistre, 
  BonSortie, 
  BonLivraison,
  Facture,
  LigneFacture,
  TypeDossier,
  ReglementRecette,
  ModePaiement
} from '@/types';
import { 
  X, 
  Shield, 
  Car, 
  User, 
  Wrench, 
  Camera, 
  Check, 
  UserCheck, 
  ShieldAlert, 
  Coins, 
  CreditCard, 
  Building2, 
  FileText,
  AlertCircle,
  Plus,
  Trash2,
  Calculator,
  Upload,
  Image as ImageIcon,
  Loader2
} from 'lucide-react';
import { MatriculeMarocInput } from '@/components/ui/MatriculeMarocInput';
import { formatDH } from '@/lib/utils';
import { LISTE_MARQUES_MAROC, getModelesPourMarque } from '@/lib/vehiculesMaroc';
import { uploadFileToSupabase } from '@/lib/supabaseService';
import { optimizeImageFile } from '@/lib/imageOptimizer';
import { getNextNumeroFacture } from '@/lib/invoiceUtils';

interface Props {
  assurances: Assurance[];
  partenaires: Partenaire[];
  stockArticles: ArticleStock[];
  factures?: Facture[];
  onClose: () => void;
  onSubmit: (newDossier: DossierSinistre, newBonSortie?: BonSortie, newFacture?: Facture, newRecette?: ReglementRecette) => void;
  onAddPartenaire?: (newPartenaire: Partenaire) => void;
}

const PRESTATIONS_RAPIDES = [
  { designation: 'Calibrage Caméra Pare-brise (ADAS)', prixTTC: 350 },
  { designation: 'Déplacement & Pose à Domicile / Sur Site', prixTTC: 150 },
  { designation: 'Joint de finition profilé supérieur neuf', prixTTC: 100 },
  { designation: 'Rénovation optiques de phares (la paire)', prixTTC: 180 },
  { designation: 'Traitement Anti-Pluie & Déperlant Vitres', prixTTC: 100 },
];

export const NewDossierModal: React.FC<Props> = ({
  assurances,
  partenaires,
  stockArticles,
  factures = [],
  onClose,
  onSubmit,
  onAddPartenaire,
}) => {
  // Step indicator & Option B Validation Error
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);

  // Type Dossier : Assurance vs Particulier Comptant
  const [typeDossier, setTypeDossier] = useState<TypeDossier>('ASSURANCE');

  // Date du Dossier / Prestation (modifiable pour saisie rétroactive)
  const [dateDossier, setDateDossier] = useState(() => new Date().toISOString().split('T')[0]);

  // Numéro de Facture (automatique & modifiable)
  const [customNumeroFacture, setCustomNumeroFacture] = useState('');
  const [isFactureNumManuallyEdited, setIsFactureNumManuallyEdited] = useState(false);

  useEffect(() => {
    if (!isFactureNumManuallyEdited) {
      const autoNum = getNextNumeroFacture(typeDossier === 'ASSURANCE' ? 'AZUR_GLASS' : 'CLIENT', factures);
      setCustomNumeroFacture(autoNum);
    }
  }, [typeDossier, factures, isFactureNumManuallyEdited]);

  // Form State
  const [clientNom, setClientNom] = useState('');
  const [clientTel, setClientTel] = useState('');
  const [clientCin, setClientCin] = useState('');
  const [clientVille, setClientVille] = useState('Marrakech');
  const [isCustomVille, setIsCustomVille] = useState(false);

  const [vehiculeImm, setVehiculeImm] = useState('');
  const [vehiculeMarque, setVehiculeMarque] = useState('Dacia');
  const [vehiculeModele, setVehiculeModele] = useState('Logan');
  const [vehiculeAnnee, setVehiculeAnnee] = useState(2022);
  const [vehiculeVin, setVehiculeVin] = useState('');

  // Marque et Modèle sélectionnables ou saisie libre
  const [isCustomMarque, setIsCustomMarque] = useState(false);
  const [isCustomModele, setIsCustomModele] = useState(false);

  const handleSelectMarque = (m: string) => {
    if (m === '__AUTRE__') {
      setIsCustomMarque(true);
      setVehiculeMarque('');
      setIsCustomModele(true);
      setVehiculeModele('');
    } else {
      setIsCustomMarque(false);
      setVehiculeMarque(m);
      if (stepError) setStepError(null);
      const models = getModelesPourMarque(m);
      if (models.length > 0) {
        setIsCustomModele(false);
        setVehiculeModele(models[0]);
      } else {
        setIsCustomModele(true);
        setVehiculeModele('');
      }
    }
  };

  const handleSelectModele = (m: string) => {
    if (m === '__AUTRE__') {
      setIsCustomModele(true);
      setVehiculeModele('');
    } else {
      setIsCustomModele(false);
      setVehiculeModele(m);
      if (stepError) setStepError(null);
    }
  };

  const [assuranceId, setAssuranceId] = useState(assurances[0]?.id || '');
  const [agenceAssurance, setAgenceAssurance] = useState('SANLAM JAAFAR'); // Ex: Agence locale
  const [typeClientAssurance, setTypeClientAssurance] = useState<'PARTICULIER' | 'PROFESSIONNEL' | 'AGENCE_LOCATION'>('PARTICULIER');
  const [partenaireId, setPartenaireId] = useState('');
  const [localPartenaires, setLocalPartenaires] = useState<Partenaire[]>(partenaires);

  useEffect(() => {
    setLocalPartenaires(partenaires);
  }, [partenaires]);

  // Inline Partenaire Creation State
  const [showNewPartenaireInline, setShowNewPartenaireInline] = useState(false);
  const [newPartNom, setNewPartNom] = useState('');
  const [newPartType, setNewPartType] = useState<Partenaire['type']>('CARROSSIER');
  const [newPartCommission, setNewPartCommission] = useState<number>(5);
  const [newPartTel, setNewPartTel] = useState('');
  const [newPartVille, setNewPartVille] = useState('Marrakech');
  const [newPartError, setNewPartError] = useState<string | null>(null);

  const handleCreateInlinePartenaire = () => {
    if (!newPartNom.trim()) {
      setNewPartError('Veuillez renseigner le nom ou la raison sociale du partenaire.');
      return;
    }
    const created: Partenaire = {
      id: `part-${Date.now()}`,
      nom: newPartNom.trim(),
      type: newPartType,
      telephone: newPartTel.trim() || '-',
      ville: newPartVille.trim() || 'Marrakech',
      tauxCommissionPourcent: Number(newPartCommission) || 0,
    };
    setLocalPartenaires((prev) => [created, ...prev]);
    if (onAddPartenaire) {
      onAddPartenaire(created);
    }
    setPartenaireId(created.id);
    setNewPartNom('');
    setNewPartTel('');
    setNewPartCommission(5);
    setNewPartError(null);
    setShowNewPartenaireInline(false);
  };
  const [numSinistre, setNumSinistre] = useState('');
  const [numPolice, setNumPolice] = useState('');
  const [dateSinistre, setDateSinistre] = useState(new Date().toISOString().split('T')[0]);
  const [referenceDossierAzurGlass, setReferenceDossierAzurGlass] = useState('');

  // Financials & Prestations TTC (Saisie directe en TTC, le système calcule le HT et la TVA)
  const [selectedArticleId, setSelectedArticleId] = useState('');
  const [modeVitrage, setModeVitrage] = useState<'STOCK' | 'SUR_COMMANDE'>('SUR_COMMANDE');
  const [customVitrageDesignation, setCustomVitrageDesignation] = useState('');
  const [customEurocode, setCustomEurocode] = useState('');
  
  // Prestations unit prices (Saisis en DH TTC)
  const [prixVitrageTTC, setPrixVitrageTTC] = useState<number>(1500);
  const [prixColleTTC, setPrixColleTTC] = useState<number>(180);
  const [prixMainOeuvreTTC, setPrixMainOeuvreTTC] = useState<number>(120);
  const [lignesPrestationsExtra, setLignesPrestationsExtra] = useState<
    { id: string; designation: string; prixTTC: number }[]
  >([]);
  const [customPrestationNom, setCustomPrestationNom] = useState('');
  const [customPrestationPrixTTC, setCustomPrestationPrixTTC] = useState<number>(150);
  const [showAddCustomPrestation, setShowAddCustomPrestation] = useState(false);

  const [prixTotalTTC, setPrixTotalTTC] = useState(1800);
  const [montantFranchise, setMontantFranchise] = useState(200);
  const [franchiseOfferte, setFranchiseOfferte] = useState(true);
  const [tvaExclueParAssurance, setTvaExclueParAssurance] = useState<number>(0); // Montant DH TVA exclu par l'assurance pour Pro/Location
  const [poseurNom, setPoseurNom] = useState('Karim Bennani (Atelier)');

  // Retail Payment options at file creation
  const [reglementImmediat, setReglementImmediat] = useState(true);
  const [modePaiementClient, setModePaiementClient] = useState<ModePaiement>('ESPECES');
  const [banqueClient, setBanqueClient] = useState('Attijariwafa Bank');
  const [refPaiementClient, setRefPaiementClient] = useState('');
  const [echeancePaiementClient, setEcheancePaiementClient] = useState(new Date().toISOString().split('T')[0]);

  // Photos et fichiers du dossier (Nombre illimité, optimisés automatiquement avant stockage)
  const [photosVoiture, setPhotosVoiture] = useState<string[]>([]);
  const [documentsImportes, setDocumentsImportes] = useState<NonNullable<DossierSinistre['documents']>>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [uploadProgressText, setUploadProgressText] = useState<string>('');

  const handleMultiPhotoUpload = async (files: FileList | File[]) => {
    const selectedFiles = Array.from(files);
    if (selectedFiles.length === 0) return;

    setIsUploadingPhoto(true);
    setUploadProgressText(`Optimisation de ${selectedFiles.length} fichier(s)...`);

    try {
      const folderName = `dossiers/${(vehiculeImm || 'photos').replace(/[^a-zA-Z0-9_-]/g, '-')}`;
      const newPhotoUrls: string[] = [];
      const newDocs: NonNullable<DossierSinistre['documents']> = [];

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        setUploadProgressText(`Optimisation fichier ${i + 1}/${selectedFiles.length}...`);

        // 1. Compression automatique côté client (~70-120 Ko par photo)
        const { file: optimizedFile, dataUrl } = await optimizeImageFile(file, 1150, 1150, 0.72);

        // 2. Upload vers Supabase Storage (ou repli Base64 optimisé)
        const uploadedUrl = await uploadFileToSupabase(optimizedFile, folderName);
        const finalUrl = uploadedUrl || dataUrl;

        if (file.type.startsWith('image/')) {
          newPhotoUrls.push(finalUrl);
        } else {
          newDocs.push({
            id: `doc-${Date.now()}-${i}`,
            nom: file.name,
            typeDocument: 'AUTRE',
            url: finalUrl,
            taille: `${Math.max(1, Math.round(optimizedFile.size / 1024))} Ko`,
            dateAjout: new Date().toISOString().split('T')[0],
          });
        }
      }

      if (newPhotoUrls.length > 0) {
        setPhotosVoiture((prev) => [...prev, ...newPhotoUrls]);
      }
      if (newDocs.length > 0) {
        setDocumentsImportes((prev) => [...prev, ...newDocs]);
      }
    } catch (err) {
      console.warn('Erreur lors de l\'upload des fichiers du dossier:', err);
    } finally {
      setIsUploadingPhoto(false);
      setUploadProgressText('');
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setPhotosVoiture((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleRemoveImportedDoc = (docId: string) => {
    setDocumentsImportes((prev) => prev.filter((d) => d.id !== docId));
  };

  // Dynamic Financials Calculations (Total TTC saisi -> Calcul automatique du HT et TVA)
  const extraPrestationsTotalTTC = lignesPrestationsExtra.reduce((sum, item) => sum + (Number(item.prixTTC) || 0), 0);
  const dynamicTotalTTC = +(Number(prixVitrageTTC) + Number(prixColleTTC) + Number(prixMainOeuvreTTC) + extraPrestationsTotalTTC).toFixed(2);
  const dynamicTotalHT = +(dynamicTotalTTC / 1.20).toFixed(2);
  const dynamicTotalTVA = +(dynamicTotalTTC - dynamicTotalHT).toFixed(2);

  const handleArticleChange = (artId: string) => {
    setSelectedArticleId(artId);
    const art = stockArticles.find((a) => a.id === artId);
    if (art) {
      setPrixVitrageTTC(art.prixVenteHT); // Stock prixVente is now TTC
      const newTotalTTC = art.prixVenteHT + prixColleTTC + prixMainOeuvreTTC + extraPrestationsTotalTTC;
      setPrixTotalTTC(Math.round(newTotalTTC));
    }
  };

  const handleAddPresetPrestation = (preset: { designation: string; prixTTC: number }) => {
    setLignesPrestationsExtra((prev) => [
      ...prev,
      { id: `ext-${Date.now()}-${Math.random()}`, designation: preset.designation, prixTTC: preset.prixTTC },
    ]);
  };

  const handleRemoveExtraPrestation = (id: string) => {
    setLignesPrestationsExtra((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddCustomPrestation = () => {
    if (!customPrestationNom.trim()) return;
    setLignesPrestationsExtra((prev) => [
      ...prev,
      { id: `ext-${Date.now()}`, designation: customPrestationNom.trim(), prixTTC: Number(customPrestationPrixTTC) || 0 },
    ]);
    setCustomPrestationNom('');
    setShowAddCustomPrestation(false);
  };

  // Option B Validation Rules
  const validateStep1 = (): boolean => {
    if (!clientNom.trim()) {
      setStepError('Veuillez renseigner le nom complet ou la société du client.');
      return false;
    }
    if (!vehiculeImm.trim()) {
      setStepError('Veuillez renseigner le matricule / immatriculation du véhicule.');
      return false;
    }
    if (!vehiculeMarque.trim()) {
      setStepError('Veuillez renseigner la marque du véhicule (ex: Dacia, Renault, Peugeot).');
      return false;
    }
    if (!vehiculeModele.trim()) {
      setStepError('Veuillez renseigner le modèle du véhicule (ex: Logan, Clio, Golf).');
      return false;
    }
    setStepError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    if (!validateStep1()) return false;

    if (typeDossier === 'ASSURANCE') {
      // Le numéro de sinistre est désormais optionnel (peut être attribué plus tard par l'assurance ou AZUR GLASS)
    } else {
      if (dynamicTotalTTC <= 0 && prixTotalTTC <= 0) {
        setStepError('Veuillez définir un montant valide pour la prestation.');
        return false;
      }
      if (reglementImmediat && (modePaiementClient === 'CHEQUE' || modePaiementClient === 'EFFET')) {
        if (!refPaiementClient.trim()) {
          setStepError(`Veuillez renseigner le numéro de ${modePaiementClient === 'CHEQUE' ? 'chèque' : 'traite/effet'}.`);
          return false;
        }
      }
    }
    setStepError(null);
    return true;
  };

  const goToStep = (targetStep: 1 | 2 | 3) => {
    if (targetStep === 1) {
      setStepError(null);
      setStep(1);
    } else if (targetStep === 2) {
      if (validateStep1()) {
        setStepError(null);
        setStep(2);
      }
    } else if (targetStep === 3) {
      if (validateStep1() && validateStep2()) {
        setStepError(null);
        setStep(3);
      }
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateStep1() || !validateStep2()) {
      return;
    }

    const selectedAssurance = assurances.find((a) => a.id === assuranceId) || assurances[0];
    const selectedPartenaire = localPartenaires.find((p) => p.id === partenaireId);
    const selectedArticle = modeVitrage === 'STOCK' ? stockArticles.find((a) => a.id === selectedArticleId) : undefined;

    const dossierId = `dos-${Date.now()}`;
    const dateNow = dateDossier || new Date().toISOString().split('T')[0];
    const seq = Math.floor(1000 + Math.random() * 9000);
    const numDossier = `DOS-2026-${seq}`;

    // Determine the exact designation of the glass tailored to the vehicle
    const fallbackDesignation = `Pare-Brise conforme ${vehiculeMarque || 'Véhicule'} ${vehiculeModele || ''} (${vehiculeAnnee})`.trim();
    const finalDesignation = selectedArticle
      ? selectedArticle.designation
      : (customVitrageDesignation.trim() || fallbackDesignation);

    const finalEurocode = selectedArticle?.codeEurocode || (customEurocode.trim() || undefined);
    const finalRef = selectedArticle
      ? selectedArticle.reference
      : (customEurocode.trim() || `PB-${(vehiculeMarque || 'VEH').slice(0, 3).toUpperCase()}-${(vehiculeModele || '01').slice(0, 3).toUpperCase()}`);

    // Auto-create Bon de Sortie ALWAYS tailored to this vehicle
    const bsId = `bs-${Date.now()}`;
    const bonSortie: BonSortie = {
      id: bsId,
      numeroBS: `BS-2026-${seq}`,
      dossierId: dossierId,
      dateSortie: dateNow,
      poseur: poseurNom,
      lignes: [
        {
          articleId: selectedArticle ? selectedArticle.id : `art-auto-${dossierId}`,
          reference: finalRef,
          designation: finalDesignation,
          quantite: 1,
        },
        {
          articleId: 'art-6',
          reference: 'COLLE-SIKA-DRIVE',
          designation: 'Cartouche Mastic Polyuréthane SikaTack Drive (300ml)',
          quantite: 1,
        },
      ],
      notes: `Affecté au véhicule ${vehiculeMarque} ${vehiculeModele} (${vehiculeImm})`,
    };

    const isAssurance = typeDossier === 'ASSURANCE';

    // Construire toutes les lignes de facturation : saisie en TTC -> conversion automatique en HT pour la facture
    const extraLines: LigneFacture[] = lignesPrestationsExtra.map((extra) => {
      const lineTTC = Number(extra.prixTTC) || 0;
      const lineHT = +(lineTTC / 1.20).toFixed(2);
      return {
        designation: extra.designation,
        quantite: 1,
        prixUnitaireHT: lineHT,
        tauxTva: 20,
        totalHT: lineHT,
      };
    });

    const vitrageHT = +(Number(prixVitrageTTC) / 1.20).toFixed(2);
    const colleHT = +(Number(prixColleTTC) / 1.20).toFixed(2);
    const mainOeuvreHT = +(Number(prixMainOeuvreTTC) / 1.20).toFixed(2);

    const finalLignes: LigneFacture[] = [
      {
        designation: finalDesignation,
        codeEurocode: finalEurocode,
        quantite: 1,
        prixUnitaireHT: vitrageHT,
        tauxTva: 20,
        totalHT: vitrageHT,
      },
      {
        designation: 'Kit colle polyuréthane & primaire d\'adhérence certifié',
        quantite: 1,
        prixUnitaireHT: colleHT,
        tauxTva: 20,
        totalHT: colleHT,
      },
      {
        designation: 'Main d\'œuvre pose et dépose vitrage collé',
        quantite: 1,
        prixUnitaireHT: mainOeuvreHT,
        tauxTva: 20,
        totalHT: mainOeuvreHT,
      },
      ...extraLines,
    ];

    const computedTotalHT = +finalLignes.reduce((sum, l) => sum + l.totalHT, 0).toFixed(2);
    const computedTotalTVA = +(computedTotalHT * 0.20).toFixed(2);
    const computedTotalTTC = +(computedTotalHT + computedTotalTVA).toFixed(2);

    // Auto-create Facture (Destinataire: AZUR_GLASS si assurance, sinon CLIENT)
    const facId = `fac-${Date.now()}`;
    const finalNumeroFacture = customNumeroFacture.trim() || getNextNumeroFacture(isAssurance ? 'AZUR_GLASS' : 'CLIENT', factures);
    const factureGeneree: Facture = {
      id: facId,
      numeroFacture: finalNumeroFacture,
      dossierId: dossierId,
      destinataire: isAssurance ? 'AZUR_GLASS' : 'CLIENT',
      dateEmission: dateNow,
      dateEcheance: isAssurance 
        ? new Date(new Date(dateNow).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        : dateNow,
      lignes: finalLignes,
      totalHT: computedTotalHT,
      totalTVA: computedTotalTVA,
      totalTTC: computedTotalTTC,
      montantRegle: 0,
      statutPaiement: 'EN_ATTENTE',
    };

    let newRecette: ReglementRecette | undefined = undefined;
    if (typeDossier === 'PARTICULIER_COMPTANT' && reglementImmediat) {
      factureGeneree.statutPaiement = 'REGLE';
      factureGeneree.montantRegle = computedTotalTTC;
      factureGeneree.datePaiement = dateNow;
      factureGeneree.referencePaiement = `${modePaiementClient} ${refPaiementClient || ''}`.trim();

      newRecette = {
        id: `rec-${Date.now()}`,
        numeroRecu: `REC-2026-${seq}`,
        dossierId: dossierId,
        factureId: facId,
        payeurNom: clientNom || 'Client Comptoir',
        sourceType: 'CLIENT',
        modePaiement: modePaiementClient,
        montant: computedTotalTTC,
        datePaiement: dateNow,
        banque: modePaiementClient !== 'ESPECES' ? banqueClient : undefined,
        referenceDocument: refPaiementClient || undefined,
        dateEcheance: (modePaiementClient === 'CHEQUE' || modePaiementClient === 'EFFET') ? echeancePaiementClient : undefined,
        statut: (modePaiementClient === 'ESPECES' || modePaiementClient === 'VIREMENT') ? 'ENCAISSE' : 'EN_ATTENTE_ECHEANCE',
        dateEncaissementEffectif: (modePaiementClient === 'ESPECES' || modePaiementClient === 'VIREMENT') ? dateNow : undefined,
        notes: `Règlement comptoir dossier particulier ${numDossier}`,
      };
    }

    // Calcul précis du reversement AZUR GLASS (Total TTC - Franchise payée en espèces - TVA exclue pour Pro/Location)
    const effectiveFranchiseDeduite = franchiseOfferte ? 0 : montantFranchise;
    const effectiveTvaExclue = (typeClientAssurance === 'PROFESSIONNEL' || typeClientAssurance === 'AGENCE_LOCATION')
      ? Number(tvaExclueParAssurance) || 0
      : 0;

    const montantCashAssurance = effectiveFranchiseDeduite + effectiveTvaExclue;
    const netReversementAzur = isAssurance
      ? Math.max(0, +(computedTotalTTC - montantCashAssurance).toFixed(2))
      : 0;

    if (isAssurance) {
      factureGeneree.montantRegleEspeces = montantCashAssurance;
      factureGeneree.montantSoldeVirement = netReversementAzur;
      factureGeneree.observations = montantCashAssurance > 0
        ? `Règlement : ${montantCashAssurance.toFixed(2)} DH réglé en espèces et le solde de ${netReversementAzur.toFixed(2)} DH par virement bancaire.`
        : `Règlement : ${computedTotalTTC.toFixed(2)} DH par virement bancaire.`;
    }

    const newDossier: DossierSinistre = {
      id: dossierId,
      numeroDossier: numDossier,
      typeDossier,
      dateCreation: dateNow,
      client: {
        id: `cli-${Date.now()}`,
        nom: clientNom,
        telephone: clientTel.trim() || '-',
        cin: clientCin,
        ville: clientVille,
      },
      vehicule: {
        id: `veh-${Date.now()}`,
        clientId: `cli-${Date.now()}`,
        immatriculation: vehiculeImm,
        marque: vehiculeMarque,
        modele: vehiculeModele,
        annee: vehiculeAnnee,
        chassisVin: vehiculeVin,
      },
      assurance: isAssurance ? selectedAssurance : undefined,
      agenceAssurance: isAssurance ? agenceAssurance : undefined,
      typeClientAssurance: isAssurance ? typeClientAssurance : undefined,
      partenaire: selectedPartenaire,
      numeroSinistre: isAssurance ? (numSinistre || `SIN-${selectedAssurance.code}-${seq}`) : undefined,
      numeroPolice: isAssurance ? (numPolice || `POL-${seq}`) : undefined,
      dateSinistre: isAssurance ? dateSinistre : undefined,
      referenceDossierAzurGlass: isAssurance ? (referenceDossierAzurGlass || `AZUR-${seq}`) : undefined,
      dateEnvoiAzurGlass: isAssurance ? dateNow : undefined,
      montantTotalTTC: computedTotalTTC,
      montantPriseEnChargeAssurance: isAssurance ? computedTotalTTC : 0,
      montantFranchise: isAssurance ? montantFranchise : 0,
      franchisePayeeParClient: isAssurance && !franchiseOfferte && montantFranchise > 0,
      franchiseOfferte: isAssurance ? franchiseOfferte : false,
      tvaExclueParAssurance: effectiveTvaExclue,
      montantReversementAzurGlass: netReversementAzur,
      commission: selectedPartenaire?.tauxCommissionPourcent 
        ? +((computedTotalTTC * selectedPartenaire.tauxCommissionPourcent) / 100).toFixed(2) 
        : 0,
      statut: (typeDossier === 'PARTICULIER_COMPTANT' && reglementImmediat) 
        ? 'VALIDE_REGLE' 
        : (isAssurance ? 'ENVOYE_AZUR_GLASS' : 'EN_COURS_POSE'),
      photos: {
        galerieUrls: photosVoiture,
      },
      documents: documentsImportes.length > 0 ? documentsImportes : undefined,
      bonSortieId: bonSortie ? bsId : undefined,
      factureAssuranceId: isAssurance ? facId : undefined,
      factureClientId: !isAssurance ? facId : undefined,
      poseur: poseurNom,
    };

    onSubmit(newDossier, bonSortie, factureGeneree, newRecette);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-2 sm:p-4 md:p-6 backdrop-blur-sm flex justify-center items-start">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-2 sm:my-6 animate-in fade-in duration-200">
        {/* Header (Sticky at top of modal) */}
        <div className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900 text-white shadow-sm">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-brand-400" />
            <h3 className="font-bold text-sm sm:text-base">Nouveau Dossier Pare-Brise & Sinistre</h3>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Tabs with Option B Validation Guards */}
        <div className="sticky top-[52px] sm:top-[56px] z-20 flex border-b border-slate-200 bg-slate-50 px-3 sm:px-6 py-2 text-xs font-medium shadow-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => goToStep(1)}
            className={`flex items-center gap-2 py-1 px-3 rounded-md transition-colors ${
              step === 1 ? 'bg-white text-brand-600 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" /> 1. Client & Véhicule
          </button>
          <button
            type="button"
            onClick={() => goToStep(2)}
            className={`flex items-center gap-2 py-1 px-3 rounded-md transition-colors ${
              step === 2 ? 'bg-white text-brand-600 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5" /> 2. {typeDossier === 'ASSURANCE' ? 'Assurance & Sinistre' : 'Règlement Direct'}
          </button>
          <button
            type="button"
            onClick={() => goToStep(3)}
            className={`flex items-center gap-2 py-1 px-3 rounded-md transition-colors ${
              step === 3 ? 'bg-white text-brand-600 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" /> 3. Pièces, Prestations & Pose
          </button>
        </div>

        {/* Option B Validation Error Banner */}
        {stepError && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between gap-2 animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span className="font-semibold">{stepError}</span>
            </div>
            <button
              type="button"
              onClick={() => setStepError(null)}
              className="text-red-500 hover:text-red-700 font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 text-sm">
          {/* STEP 1: Client & Véhicule */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Type de dossier : Assurance vs Particulier */}
              <div className="p-1 bg-slate-100 rounded-xl grid grid-cols-2 gap-1.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTypeDossier('ASSURANCE')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    typeDossier === 'ASSURANCE'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Shield className="w-4 h-4" /> Dossier Assurance (Tiers-Payant)
                </button>
                <button
                  type="button"
                  onClick={() => setTypeDossier('PARTICULIER_COMPTANT')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    typeDossier === 'PARTICULIER_COMPTANT'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-4 h-4" /> Client Particulier (Sans Assurance)
                </button>
              </div>

              {typeDossier === 'ASSURANCE' ? (
                <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-lg text-xs text-blue-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 flex-shrink-0 text-blue-700" />
                  <span>Dossier sous convention assurance : prise en charge et quittance subrogative.</span>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-xs text-amber-900 flex items-center gap-2">
                  <User className="w-4 h-4 flex-shrink-0 text-amber-700" />
                  <span>Client particulier sans bris de glace : règlement direct atelier (sans passer par l'assurance).</span>
                </div>
              )}

              {/* Date du Dossier / Prestation */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-800">
                    Date du Dossier / Prestation *
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Modifiable si la prestation a été faite un autre jour (ex: fin de mois précédent)
                  </span>
                </div>
                <input
                  type="date"
                  required
                  value={dateDossier}
                  onChange={(e) => setDateDossier(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              {/* 3 Emplacements d'immatriculation marocaine */}
              <div className={`bg-white p-3.5 rounded-xl border shadow-sm ${!vehiculeImm.trim() && stepError ? 'border-red-400 bg-red-50/20' : 'border-slate-200'}`}>
                <MatriculeMarocInput
                  value={vehiculeImm}
                  onChange={(val) => {
                    setVehiculeImm(val);
                    if (stepError) setStepError(null);
                  }}
                  required={true}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom & Prénom / Société du client *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Mohamed Tazi"
                  value={clientNom}
                  onChange={(e) => {
                    setClientNom(e.target.value);
                    if (stepError) setStepError(null);
                  }}
                  className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none ${
                    !clientNom.trim() && stepError ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400' : 'border-slate-300'
                  }`}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Téléphone (Optionnel)</label>
                  <input
                    type="tel"
                    placeholder="06 61 00 00 00"
                    value={clientTel}
                    onChange={(e) => {
                      setClientTel(e.target.value);
                      if (stepError) setStepError(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CIN / ICE</label>
                  <input
                    type="text"
                    placeholder="Ex: BJ123456"
                    value={clientCin}
                    onChange={(e) => setClientCin(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Ville / Agence *</label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isCustomVille;
                        setIsCustomVille(next);
                        if (!next) setClientVille('Marrakech');
                        else setClientVille('');
                      }}
                      className="text-[10px] text-brand-600 hover:text-brand-800 font-semibold"
                    >
                      {isCustomVille ? '← Choisir agence' : '✏️ Autre ville'}
                    </button>
                  </div>

                  {isCustomVille ? (
                    <input
                      type="text"
                      required
                      placeholder="Saisir la ville..."
                      value={clientVille}
                      onChange={(e) => setClientVille(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  ) : (
                    <select
                      value={clientVille}
                      onChange={(e) => {
                        if (e.target.value === '__AUTRE__') {
                          setIsCustomVille(true);
                          setClientVille('');
                        } else {
                          setClientVille(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    >
                      <option value="Marrakech">📍 Marrakech (Agence)</option>
                      <option value="El Jadida">📍 El Jadida (Agence)</option>
                      <option value="__AUTRE__">✏️ Autre ville (saisie libre)...</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                {/* 1. Marque */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Marque *</label>
                    <button
                      type="button"
                      onClick={() => setIsCustomMarque(!isCustomMarque)}
                      className="text-[10px] text-brand-600 hover:text-brand-800 font-semibold"
                    >
                      {isCustomMarque ? '← Choisir liste' : '✏️ Autre marque'}
                    </button>
                  </div>

                  {isCustomMarque ? (
                    <input
                      type="text"
                      required
                      placeholder="Ex: Dacia, Tesla, Jeep"
                      value={vehiculeMarque}
                      onChange={(e) => {
                        setVehiculeMarque(e.target.value);
                        if (stepError) setStepError(null);
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none ${
                        !vehiculeMarque.trim() && stepError ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400' : 'border-slate-300'
                      }`}
                    />
                  ) : (
                    <select
                      value={LISTE_MARQUES_MAROC.includes(vehiculeMarque) ? vehiculeMarque : (vehiculeMarque ? '__AUTRE__' : '')}
                      onChange={(e) => handleSelectMarque(e.target.value)}
                      className={`w-full px-3 py-2 border rounded-lg text-sm font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none bg-white ${
                        !vehiculeMarque.trim() && stepError ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400' : 'border-slate-300'
                      }`}
                    >
                      <option value="">Sélectionner une marque...</option>
                      {LISTE_MARQUES_MAROC.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      <option value="__AUTRE__">➕ Autre marque (saisie libre)...</option>
                    </select>
                  )}
                </div>

                {/* 2. Modèle */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Modèle *</label>
                    <button
                      type="button"
                      onClick={() => setIsCustomModele(!isCustomModele)}
                      className="text-[10px] text-brand-600 hover:text-brand-800 font-semibold"
                    >
                      {isCustomModele ? '← Choisir liste' : '✏️ Autre modèle'}
                    </button>
                  </div>

                  {isCustomModele || !vehiculeMarque || getModelesPourMarque(vehiculeMarque).length === 0 ? (
                    <input
                      type="text"
                      required
                      placeholder="Ex: Logan, Clio, Golf"
                      value={vehiculeModele}
                      onChange={(e) => {
                        setVehiculeModele(e.target.value);
                        if (stepError) setStepError(null);
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none ${
                        !vehiculeModele.trim() && stepError ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400' : 'border-slate-300'
                      }`}
                    />
                  ) : (
                    <select
                      value={getModelesPourMarque(vehiculeMarque).includes(vehiculeModele) ? vehiculeModele : (vehiculeModele ? '__AUTRE__' : '')}
                      onChange={(e) => handleSelectModele(e.target.value)}
                      className={`w-full px-3 py-2 border rounded-lg text-sm font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none bg-white ${
                        !vehiculeModele.trim() && stepError ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400' : 'border-slate-300'
                      }`}
                    >
                      <option value="">Sélectionner un modèle...</option>
                      {getModelesPourMarque(vehiculeMarque).map((mod) => (
                        <option key={mod} value={mod}>{mod}</option>
                      ))}
                      <option value="__AUTRE__">➕ Autre modèle (saisie libre)...</option>
                    </select>
                  )}
                </div>

                {/* 3. Année */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Année</label>
                  <input
                    type="number"
                    min="1990"
                    max="2027"
                    value={vehiculeAnnee}
                    onChange={(e) => setVehiculeAnnee(+e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">N° Châssis (VIN)</label>
                <input
                  type="text"
                  placeholder="Ex: VF1... (17 caractères)"
                  value={vehiculeVin}
                  onChange={(e) => setVehiculeVin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-all"
                >
                  Suivant : {typeDossier === 'ASSURANCE' ? 'Assurance & Sinistre' : 'Règlement Direct'} →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Assurance & Sinistre OU Facturation Directe */}
          {step === 2 && (
            <div className="space-y-4">
              {typeDossier === 'PARTICULIER_COMPTANT' ? (
                /* SECTION PARTICULIER COMPTANT */
                <div className="space-y-4">
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-amber-950">
                      <User className="w-4 h-4 text-amber-700" /> Prestation Directe Sans Assurance
                    </p>
                    <p className="text-slate-600">
                      Le client ne possède pas d'option bris de glace ou préfère régler seul.
                      Aucun numéro de sinistre ni accord d'assurance n'est requis.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Apporteur / Partenaire (Optionnel)
                      </label>
                      {!showNewPartenaireInline && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowNewPartenaireInline(true);
                            setNewPartError(null);
                          }}
                          className="text-[11px] font-bold text-brand-600 hover:text-brand-800 flex items-center gap-1 hover:underline"
                        >
                          <Plus className="w-3 h-3" /> Nouveau Partenaire
                        </button>
                      )}
                    </div>

                    {!showNewPartenaireInline ? (
                      <select
                        value={partenaireId}
                        onChange={(e) => {
                          if (e.target.value === '__NEW__') {
                            setShowNewPartenaireInline(true);
                            setNewPartError(null);
                          } else {
                            setPartenaireId(e.target.value);
                          }
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none bg-white"
                      >
                        <option value="">Aucun (Client comptoir direct)</option>
                        {localPartenaires.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nom} ({p.tauxCommissionPourcent}%)
                          </option>
                        ))}
                        <option value="__NEW__">➕ + Ajouter un nouveau partenaire...</option>
                      </select>
                    ) : (
                      <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                          <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                            <Plus className="w-3.5 h-3.5 text-blue-600" /> Ajouter un Nouveau Partenaire / Apporteur
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewPartenaireInline(false);
                              setNewPartError(null);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Annuler
                          </button>
                        </div>

                        {newPartError && (
                          <div className="p-2 bg-red-50 text-red-700 text-[11px] rounded-lg border border-red-200">
                            {newPartError}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Nom du Partenaire / Garage *
                            </label>
                            <input
                              type="text"
                              placeholder="Ex: Garage Hassan, Carrosserie Moderne..."
                              value={newPartNom}
                              onChange={(e) => setNewPartNom(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Type d'Apporteur
                            </label>
                            <select
                              value={newPartType}
                              onChange={(e) => setNewPartType(e.target.value as Partenaire['type'])}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            >
                              <option value="CARROSSIER">Carrossier</option>
                              <option value="COURTIER">Courtier / Assureur</option>
                              <option value="DEPANNEUR">Dépanneur</option>
                              <option value="AGENCE_LOCATION">Agence de Location</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Commission (%)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="50"
                              value={newPartCommission}
                              onChange={(e) => setNewPartCommission(Number(e.target.value))}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Téléphone (Optionnel)
                            </label>
                            <input
                              type="text"
                              placeholder="06 00 00 00 00"
                              value={newPartTel}
                              onChange={(e) => setNewPartTel(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Ville
                            </label>
                            <input
                              type="text"
                              placeholder="Marrakech"
                              value={newPartVille}
                              onChange={(e) => setNewPartVille(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewPartenaireInline(false);
                              setNewPartError(null);
                            }}
                            className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCreateInlinePartenaire()}
                            className="px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5" /> Enregistrer & Sélectionner
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Montant Total TTC Convenu avec le Client (DH) *
                    </label>
                    <input
                      type="number"
                      required
                      value={prixTotalTTC}
                      onChange={(e) => setPrixTotalTTC(+e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-base font-mono font-black text-brand-700 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Montant net à encaisser auprès du client (inclut la TVA 20%).
                    </p>
                  </div>

                  {/* Mode de règlement & Modalité de Paiement */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-emerald-600" /> Mode & Échéance de Règlement
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 transition-colors">
                        <input
                          type="checkbox"
                          checked={reglementImmediat}
                          onChange={(e) => setReglementImmediat(e.target.checked)}
                          className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-800">
                          Régler immédiatement (Au comptoir)
                        </span>
                      </label>
                    </div>

                    {reglementImmediat ? (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        {/* 4 Moroccan payment options */}
                        <div className="grid grid-cols-4 gap-2">
                          {[
                            { id: 'ESPECES', label: 'Espèces', icon: Coins },
                            { id: 'CHEQUE', label: 'Chèque', icon: FileText },
                            { id: 'VIREMENT', label: 'Virement', icon: Building2 },
                            { id: 'EFFET', label: 'Effet / Traite', icon: CreditCard },
                          ].map((item) => {
                            const isSelected = modePaiementClient === item.id;
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setModePaiementClient(item.id as ModePaiement)}
                                className={`p-2.5 rounded-lg border text-center transition-all ${
                                  isSelected
                                    ? 'border-brand-600 bg-brand-50 text-brand-700 font-bold shadow-sm ring-1 ring-brand-600'
                                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <Icon className="w-4 h-4 mx-auto mb-1" />
                                <span className="block text-[11px] leading-tight">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Mode specifics */}
                        {modePaiementClient === 'ESPECES' && (
                          <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-lg text-[11px] flex items-center gap-2 border border-emerald-200">
                            <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                            <span>Paiement en espèces au comptoir de {prixTotalTTC} DH TTC. La facture sera marquée réglée et la recette enregistrée en caisse.</span>
                          </div>
                        )}

                        {(modePaiementClient === 'CHEQUE' || modePaiementClient === 'EFFET') && (
                          <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                {modePaiementClient === 'CHEQUE' ? 'N° Chèque *' : 'N° Effet/Traite *'}
                              </label>
                              <input
                                type="text"
                                placeholder={modePaiementClient === 'CHEQUE' ? 'Ex: CHQ-8827361' : 'Ex: EFF-2026-01'}
                                value={refPaiementClient}
                                onChange={(e) => setRefPaiementClient(e.target.value)}
                                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-brand-500 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Banque émettrice</label>
                              <select
                                value={banqueClient}
                                onChange={(e) => setBanqueClient(e.target.value)}
                                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-brand-500"
                              >
                                {[
                                  'Attijariwafa Bank',
                                  'Banque Populaire (BCP)',
                                  'Bank of Africa (BMCE)',
                                  'CIH Bank',
                                  'Société Générale Maroc',
                                  'Crédit Agricole du Maroc',
                                  'BMCI (BNP Paribas)',
                                  'CFG Bank',
                                  'Al Barid Bank',
                                  'Autre Banque',
                                ].map((b) => (
                                  <option key={b} value={b}>{b}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date d'échéance</label>
                              <input
                                type="date"
                                value={echeancePaiementClient}
                                onChange={(e) => setEcheancePaiementClient(e.target.value)}
                                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-brand-500 font-mono"
                              />
                            </div>
                          </div>
                        )}

                        {modePaiementClient === 'VIREMENT' && (
                          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Réf / N° Virement</label>
                              <input
                                type="text"
                                placeholder="Ex: VIR-WAF-998822"
                                value={refPaiementClient}
                                onChange={(e) => setRefPaiementClient(e.target.value)}
                                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-brand-500 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Banque Réceptrice</label>
                              <select
                                value={banqueClient}
                                onChange={(e) => setBanqueClient(e.target.value)}
                                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-brand-500"
                              >
                                {[
                                  'Attijariwafa Bank',
                                  'Banque Populaire (BCP)',
                                  'Bank of Africa (BMCE)',
                                  'CIH Bank',
                                  'Société Générale Maroc',
                                  'CFG Bank',
                                ].map((b) => (
                                  <option key={b} value={b}>{b}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-50 rounded-lg text-[11px] text-slate-600 border border-slate-200">
                        Le client réglera plus tard (à la livraison du véhicule). La facture sera émise en statut <em>« En attente »</em> et vous pourrez enregistrer son règlement d'un simple clic sur <strong>« Encaisser »</strong>.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* SECTION DOSSIER ASSURANCE (VIA AZUR GLASS) */
                <div className="space-y-4">
                  {/* Banner Partenaire Exclusif AZUR GLASS */}
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        AG
                      </div>
                      <span className="text-xs font-bold text-indigo-950 uppercase tracking-wide">
                        Partenaire Déclarant : AZUR GLASS
                      </span>
                    </div>
                    <span className="text-[10px] bg-indigo-200/70 text-indigo-900 font-bold px-2 py-0.5 rounded">
                      Facturation AZUR GLASS
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Compagnie d'Assurance *
                      </label>
                      <select
                        value={assuranceId}
                        onChange={(e) => setAssuranceId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none font-medium"
                      >
                        {assurances.map((ass) => (
                          <option key={ass.id} value={ass.id}>
                            {ass.nom}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Agence d'Assurance / Intermédiaire Local *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: SANLAM JAAFAR, RMA GUELIZ, WAFA MASSIRA..."
                        value={agenceAssurance}
                        onChange={(e) => setAgenceAssurance(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Catégorie Client Assurance (TVA Particulier vs Pro / Location) */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <label className="block text-xs font-bold text-slate-800">
                      Catégorie du Client Assuré (Régime TVA) :
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTypeClientAssurance('PARTICULIER');
                          setTvaExclueParAssurance(0);
                        }}
                        className={`p-2 rounded-lg border text-center transition-all ${
                          typeClientAssurance === 'PARTICULIER'
                            ? 'border-brand-600 bg-brand-50 text-brand-900 font-bold shadow-xs ring-1 ring-brand-500'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span className="block text-xs">👤 Particulier</span>
                        <span className="text-[10px] text-slate-500">Reversement TTC standard</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTypeClientAssurance('PROFESSIONNEL')}
                        className={`p-2 rounded-lg border text-center transition-all ${
                          typeClientAssurance === 'PROFESSIONNEL'
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold shadow-xs ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span className="block text-xs">🏢 Professionnel / Société</span>
                        <span className="text-[10px] text-indigo-700 font-semibold">TVA Exclue par assurance</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTypeClientAssurance('AGENCE_LOCATION')}
                        className={`p-2 rounded-lg border text-center transition-all ${
                          typeClientAssurance === 'AGENCE_LOCATION'
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold shadow-xs ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span className="block text-xs">🚗 Agence de Location</span>
                        <span className="text-[10px] text-indigo-700 font-semibold">TVA Exclue par assurance</span>
                      </button>
                    </div>

                    {/* Champ TVA Exclue en DH pour Pro & Agences de Location */}
                    {(typeClientAssurance === 'PROFESSIONNEL' || typeClientAssurance === 'AGENCE_LOCATION') && (
                      <div className="mt-2.5 p-3 bg-amber-50/80 border border-amber-200 rounded-lg animate-in fade-in duration-150">
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-bold text-amber-950 flex items-center gap-1">
                            Montant de TVA Exclue par l'Assurance (DH) :
                          </label>
                          <span className="text-[10px] text-amber-800 italic">
                            Montant fixe variable communiqué par l'assurance
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            value={tvaExclueParAssurance}
                            onChange={(e) => setTvaExclueParAssurance(Number(e.target.value))}
                            placeholder="Ex: 300 (Montant TVA exclu)"
                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-sm font-mono font-bold text-amber-900 focus:ring-2 focus:ring-amber-500"
                          />
                          <span className="absolute right-3 top-2 text-xs font-bold text-amber-700">DH</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        N° Sinistre <span className="text-slate-400 font-normal">(Optionnel)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: SIN-2026-99"
                        value={numSinistre}
                        onChange={(e) => {
                          setNumSinistre(e.target.value);
                          if (stepError) setStepError(null);
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">N° Police</label>
                      <input
                        type="text"
                        placeholder="Ex: POL-88320"
                        value={numPolice}
                        onChange={(e) => setNumPolice(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Date du sinistre</label>
                      <input
                        type="date"
                        value={dateSinistre}
                        onChange={(e) => setDateSinistre(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Franchise & Reversement AZUR GLASS */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Gestion de la Franchise</span>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={franchiseOfferte}
                          onChange={(e) => setFranchiseOfferte(e.target.checked)}
                          className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 w-4 h-4"
                        />
                        <span className="text-xs font-semibold text-emerald-700">
                          Franchise offerte au client (Geste commercial)
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Montant Franchise (DH)
                        </label>
                        <input
                          type="number"
                          value={montantFranchise}
                          onChange={(e) => setMontantFranchise(+e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Montant Prestation Accordée (TTC)
                        </label>
                        <input
                          type="number"
                          value={prixTotalTTC}
                          onChange={(e) => {
                            const val = +e.target.value;
                            setPrixTotalTTC(val);
                            setPrixVitrageTTC(Math.max(0, val - prixColleTTC - prixMainOeuvreTTC - extraPrestationsTotalTTC));
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-brand-800 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Récapitulatif du reversement net attendu d'AZUR GLASS */}
                    <div className="p-3 bg-indigo-900 text-white rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] uppercase text-indigo-300 font-bold block">
                          Reversement Net Attendu d'AZUR GLASS :
                        </span>
                        <span className="text-[11px] text-indigo-200">
                          {prixTotalTTC} DH TTC {franchiseOfferte ? '' : ` - ${montantFranchise} DH Franchise`} {(typeClientAssurance !== 'PARTICULIER' && tvaExclueParAssurance > 0) ? ` - ${tvaExclueParAssurance} DH TVA Pro` : ''}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-black font-mono text-emerald-400">
                          {formatDH(Math.max(0, prixTotalTTC - (franchiseOfferte ? 0 : montantFranchise) - ((typeClientAssurance !== 'PARTICULIER') ? Number(tvaExclueParAssurance) : 0)))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-4">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  ← Précédent
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-all"
                >
                  Suivant : Pièces, Prestations & Pose →
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Pièce Vitrage & Validation */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Origine de la pièce vitrage pour ce véhicule :
                  </label>
                  <div className="flex gap-1.5 bg-slate-200/80 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setModeVitrage('SUR_COMMANDE')}
                      className={`px-3 py-1 text-xs rounded-md font-semibold transition-all ${
                        modeVitrage === 'SUR_COMMANDE'
                          ? 'bg-white text-brand-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🚗 Vitrage {vehiculeMarque || 'Véhicule'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModeVitrage('STOCK')}
                      className={`px-3 py-1 text-xs rounded-md font-semibold transition-all ${
                        modeVitrage === 'STOCK'
                          ? 'bg-white text-brand-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      📦 Stock Magasin
                    </button>
                  </div>
                </div>

                {modeVitrage === 'STOCK' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sélectionner l'article en stock (décompte automatique de l'inventaire) :
                    </label>
                    <select
                      value={selectedArticleId}
                      onChange={(e) => handleArticleChange(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500 font-medium bg-white"
                    >
                      <option value="">Sélectionner une référence en stock...</option>
                      {stockArticles
                        .filter((art) => art.quantiteEnStock > 0)
                        .map((art) => (
                          <option key={art.id} value={art.id}>
                            {art.designation} (En stock: {art.quantiteEnStock}) - {art.prixVenteHT} DH TTC
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Désignation exacte du pare-brise / vitrage :
                      </label>
                      <input
                        type="text"
                        value={customVitrageDesignation || `Pare-Brise conforme ${vehiculeMarque} ${vehiculeModele} (${vehiculeAnnee})`}
                        onChange={(e) => setCustomVitrageDesignation(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500 bg-white"
                        placeholder={`Pare-Brise ${vehiculeMarque} ${vehiculeModele}`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Code Eurocode (Optionnel)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: 7288AGS / 2088AGS"
                          value={customEurocode}
                          onChange={(e) => setCustomEurocode(e.target.value)}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Tarifs Prestations, Main d'Œuvre & Fournitures Saisis en TTC */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-brand-600" />
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                      Tarification des Prestations & Main d'Œuvre (DH TTC)
                    </h4>
                  </div>
                  <span className="text-[11px] text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded font-bold">
                    ✓ Saisie en TTC • Le HT sera calculé sur la facture
                  </span>
                </div>

                {/* Prestations Table / Inputs */}
                <div className="space-y-2.5 text-xs">
                  {/* 1. Vitrage */}
                  <div className="flex items-center justify-between gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex-1">
                      <span className="font-bold text-slate-800 block">1. Pièce Vitrage / Pare-brise</span>
                      <span className="text-[11px] text-slate-500 truncate block">
                        {(modeVitrage === 'STOCK' && selectedArticleId)
                          ? stockArticles.find((a) => a.id === selectedArticleId)?.designation
                          : (customVitrageDesignation || `Pare-brise conforme ${vehiculeMarque || 'Véhicule'} ${vehiculeModele || ''}`)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">Prix TTC :</label>
                      <div className="relative w-28">
                        <input
                          type="number"
                          min="0"
                          value={prixVitrageTTC}
                          onChange={(e) => setPrixVitrageTTC(+e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
                        />
                        <span className="absolute right-1.5 top-1 text-[10px] text-slate-400 pointer-events-none">DH</span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Main d'œuvre */}
                  <div className="flex items-center justify-between gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex-1">
                      <span className="font-bold text-slate-800 block">2. Main d'œuvre Pose & Dépose Vitrage</span>
                      <span className="text-[11px] text-slate-500">Démontage accessoires, préparation baie, application primaire & pose</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">Prix TTC :</label>
                      <div className="relative w-28">
                        <input
                          type="number"
                          min="0"
                          value={prixMainOeuvreTTC}
                          onChange={(e) => setPrixMainOeuvreTTC(+e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
                        />
                        <span className="absolute right-1.5 top-1 text-[10px] text-slate-400 pointer-events-none">DH</span>
                      </div>
                    </div>
                  </div>

                  {/* 3. Colle */}
                  <div className="flex items-center justify-between gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex-1">
                      <span className="font-bold text-slate-800 block">3. Fourniture Kit Colle & Primaire d'adhérence</span>
                      <span className="text-[11px] text-slate-500">Mastic polyuréthane certifié constructeur (300ml) + tampon activateur</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">Prix TTC :</label>
                      <div className="relative w-28">
                        <input
                          type="number"
                          min="0"
                          value={prixColleTTC}
                          onChange={(e) => setPrixColleTTC(+e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
                        />
                        <span className="absolute right-1.5 top-1 text-[10px] text-slate-400 pointer-events-none">DH</span>
                      </div>
                    </div>
                  </div>

                  {/* 4. Prestations Additionnelles Extra */}
                  {lignesPrestationsExtra.map((extra) => (
                    <div key={extra.id} className="flex items-center justify-between gap-3 p-2.5 bg-brand-50/40 rounded-lg border border-brand-200 animate-in fade-in duration-150">
                      <div className="flex-1 flex items-center gap-2">
                        <Plus className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />
                        <span className="font-semibold text-slate-800">{extra.designation}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-semibold text-slate-600">Prix TTC :</label>
                        <div className="relative w-28">
                          <input
                            type="number"
                            min="0"
                            value={extra.prixTTC}
                            onChange={(e) => {
                              const val = +e.target.value;
                              setLignesPrestationsExtra((prev) =>
                                prev.map((item) => (item.id === extra.id ? { ...item, prixTTC: val } : item))
                              );
                            }}
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
                          />
                          <span className="absolute right-1.5 top-1 text-[10px] text-slate-400 pointer-events-none">DH</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraPrestation(extra.id)}
                          className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                          title="Supprimer la prestation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Prestations Rapides Shortcuts */}
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-[11px] font-bold text-slate-600 mb-1.5">
                    Ajouter d'autres prestations au dossier :
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESTATIONS_RAPIDES.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAddPresetPrestation(p)}
                        className="text-[11px] py-1 px-2.5 bg-slate-100 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 border border-slate-200 rounded-lg text-slate-700 transition-colors flex items-center gap-1 font-medium"
                      >
                        <Plus className="w-3 h-3" /> {p.designation} (+{p.prixTTC} DH TTC)
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowAddCustomPrestation(!showAddCustomPrestation)}
                      className="text-[11px] py-1 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1 font-bold"
                    >
                      <Plus className="w-3 h-3" /> Prestation personnalisée...
                    </button>
                  </div>

                  {showAddCustomPrestation && (
                    <div className="mt-2.5 p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Désignation (Ex: Polissage lunette arrière)"
                        value={customPrestationNom}
                        onChange={(e) => setCustomPrestationNom(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-2 focus:ring-emerald-500"
                      />
                      <input
                        type="number"
                        placeholder="Prix TTC (DH)"
                        value={customPrestationPrixTTC}
                        onChange={(e) => setCustomPrestationPrixTTC(+e.target.value)}
                        className="w-28 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono font-bold text-right"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomPrestation}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold"
                      >
                        Ajouter
                      </button>
                    </div>
                  )}
                </div>

                {/* Recap Totaux Dynamiques */}
                <div className="bg-slate-900 text-white p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                      Total Calculé de la Facture
                    </span>
                    <span className="text-xs text-slate-300 font-mono">
                      HT: {formatDH(dynamicTotalHT)} • TVA (20%): {formatDH(dynamicTotalTVA)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase text-emerald-400 font-bold block">Total TTC Net</span>
                    <span className="text-lg font-black font-mono text-emerald-400">
                      {formatDH(dynamicTotalTTC)}
                    </span>
                  </div>
                </div>

                {/* Numéro de Facture Modifiable */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-600" />
                      N° de Facture {typeDossier === 'ASSURANCE' ? '(Série AZUR GLASS)' : '(Série Client Particulier)'} :
                    </label>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold border border-emerald-200">
                      Modifiable
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customNumeroFacture}
                      onChange={(e) => {
                        setCustomNumeroFacture(e.target.value.toUpperCase());
                        setIsFactureNumManuallyEdited(true);
                      }}
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500"
                      placeholder={typeDossier === 'ASSURANCE' ? 'Ex: N2028045' : 'Ex: N2026148'}
                    />
                    {isFactureNumManuallyEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsFactureNumManuallyEdited(false);
                          const auto = getNextNumeroFacture(typeDossier === 'ASSURANCE' ? 'AZUR_GLASS' : 'CLIENT', factures);
                          setCustomNumeroFacture(auto);
                        }}
                        className="px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition whitespace-nowrap"
                        title="Réinitialiser au numéro automatique suivant"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {typeDossier === 'ASSURANCE' 
                      ? 'Incrément automatique débutant par N2028045 (AZUR GLASS).'
                      : 'Incrément automatique débutant par N2026148 (Client Particulier).'}
                  </p>
                </div>
              </div>

              {/* Affectation Technicien */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Poseur / Technicien</label>
                <input
                  type="text"
                  value={poseurNom}
                  onChange={(e) => setPoseurNom(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  placeholder="Nom du poseur"
                />
              </div>

              {/* Photos & Fichiers du dossier (Nombre illimité avec optimisation automatique) */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-brand-600" /> Photos de la voiture & Fichiers du dossier
                  </span>
                  <span className="px-2.5 py-1 bg-brand-50 border border-brand-200 rounded-full text-[11px] font-bold text-brand-700">
                    {photosVoiture.length} photo{photosVoiture.length > 1 ? 's' : ''}{documentsImportes.length > 0 ? ` • ${documentsImportes.length} fichier(s)` : ''} (Illimité)
                  </span>
                </div>

                {/* Upload Zone / State */}
                {isUploadingPhoto ? (
                  <div className="p-6 border-2 border-dashed border-brand-300 rounded-xl bg-brand-50/60 flex flex-col items-center justify-center text-center space-y-2">
                    <Loader2 className="w-6 h-6 text-brand-600 animate-spin" />
                    <p className="text-xs font-bold text-brand-900">
                      {uploadProgressText || 'Optimisation et envoi des fichiers en cours...'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Zone de sélection sans limite */}
                    <label className="cursor-pointer group block border-2 border-dashed border-slate-300 hover:border-brand-500 rounded-xl p-4 bg-white hover:bg-brand-50/30 transition text-center">
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            handleMultiPhotoUpload(e.target.files);
                          }
                          e.target.value = '';
                        }}
                      />
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            {photosVoiture.length === 0 && documentsImportes.length === 0
                              ? 'Importer les photos de la voiture & fichiers'
                              : '+ Ajouter d\'autres photos ou fichiers (Sans limite)'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Sélectionnez autant de photos (JPEG, PNG) ou PDF que nécessaire — Optimisation automatique
                          </span>
                        </div>
                      </div>
                    </label>

                    {/* Grille des photos de la voiture importées */}
                    {photosVoiture.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                        {photosVoiture.map((photoUrl, idx) => (
                          <div 
                            key={idx} 
                            className="relative group rounded-lg overflow-hidden border border-slate-200 aspect-video bg-slate-100 shadow-sm"
                          >
                            <img 
                              src={photoUrl} 
                              alt={`Photo de voiture ${idx + 1}`} 
                              className="w-full h-full object-cover" 
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 text-white text-[10px] px-1.5 py-0.5 flex justify-between items-center">
                              <span className="truncate font-medium">Photo {idx + 1}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(idx)}
                              className="absolute top-1 right-1 bg-rose-600 hover:bg-rose-700 text-white rounded-md p-1 shadow transition"
                              title="Supprimer cette photo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Liste des documents PDF / fichiers importés */}
                    {documentsImportes.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        {documentsImportes.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <FileText className="w-4 h-4 text-brand-600 flex-shrink-0" />
                              <span className="font-semibold text-slate-800 truncate">{doc.nom}</span>
                              {doc.taille && <span className="text-[10px] text-slate-400">({doc.taille})</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveImportedDoc(doc.id)}
                              className="p-1 text-rose-500 hover:text-rose-700"
                              title="Supprimer ce fichier"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex justify-between pt-4">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  ← Précédent
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md hover:shadow transition-all"
                >
                  Créer et Valider le Dossier
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
