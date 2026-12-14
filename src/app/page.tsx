'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  DossierSinistre, 
  ArticleStock, 
  Facture, 
  LigneFacture,
  BonSortie, 
  BonLivraison,
  BonLivraisonLigne,
  ReglementRecette,
  DocumentAttache,
  StatutDossier,
  StatutEncaissement,
  Assurance,
  Partenaire,
  Fournisseur,
  ModePaiement,
  BonCommandeFournisseur,
  DevisClient,
  StatutDevis,
  UserSession
} from '@/types';
import { 
  INITIAL_DOSSIERS, 
  INITIAL_STOCK, 
  INITIAL_FACTURES, 
  INITIAL_BONS_SORTIE, 
  INITIAL_BONS_LIVRAISON,
  INITIAL_RECETTES,
  INITIAL_ASSURANCES, 
  INITIAL_PARTENAIRES, 
  INITIAL_FOURNISSEURS,
  INITIAL_COMMANDES_FOURNISSEURS,
  INITIAL_DEVIS,
  GARAGE_INFO 
} from '@/lib/data';
import { formatDH } from '@/lib/utils';
import { getNextNumeroFacture } from '@/lib/invoiceUtils';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { 
  fetchDossiersFromSupabase, 
  fetchStockFromSupabase, 
  fetchFacturesFromSupabase, 
  fetchDevisFromSupabase,
  fetchFournisseursFromSupabase,
  fetchCommandesFournisseursFromSupabase,
  fetchPartenairesFromSupabase,
  fetchBonsLivraisonFromSupabase,
  saveDossierToSupabase,
  saveStockArticleToSupabase,
  saveFactureToSupabase,
  saveBonLivraisonToSupabase,
  deleteBonLivraisonFromSupabase,
  saveDevisToSupabase,
  deleteDevisFromSupabase,
  deleteDossierFromSupabase,
  saveFournisseurToSupabase,
  deleteFournisseurFromSupabase,
  saveCommandeFournisseurToSupabase,
  deleteCommandeFournisseurFromSupabase,
  savePartenaireToSupabase,
  deleteFactureFromSupabase,
  fetchAssurancesFromSupabase,
  saveAssuranceToSupabase,
  deleteAssuranceFromSupabase,
  deleteFileFromSupabase
} from '@/lib/supabaseService';
import { getActiveSupabaseSession, logoutSupabase } from '@/lib/authService';

import { Navigation } from '@/components/layout/Navigation';
import { DashboardView } from '@/components/views/DashboardView';
import { DossiersView } from '@/components/views/DossiersView';
import { StockView } from '@/components/views/StockView';
import { FacturationView } from '@/components/views/FacturationView';
import { RecettesView } from '@/components/views/RecettesView';
import { AssurancesView } from '@/components/views/AssurancesView';
import { PartenairesView } from '@/components/views/PartenairesView';
import { FournisseursView } from '@/components/views/FournisseursView';
import { RapportsExportView } from '@/components/views/RapportsExportView';
import { DevisView } from '@/components/views/DevisView';
import { UtilisateursView } from '@/components/views/UtilisateursView';

import { NewDossierModal } from '@/components/dossiers/NewDossierModal';
import { EditDossierModal } from '@/components/dossiers/EditDossierModal';
import { QuittanceModal } from '@/components/documents/QuittanceModal';
import { FactureModal } from '@/components/documents/FactureModal';
import { NewDirectFactureModal } from '@/components/documents/NewDirectFactureModal';
import { BonSortieModal } from '@/components/documents/BonSortieModal';
import { BonLivraisonModal } from '@/components/documents/BonLivraisonModal';
import { NewBonLivraisonModal } from '@/components/documents/NewBonLivraisonModal';
import { EncaisserPaiementModal } from '@/components/modals/EncaisserPaiementModal';
import { BonCommandeFournisseurModal } from '@/components/documents/BonCommandeFournisseurModal';
import { DevisClientModal } from '@/components/documents/DevisClientModal';
import { NewDevisModal } from '@/components/documents/NewDevisModal';
import { TransmettreAzurGlassModal } from '@/components/dossiers/TransmettreAzurGlassModal';
import { DeclarationBrisGlaceModal } from '@/components/documents/DeclarationBrisGlaceModal';
import { BackupRestoreModal } from '@/components/modals/BackupRestoreModal';
import { SystemBackupData } from '@/lib/backupService';
import { LoginView } from '@/components/auth/LoginView';
import { Menu, X, ShieldCheck, LogOut } from 'lucide-react';

// Helpers pour persistance locale partagée instantanée entre comptes (Admin & Assistante)
const normalizeMatriculeInData = (raw: string): string => {
  return raw.replace(/\s*\|\s*/g, '-');
};

const loadSharedStorage = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const normalized = normalizeMatriculeInData(raw);
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed as T;
      if (parsed && typeof parsed === 'object') return parsed as T;
    }
  } catch (e) {
    console.error(`Erreur lecture ${key}:`, e);
  }
  return fallback;
};

const saveSharedStorage = <T,>(key: string, data: T) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    // Si QuotaExceededError sur localStorage (ex: nombreuses photos/documents base64),
    // on allège uniquement la copie cache localStorage tout en gardant 100% dans React et Supabase Cloud
    try {
      if (key === 'gp_shared_dossiers' && Array.isArray(data)) {
        const lightDossiers = (data as unknown as DossierSinistre[]).map((d) => ({
          ...d,
          photos: {
            galerieUrls: (d.photos?.galerieUrls || []).slice(0, 6),
          },
          documents: (d.documents || []).map((doc) => ({
            ...doc,
            url: doc.url && doc.url.length > 150000 ? '#' : doc.url,
          })),
        }));
        localStorage.setItem(key, JSON.stringify(lightDossiers));
      }
    } catch (retryErr) {
      console.warn(`Quota localStorage atteint pour ${key}, persistance assurée par Supabase Cloud.`, retryErr);
    }
  }
};

export default function Home() {
  // Session & Rôles Utilisateurs
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  // Navigation
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Core Data State - Données partagées persistantes
  const [dossiers, setDossiers] = useState<DossierSinistre[]>(() => loadSharedStorage('gp_shared_dossiers', INITIAL_DOSSIERS));
  const [stock, setStock] = useState<ArticleStock[]>(() => loadSharedStorage('gp_shared_stock', INITIAL_STOCK));
  const [factures, setFactures] = useState<Facture[]>(() => loadSharedStorage('gp_shared_factures', INITIAL_FACTURES));
  const [bonsSortie, setBonsSortie] = useState<BonSortie[]>(() => loadSharedStorage('gp_shared_bons_sortie', INITIAL_BONS_SORTIE));
  const [bonsLivraison, setBonsLivraison] = useState<BonLivraison[]>(() => loadSharedStorage('gp_shared_bons_livraison', INITIAL_BONS_LIVRAISON));
  const [recettes, setRecettes] = useState<ReglementRecette[]>(() => loadSharedStorage('gp_shared_recettes', INITIAL_RECETTES));
  const [assurances, setAssurances] = useState<Assurance[]>(() => loadSharedStorage('gp_shared_assurances', INITIAL_ASSURANCES));
  const [partenaires, setPartenaires] = useState<Partenaire[]>(() => loadSharedStorage('gp_shared_partenaires', INITIAL_PARTENAIRES));
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>(() => loadSharedStorage('gp_shared_fournisseurs', INITIAL_FOURNISSEURS));
  const [commandesFournisseurs, setCommandesFournisseurs] = useState<BonCommandeFournisseur[]>(() => 
    loadSharedStorage<BonCommandeFournisseur[]>('gp_shared_commandes', INITIAL_COMMANDES_FOURNISSEURS)
  );
  const [devisList, setDevisList] = useState<DevisClient[]>(() => loadSharedStorage('gp_shared_devis', INITIAL_DEVIS));

  // Modals state
  const [showNewDossierModal, setShowNewDossierModal] = useState(false);
  const [editingDossier, setEditingDossier] = useState<DossierSinistre | null>(null);
  const [activeQuittanceDossier, setActiveQuittanceDossier] = useState<DossierSinistre | null>(null);
  const [activeDeclarationBrisGlaceDossier, setActiveDeclarationBrisGlaceDossier] = useState<DossierSinistre | null>(null);
  const [activeFactureModal, setActiveFactureModal] = useState<{ facture: Facture; dossier?: DossierSinistre | null } | null>(null);
  const [showNewDirectFactureModal, setShowNewDirectFactureModal] = useState(false);
  const [activeBonSortieModal, setActiveBonSortieModal] = useState<{ bonSortie: BonSortie; dossier: DossierSinistre } | null>(null);
  const [activeBonLivraisonModal, setActiveBonLivraisonModal] = useState<{ bonLivraison: BonLivraison; dossier?: DossierSinistre; facture?: Facture; initialEdit?: boolean } | null>(null);
  const [showNewBonLivraisonModal, setShowNewBonLivraisonModal] = useState(false);
  const [activeEncaisserModal, setActiveEncaisserModal] = useState<{ dossier?: DossierSinistre | null; facture?: Facture } | null>(null);
  const [activeCommandeFournisseurModal, setActiveCommandeFournisseurModal] = useState<{ commande: BonCommandeFournisseur; fournisseur: Fournisseur } | null>(null);
  const [activeTransmettreAzurGlassDossier, setActiveTransmettreAzurGlassDossier] = useState<DossierSinistre | null>(null);

  // Devis Modals
  const [showNewDevisModal, setShowNewDevisModal] = useState(false);
  const [editingDevis, setEditingDevis] = useState<DevisClient | null>(null);
  const [activeDevisModal, setActiveDevisModal] = useState<DevisClient | null>(null);

  // Backup & Restore Modal
  const [showBackupModal, setShowBackupModal] = useState(false);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Références pour protéger les dossiers récemment créés/modifiés contre l'écrasement lors du focus (téléchargement PDF / sélection fichiers)
  const lastFetchRef = useRef<number>(0);
  const recentlySavedDossiersRef = useRef<Map<string, { dossier: DossierSinistre; timestamp: number }>>(new Map());
  const deletedDossierIdsRef = useRef<Set<string>>(new Set());

  const registerLocalDossierSave = (dossier: DossierSinistre) => {
    lastFetchRef.current = Date.now();
    recentlySavedDossiersRef.current.set(dossier.id, {
      dossier,
      timestamp: Date.now(),
    });
  };

  // Synchronisation avec Supabase Cloud (avec protection des dossiers locaux en cours de sauvegarde)
  const loadSupabaseData = async () => {
    if (!isSupabaseConfigured) return;
    lastFetchRef.current = Date.now();

    try {
      const [
        supaDossiers, 
        supaStock, 
        supaFactures, 
        supaDevis,
        supaFournisseurs,
        supaCommandes,
        supaPartenaires,
        supaBonsLivraison,
        supaAssurances
      ] = await Promise.all([
        fetchDossiersFromSupabase(),
        fetchStockFromSupabase(),
        fetchFacturesFromSupabase(),
        fetchDevisFromSupabase(),
        fetchFournisseursFromSupabase(),
        fetchCommandesFournisseursFromSupabase(),
        fetchPartenairesFromSupabase(),
        fetchBonsLivraisonFromSupabase(),
        fetchAssurancesFromSupabase(),
      ]);

      // 1. DOSSIERS : Fusion intelligente pour ne jamais perdre un dossier créé ou modifié localement
      if (supaDossiers !== null) {
        const now = Date.now();
        const filteredSupa = supaDossiers.filter((d) => !deletedDossierIdsRef.current.has(d.id));
        const supaIds = new Set(filteredSupa.map((d) => d.id));

        // Remplacer par la version locale si elle a été modifiée il y a moins de 60s
        const mergedDossiers = filteredSupa.map((supaDos) => {
          const recent = recentlySavedDossiersRef.current.get(supaDos.id);
          if (recent && now - recent.timestamp < 60000) {
            return recent.dossier;
          }
          return supaDos;
        });

        // Ajouter en tête tout dossier récemment créé localement (< 10 min) qui ne serait pas encore revenu de Supabase
        recentlySavedDossiersRef.current.forEach((entry, id) => {
          if (deletedDossierIdsRef.current.has(id)) {
            recentlySavedDossiersRef.current.delete(id);
            return;
          }
          if (!supaIds.has(id) && now - entry.timestamp < 10 * 60 * 1000) {
            mergedDossiers.unshift(entry.dossier);
            // Re-pousser en arrière-plan vers Supabase pour garantir la persistance Cloud
            saveDossierToSupabase(entry.dossier);
          } else if (supaIds.has(id) && now - entry.timestamp >= 60000) {
            recentlySavedDossiersRef.current.delete(id);
          }
        });

        setDossiers(mergedDossiers);
        saveSharedStorage('gp_shared_dossiers', mergedDossiers);
      }

      // 2. STOCK
      if (supaStock !== null) {
        setStock(supaStock);
        saveSharedStorage('gp_shared_stock', supaStock);
      }

      // 3. FACTURES
      if (supaFactures !== null) {
        setFactures(supaFactures);
        saveSharedStorage('gp_shared_factures', supaFactures);
      }

      // 4. DEVIS
      if (supaDevis !== null) {
        setDevisList(supaDevis);
        saveSharedStorage('gp_shared_devis', supaDevis);
      }

      // 5. FOURNISSEURS
      if (supaFournisseurs !== null) {
        setFournisseurs(supaFournisseurs);
        saveSharedStorage('gp_shared_fournisseurs', supaFournisseurs);
      }

      // 6. COMMANDES FOURNISSEURS : Supabase Cloud est la source de vérité
      if (supaCommandes !== null) {
        setCommandesFournisseurs(supaCommandes);
        saveSharedStorage('gp_shared_commandes', supaCommandes);
      }

      // 7. PARTENAIRES
      if (supaPartenaires !== null) {
        setPartenaires(supaPartenaires);
        saveSharedStorage('gp_shared_partenaires', supaPartenaires);
      }

      // 8. BONS DE LIVRAISON
      if (supaBonsLivraison !== null) {
        setBonsLivraison(supaBonsLivraison);
        saveSharedStorage('gp_shared_bons_livraison', supaBonsLivraison);
      }

      // 9. ASSURANCES
      if (supaAssurances !== null) {
        if (supaAssurances.length > 0) {
          setAssurances(supaAssurances);
          saveSharedStorage('gp_shared_assurances', supaAssurances);
        } else {
          // Si la table Supabase est vide, on initialise la table Cloud avec les assurances locales
          const currentLocalAssurances = loadSharedStorage('gp_shared_assurances', INITIAL_ASSURANCES);
          for (const ass of currentLocalAssurances) {
            saveAssuranceToSupabase(ass);
          }
        }
      }
    } catch (err) {
      console.error('Erreur chargement Supabase:', err);
    }
  };

  // Chargement strict de la session officielle Supabase Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        const supaSession = await getActiveSupabaseSession();
        if (supaSession) {
          setCurrentUser(supaSession);
          localStorage.setItem('gp_user_session', JSON.stringify(supaSession));
        } else {
          localStorage.removeItem('gp_user_session');
          setCurrentUser(null);
        }
      } catch (err) {
        console.error('Erreur vérification session Supabase:', err);
        localStorage.removeItem('gp_user_session');
        setCurrentUser(null);
      } finally {
        setAuthLoaded(true);
      }
    };

    initAuth();
  }, []);

  const handleLogin = (session: UserSession) => {
    setCurrentUser(session);
    try {
      localStorage.setItem('gp_user_session', JSON.stringify(session));
    } catch (err) {
      console.error('Erreur stockage session:', err);
    }
    showToast(`Connexion réussie : Bienvenue ${session.nom} (${session.role === 'SUPERADMIN' ? 'Super Admin' : 'Assistante'})`);
    // Re-synchronisation immédiate de toutes les données du Cloud lors du changement de session
    loadSupabaseData();
  };

  const handleLogout = async () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('gp_user_session');
      await logoutSupabase();
    } catch (err) {
      console.error('Erreur déconnexion:', err);
    }
    showToast('Déconnexion effectuée.');
  };

  // Sécurité navigation : L'Assistante ne peut pas accéder aux recettes d'encaissement ou gestion utilisateurs
  useEffect(() => {
    if (currentUser?.role === 'ASSISTANTE' && (activeTab === 'recettes' || activeTab === 'utilisateurs')) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab]);

  // Référence indiquant si une fenêtre modale (création, édition, aperçu/téléchargement document) est ouverte
  const isAnyModalOpenRef = useRef<boolean>(false);
  useEffect(() => {
    isAnyModalOpenRef.current = Boolean(
      showNewDossierModal ||
      editingDossier ||
      activeQuittanceDossier ||
      activeDeclarationBrisGlaceDossier ||
      activeFactureModal ||
      showNewDirectFactureModal ||
      activeBonSortieModal ||
      activeBonLivraisonModal ||
      showNewBonLivraisonModal ||
      activeEncaisserModal ||
      activeCommandeFournisseurModal ||
      activeTransmettreAzurGlassDossier ||
      showNewDevisModal ||
      activeDevisModal ||
      showBackupModal
    );
  }, [
    showNewDossierModal,
    editingDossier,
    activeQuittanceDossier,
    activeDeclarationBrisGlaceDossier,
    activeFactureModal,
    showNewDirectFactureModal,
    activeBonSortieModal,
    activeBonLivraisonModal,
    showNewBonLivraisonModal,
    activeEncaisserModal,
    activeCommandeFournisseurModal,
    activeTransmettreAzurGlassDossier,
    showNewDevisModal,
    activeDevisModal,
    showBackupModal,
  ]);

  // Chargement des données réelles depuis Supabase Cloud au montage & lors du retour sur l'onglet
  useEffect(() => {
    loadSupabaseData();

    const handleFocus = () => {
      // Ne pas recharger pendant la création d'un dossier, la sélection de fichiers ou le téléchargement/impression d'un PDF
      if (isAnyModalOpenRef.current) return;
      if (Date.now() - lastFetchRef.current > 15000) {
        loadSupabaseData();
      }
    };

    const handleVisibility = () => {
      if (isAnyModalOpenRef.current) return;
      if (document.visibilityState === 'visible' && Date.now() - lastFetchRef.current > 15000) {
        loadSupabaseData();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Handlers
  const handleCreateDossier = (
    newDossier: DossierSinistre, 
    newBonSortie?: BonSortie, 
    newFacture?: Facture,
    newRecette?: ReglementRecette
  ) => {
    // Always create a tailored Bon de Sortie specifically for this vehicle
    const seq = Math.floor(1000 + Math.random() * 9000);
    const finalBS: BonSortie = newBonSortie || {
      id: `bs-${Date.now()}`,
      numeroBS: `BS-2026-${seq}`,
      dossierId: newDossier.id,
      dateSortie: newDossier.dateCreation,
      poseur: newDossier.poseur || 'Poseur Atelier',
      lignes: [
        {
          articleId: `art-auto-${newDossier.id}`,
          reference: `PB-${(newDossier.vehicule.marque || 'VEH').slice(0, 3).toUpperCase()}`,
          designation: `Pare-Brise conforme ${newDossier.vehicule.marque} ${newDossier.vehicule.modele} (${newDossier.vehicule.annee})`,
          quantite: 1,
        },
        {
          articleId: 'art-6',
          reference: 'COLLE-SIKA-DRIVE',
          designation: 'Cartouche Mastic Polyuréthane SikaTack Drive (300ml)',
          quantite: 1,
        },
      ],
      notes: `Affecté au véhicule ${newDossier.vehicule.marque} ${newDossier.vehicule.modele} (${newDossier.vehicule.immatriculation})`,
    };

    // Auto-generate Bon de Livraison strictly matching the vehicle & all prestations with prices
    const baseBLLignes: BonLivraisonLigne[] = newFacture && newFacture.lignes.length > 0
      ? newFacture.lignes.map((l) => ({
          designation: l.designation,
          codeEurocode: l.codeEurocode,
          quantite: l.quantite,
          prixUnitaireHT: l.prixUnitaireHT,
          prixUnitaireTTC: +(l.prixUnitaireHT * 1.20).toFixed(2),
          totalHT: l.totalHT,
          totalTTC: +(l.totalHT * 1.20).toFixed(2),
        }))
      : finalBS.lignes.map((l) => ({
          designation: l.designation,
          codeEurocode: l.reference,
          quantite: l.quantite,
        }));

    const dossierComm = Number(newDossier.commission) || 0;
    const newBLLignes: BonLivraisonLigne[] = dossierComm > 0
      ? [
          ...baseBLLignes,
          {
            designation: 'Commission',
            codeEurocode: 'COMMISSION',
            quantite: 1,
            prixUnitaireHT: +(dossierComm / 1.20).toFixed(2),
            prixUnitaireTTC: dossierComm,
            totalHT: +(dossierComm / 1.20).toFixed(2),
            totalTTC: dossierComm,
          },
        ]
      : baseBLLignes;

    const blTotalTTC = +((newFacture?.totalTTC || newDossier.montantTotalTTC || 0) + dossierComm).toFixed(2);
    const blTotalHT = +(blTotalTTC / 1.20).toFixed(2);

    const newBL: BonLivraison = {
      id: `bl-${Date.now()}`,
      numeroBL: `BL-2026-${seq}`,
      dossierId: newDossier.id,
      dateLivraison: newDossier.dateCreation,
      livreurPoseur: newDossier.poseur || 'Poseur Atelier',
      receptionnaireNom: newDossier.client.nom,
      receptionnaireCin: newDossier.client.cin,
      clientNom: newDossier.client.nom,
      clientTelephone: newDossier.client.telephone,
      clientCin: newDossier.client.cin,
      clientVille: newDossier.client.ville,
      vehiculeInfo: `${newDossier.vehicule.marque} ${newDossier.vehicule.modele} (${newDossier.vehicule.annee})`.trim(),
      immatriculation: newDossier.vehicule.immatriculation,
      isMultiVehicules: false,
      lignes: newBLLignes,
      totalHT: blTotalHT,
      totalTTC: blTotalTTC,
      montantFranchise: newDossier.montantFranchise,
      tvaExclue: newDossier.tvaExclueParAssurance,
      commission: newDossier.commission || 0,
      observations: `Véhicule ${newDossier.vehicule.marque} ${newDossier.vehicule.modele} (${newDossier.vehicule.immatriculation}) remis conforme.`,
    };

    const dossierWithDocs: DossierSinistre = {
      ...newDossier,
      bonSortieId: finalBS.id,
      bonLivraisonId: newBL.id,
    };

    registerLocalDossierSave(dossierWithDocs);

    setDossiers((prev) => {
      const updated = [dossierWithDocs, ...prev.filter((d) => d.id !== dossierWithDocs.id)];
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });

    setBonsSortie((prev) => {
      const updated = [finalBS, ...prev.filter((b) => b.id !== finalBS.id)];
      saveSharedStorage('gp_shared_bons_sortie', updated);
      return updated;
    });

    setBonsLivraison((prev) => {
      const updated = [newBL, ...prev.filter((b) => b.id !== newBL.id)];
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });
    saveBonLivraisonToSupabase(newBL);

    if (newBonSortie) {
      // Deduct stock for the article and the glue
      setStock((prev) => {
        const updatedStock = prev.map((art) => {
          const matchingLine = newBonSortie.lignes.find((l) => l.articleId === art.id);
          if (matchingLine) {
            const updatedArt = {
              ...art,
              quantiteEnStock: Math.max(0, art.quantiteEnStock - matchingLine.quantite),
            };
            saveStockArticleToSupabase(updatedArt);
            return updatedArt;
          }
          return art;
        });
        saveSharedStorage('gp_shared_stock', updatedStock);
        return updatedStock;
      });
    }

    if (newFacture) {
      setFactures((prev) => {
        const updated = [newFacture, ...prev.filter((f) => f.id !== newFacture.id)];
        saveSharedStorage('gp_shared_factures', updated);
        return updated;
      });
      saveFactureToSupabase(newFacture);
    }

    if (newRecette) {
      setRecettes((prev) => {
        const updated = [newRecette, ...prev];
        saveSharedStorage('gp_shared_recettes', updated);
        return updated;
      });
    }

    saveDossierToSupabase(dossierWithDocs);

    setShowNewDossierModal(false);
    showToast(
      newRecette 
        ? `Dossier ${newDossier.numeroDossier} créé ! Règlement immédiat (${newRecette.modePaiement} - ${newRecette.montant} DH) encaissé.` 
        : `Dossier ${newDossier.numeroDossier} créé ! Bon de livraison, bon de sortie et facture générés.`
    );
  };

  const handleConfirmerEncaissement = (data: {
    modePaiement: ModePaiement;
    montant: number;
    datePaiement: string;
    banque?: string;
    referenceDocument?: string;
    dateEcheance?: string;
    notes?: string;
  }) => {
    if (!activeEncaisserModal) return;
    const { dossier, facture } = activeEncaisserModal;

    const seq = Math.floor(1000 + Math.random() * 9000);
    const newRec: ReglementRecette = {
      id: `rec-${Date.now()}`,
      numeroRecu: `REC-2026-${seq}`,
      dossierId: dossier?.id,
      factureId: facture?.id,
      payeurNom: facture?.destinataire === 'ASSURANCE'
        ? (dossier?.assurance?.nom || 'Assurance')
        : (dossier?.client.nom || facture?.clientNom || 'Client'),
      sourceType: facture?.destinataire === 'ASSURANCE' ? 'ASSURANCE' : 'CLIENT',
      modePaiement: data.modePaiement,
      montant: data.montant,
      datePaiement: data.datePaiement,
      referenceDocument: data.referenceDocument,
      banque: data.banque,
      dateEcheance: data.dateEcheance,
      statut: (data.modePaiement === 'ESPECES' || data.modePaiement === 'VIREMENT') ? 'ENCAISSE' : 'EN_ATTENTE_ECHEANCE',
      dateEncaissementEffectif: (data.modePaiement === 'ESPECES' || data.modePaiement === 'VIREMENT') ? data.datePaiement : undefined,
      notes: data.notes || (dossier ? `Règlement pour dossier ${dossier.numeroDossier}` : `Règlement facture ${facture?.numeroFacture || ''}`),
    };

    setRecettes((prev) => [newRec, ...prev]);

    // Update matching invoice
    setFactures((prev) =>
      prev.map((f) => {
        if ((facture && f.id === facture.id) || (dossier && f.dossierId === dossier.id)) {
          const nouveauMontantRegle = (f.montantRegle || 0) + data.montant;
          return {
            ...f,
            statutPaiement: nouveauMontantRegle >= f.totalTTC ? 'REGLE' : 'PARTIEL',
            montantRegle: nouveauMontantRegle,
            datePaiement: data.datePaiement,
            referencePaiement: `${data.modePaiement} ${data.referenceDocument || ''}`.trim(),
          };
        }
        return f;
      })
    );

    // Update dossier status to VALIDE_REGLE if dossier exists
    if (dossier) {
      setDossiers((prev) =>
        prev.map((d) =>
          d.id === dossier.id
            ? {
                ...d,
                statut: 'VALIDE_REGLE',
                franchisePayeeParClient: true,
              }
            : d
        )
      );
    }

    setActiveEncaisserModal(null);
    showToast(`Règlement de ${data.montant} DH (${data.modePaiement}) enregistré et encaissé avec succès !`);
  };

  const handleOpenEncaisserModalFromDossier = (dossier: DossierSinistre) => {
    const matchedFacture = factures.find((f) => f.dossierId === dossier.id);
    setActiveEncaisserModal({ dossier, facture: matchedFacture });
  };

  const handleAddStock = (newArticle: ArticleStock) => {
    setStock((prev) => {
      const updated = [newArticle, ...prev];
      saveSharedStorage('gp_shared_stock', updated);
      return updated;
    });
    saveStockArticleToSupabase(newArticle);
    showToast(`Article ${newArticle.reference} ajouté au stock avec succès.`);
  };

  const handleUpdateStock = (updatedArticle: ArticleStock) => {
    setStock((prev) => {
      const updated = prev.map((a) => (a.id === updatedArticle.id ? updatedArticle : a));
      saveSharedStorage('gp_shared_stock', updated);
      return updated;
    });
    saveStockArticleToSupabase(updatedArticle);
    showToast(`Article ${updatedArticle.reference} mis à jour avec succès.`);
  };

  const handleDeleteStock = (articleId: string) => {
    setStock((prev) => {
      const updated = prev.filter((a) => a.id !== articleId);
      saveSharedStorage('gp_shared_stock', updated);
      return updated;
    });
    showToast('Article supprimé du stock.');
  };

  // CRUD Assurances
  const handleAddAssurance = (newAss: Assurance) => {
    setAssurances((prev) => {
      const updated = [newAss, ...prev.filter((a) => a.id !== newAss.id)];
      saveSharedStorage('gp_shared_assurances', updated);
      return updated;
    });
    saveAssuranceToSupabase(newAss);
    showToast(`Compagnie d'assurance "${newAss.nom}" enregistrée avec succès.`);
  };

  const handleUpdateAssurance = (updatedAss: Assurance) => {
    setAssurances((prev) => {
      const updated = prev.map((a) => (a.id === updatedAss.id ? updatedAss : a));
      saveSharedStorage('gp_shared_assurances', updated);
      return updated;
    });
    saveAssuranceToSupabase(updatedAss);
    showToast(`Compagnie d'assurance "${updatedAss.nom}" mise à jour.`);
  };

  const handleDeleteAssurance = (assuranceId: string) => {
    setAssurances((prev) => {
      const updated = prev.filter((a) => a.id !== assuranceId);
      saveSharedStorage('gp_shared_assurances', updated);
      return updated;
    });
    deleteAssuranceFromSupabase(assuranceId);
    showToast("Compagnie d'assurance supprimée.");
  };

  // CRUD Partenaires
  const handleAddPartenaire = (newPart: Partenaire) => {
    setPartenaires((prev) => {
      const updated = [newPart, ...prev];
      saveSharedStorage('gp_shared_partenaires', updated);
      return updated;
    });
    savePartenaireToSupabase(newPart);
    showToast(`Partenaire "${newPart.nom}" ajouté avec succès.`);
  };

  const handleUpdatePartenaire = (updatedPart: Partenaire) => {
    setPartenaires((prev) => {
      const updated = prev.map((p) => (p.id === updatedPart.id ? updatedPart : p));
      saveSharedStorage('gp_shared_partenaires', updated);
      return updated;
    });
    savePartenaireToSupabase(updatedPart);
    showToast(`Partenaire "${updatedPart.nom}" mis à jour.`);
  };

  const handleDeletePartenaire = (partenaireId: string) => {
    setPartenaires((prev) => {
      const updated = prev.filter((p) => p.id !== partenaireId);
      saveSharedStorage('gp_shared_partenaires', updated);
      return updated;
    });
    showToast('Partenaire supprimé.');
  };

  // CRUD Fournisseurs
  const handleAddFournisseur = (newFourn: Fournisseur) => {
    setFournisseurs((prev) => {
      const updated = [newFourn, ...prev];
      saveSharedStorage('gp_shared_fournisseurs', updated);
      return updated;
    });
    saveFournisseurToSupabase(newFourn);
    showToast(`Fournisseur "${newFourn.nom}" enregistré avec succès.`);
  };

  const handleUpdateFournisseur = (updatedFourn: Fournisseur) => {
    setFournisseurs((prev) => {
      const updated = prev.map((f) => (f.id === updatedFourn.id ? updatedFourn : f));
      saveSharedStorage('gp_shared_fournisseurs', updated);
      return updated;
    });
    saveFournisseurToSupabase(updatedFourn);
    showToast(`Fournisseur "${updatedFourn.nom}" mis à jour.`);
  };

  const handleDeleteFournisseur = (fournisseurId: string) => {
    setFournisseurs((prev) => {
      const updated = prev.filter((f) => f.id !== fournisseurId);
      saveSharedStorage('gp_shared_fournisseurs', updated);
      return updated;
    });
    deleteFournisseurFromSupabase(fournisseurId);
    showToast('Fournisseur supprimé avec succès.');
  };

  // Commandes Fournisseurs Handlers
  const handleCreateCommandeFournisseur = (newCmd: BonCommandeFournisseur) => {
    setCommandesFournisseurs((prev) => {
      const updated = [newCmd, ...prev];
      saveSharedStorage('gp_shared_commandes', updated);
      return updated;
    });
    saveCommandeFournisseurToSupabase(newCmd);
    showToast(`Bon de Commande ${newCmd.numeroBC} enregistré avec succès (${formatDH(newCmd.totalTTC)} TTC).`);
  };

  const handleUpdateCommandeFournisseur = (updatedCmd: BonCommandeFournisseur) => {
    setCommandesFournisseurs((prev) => {
      const updated = prev.map((c) => (c.id === updatedCmd.id ? updatedCmd : c));
      saveSharedStorage('gp_shared_commandes', updated);
      return updated;
    });
    saveCommandeFournisseurToSupabase(updatedCmd);
    showToast(`Commande ${updatedCmd.numeroBC} mise à jour avec succès.`);
  };

  const handleOpenCommandeFournisseurModal = (commande: BonCommandeFournisseur, fournisseur: Fournisseur) => {
    setActiveCommandeFournisseurModal({ commande, fournisseur });
  };

  // ----------------------------------------------------
  // DEVIS CLIENTS HANDLERS
  // ----------------------------------------------------
  const handleSaveDevis = (devis: DevisClient) => {
    setDevisList((prev) => {
      const exists = prev.some((d) => d.id === devis.id);
      const updated = exists
        ? prev.map((d) => (d.id === devis.id ? devis : d))
        : [devis, ...prev];
      saveSharedStorage('gp_shared_devis', updated);
      return updated;
    });
    saveDevisToSupabase(devis);
    showToast(`Devis ${devis.numeroDevis} enregistré avec succès (${formatDH(devis.totalTTC)} TTC).`);
    setShowNewDevisModal(false);
    setEditingDevis(null);
  };

  const handleUpdateStatutDevis = (devisId: string, newStatut: StatutDevis) => {
    setDevisList((prev) => {
      const updated = prev.map((d) => {
        if (d.id === devisId) {
          const u = { ...d, statut: newStatut };
          saveDevisToSupabase(u);
          return u;
        }
        return d;
      });
      saveSharedStorage('gp_shared_devis', updated);
      return updated;
    });
    showToast(`Statut du devis mis à jour : ${newStatut}`);
  };

  const handleDeleteDevis = (devisId: string) => {
    setDevisList((prev) => {
      const updated = prev.filter((d) => d.id !== devisId);
      saveSharedStorage('gp_shared_devis', updated);
      return updated;
    });
    deleteDevisFromSupabase(devisId);
    showToast('Devis supprimé avec succès.');
  };

  const handleConvertDevisEnDossier = (devis: DevisClient) => {
    const seq = Math.floor(1000 + Math.random() * 9000);
    const newDosId = `dos-${Date.now()}`;
    const matchedAssurance = devis.compagnieAssurance
      ? assurances.find((a) => a.nom.toLowerCase().includes((devis.compagnieAssurance || '').toLowerCase()))
      : undefined;

    const newDossier: DossierSinistre = {
      id: newDosId,
      numeroDossier: `DOS-2026-${seq}`,
      typeDossier: devis.typeDemande === 'ASSURANCE' ? 'ASSURANCE' : 'PARTICULIER_COMPTANT',
      dateCreation: new Date().toISOString().split('T')[0],
      client: {
        id: `cli-${Date.now()}`,
        nom: devis.clientNom,
        telephone: devis.clientTelephone,
        cin: devis.clientCin,
        email: devis.clientEmail,
        ville: devis.agenceVille,
      },
      vehicule: {
        id: `veh-${Date.now()}`,
        clientId: `cli-${Date.now()}`,
        immatriculation: devis.vehiculeImmatriculation,
        marque: devis.vehiculeMarque,
        modele: devis.vehiculeModele,
        annee: devis.vehiculeAnnee,
        chassisVin: devis.vehiculeChassisVin,
      },
      assurance: matchedAssurance,
      agenceAssurance: devis.compagnieAssurance ? `${devis.compagnieAssurance} (Agence)` : undefined,
      referenceDossierAzurGlass: devis.typeDemande === 'ASSURANCE' ? `AZUR-${seq}` : undefined,
      dateEnvoiAzurGlass: devis.typeDemande === 'ASSURANCE' ? new Date().toISOString().split('T')[0] : undefined,
      montantTotalTTC: devis.totalTTC,
      montantPriseEnChargeAssurance: devis.typeDemande === 'ASSURANCE' ? devis.totalTTC : 0,
      montantFranchise: 0,
      franchiseOfferte: true,
      franchisePayeeParClient: false,
      tvaExclueParAssurance: 0,
      montantReversementAzurGlass: devis.typeDemande === 'ASSURANCE' ? devis.totalTTC : 0,
      statut: devis.typeDemande === 'ASSURANCE' ? 'ENVOYE_AZUR_GLASS' : 'NOUVEAU',
      photos: {},
      poseur: 'Atelier Pose',
      observations: `Converti depuis le Devis ${devis.numeroDevis}. ${devis.observations || ''}`.trim(),
    };

    // Auto-create Bon de Sortie & Bon de Livraison
    const finalBS: BonSortie = {
      id: `bs-${Date.now()}`,
      numeroBS: `BS-2026-${seq}`,
      dossierId: newDossier.id,
      dateSortie: newDossier.dateCreation,
      poseur: 'Atelier Pose',
      lignes: devis.lignes.map((l, i) => ({
        articleId: `art-dev-${i}-${Date.now()}`,
        reference: l.codeEurocode || 'REF-VIT',
        designation: l.designation,
        quantite: l.quantite,
      })),
      notes: `Affecté suite au Devis ${devis.numeroDevis}`,
    };

    const newBL: BonLivraison = {
      id: `bl-${Date.now()}`,
      numeroBL: `BL-2026-${seq}`,
      dossierId: newDossier.id,
      dateLivraison: newDossier.dateCreation,
      livreurPoseur: 'Atelier Pose',
      receptionnaireNom: devis.clientNom,
      receptionnaireCin: devis.clientCin,
      clientNom: devis.clientNom,
      clientTelephone: devis.clientTelephone,
      clientCin: devis.clientCin,
      vehiculeInfo: `${devis.vehiculeMarque} ${devis.vehiculeModele} (${devis.vehiculeAnnee || new Date().getFullYear()})`.trim(),
      immatriculation: devis.vehiculeImmatriculation,
      isMultiVehicules: false,
      lignes: devis.lignes.map((l) => ({
        designation: l.designation,
        codeEurocode: l.codeEurocode,
        quantite: l.quantite,
      })),
      observations: `Véhicule ${devis.vehiculeMarque} ${devis.vehiculeModele} (${devis.vehiculeImmatriculation}) pris en charge conforme au devis.`,
    };

    // Auto-create Facture
    const isAssuranceDevis = devis.typeDemande === 'ASSURANCE';
    const newFactureNumero = getNextNumeroFacture(isAssuranceDevis ? 'AZUR_GLASS' : 'CLIENT', factures);
    const newFacture: Facture = {
      id: `fac-${Date.now()}`,
      numeroFacture: newFactureNumero,
      dossierId: newDossier.id,
      destinataire: isAssuranceDevis ? 'ASSURANCE' : 'CLIENT',
      dateEmission: newDossier.dateCreation,
      dateEcheance: devis.typeDemande === 'ASSURANCE'
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        : newDossier.dateCreation,
      lignes: devis.lignes.map((l) => ({
        designation: l.designation,
        codeEurocode: l.codeEurocode,
        quantite: l.quantite,
        prixUnitaireHT: l.prixUnitaireHT,
        tauxTva: l.tauxTva,
        totalHT: l.totalHT,
      })),
      totalHT: devis.totalHT,
      totalTVA: devis.totalTVA,
      totalTTC: devis.totalTTC,
      montantRegle: 0,
      statutPaiement: 'EN_ATTENTE',
    };

    const dossierWithDocs: DossierSinistre = {
      ...newDossier,
      bonSortieId: finalBS.id,
      bonLivraisonId: newBL.id,
      factureClientId: devis.typeDemande === 'PARTICULIER_DIRECT' ? newFacture.id : undefined,
      factureAssuranceId: devis.typeDemande === 'ASSURANCE' ? newFacture.id : undefined,
    };

    registerLocalDossierSave(dossierWithDocs);
    setDossiers((prev) => {
      const updated = [dossierWithDocs, ...prev.filter((d) => d.id !== dossierWithDocs.id)];
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    saveDossierToSupabase(dossierWithDocs);

    setBonsSortie((prev) => {
      const updated = [finalBS, ...prev];
      saveSharedStorage('gp_shared_bons_sortie', updated);
      return updated;
    });
    setBonsLivraison((prev) => {
      const updated = [newBL, ...prev];
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });
    saveBonLivraisonToSupabase(newBL);

    setFactures((prev) => {
      const updated = [newFacture, ...prev];
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });
    saveFactureToSupabase(newFacture);

    // Mark devis as converted
    setDevisList((prev) =>
      prev.map((d) =>
        d.id === devis.id
          ? { ...d, statut: 'CONVERTI_DOSSIER', dossierIdGenere: newDosId }
          : d
      )
    );

    setActiveTab('dossiers');
    showToast(`Devis ${devis.numeroDevis} converti avec succès en Dossier ${newDossier.numeroDossier} !`);
  };

  // Helper to open or create a Devis directly from a Dossier
  const handleOpenDevisFromDossier = (dossier: DossierSinistre) => {
    let matchedDevis = devisList.find((d) => d.dossierIdGenere === dossier.id || d.vehiculeImmatriculation === dossier.vehicule.immatriculation);
    if (!matchedDevis) {
      const seq = Math.floor(1000 + Math.random() * 9000);
      const totalHT = +(dossier.montantTotalTTC / 1.20).toFixed(2);
      const totalTVA = +(dossier.montantTotalTTC - totalHT).toFixed(2);
      matchedDevis = {
        id: `dev-dos-${dossier.id}`,
        numeroDevis: `DEV-2026-${seq}`,
        dateDevis: dossier.dateCreation,
        dateValidite: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        agenceVille: dossier.client.ville || 'Marrakech',
        clientNom: dossier.client.nom,
        clientTelephone: dossier.client.telephone,
        clientCin: dossier.client.cin,
        clientEmail: dossier.client.email,
        clientVille: dossier.client.ville,
        vehiculeMarque: dossier.vehicule.marque,
        vehiculeModele: dossier.vehicule.modele,
        vehiculeAnnee: dossier.vehicule.annee,
        vehiculeImmatriculation: dossier.vehicule.immatriculation,
        vehiculeChassisVin: dossier.vehicule.chassisVin,
        typeDemande: dossier.typeDossier === 'ASSURANCE' ? 'ASSURANCE' : 'PARTICULIER_DIRECT',
        compagnieAssurance: dossier.assurance?.nom,
        lignes: [
          {
            designation: `Pare-Brise conforme ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.annee})`,
            quantite: 1,
            prixUnitaireHT: Math.max(0, +(totalHT - 250).toFixed(2)),
            tauxTva: 20,
            totalHT: Math.max(0, +(totalHT - 250).toFixed(2)),
          },
          {
            designation: 'Montage (Main d\'œuvre pose & dépose + Kit colle polyuréthane)',
            quantite: 1,
            prixUnitaireHT: 250,
            tauxTva: 20,
            totalHT: 250,
          },
        ],
        totalHT,
        totalTVA,
        totalTTC: dossier.montantTotalTTC,
        statut: 'ACCEPTE',
        dossierIdGenere: dossier.id,
        observations: `Devis rattaché au dossier ${dossier.numeroDossier}.`,
      };
      setDevisList((prev) => [matchedDevis!, ...prev]);
    }
    setActiveDevisModal(matchedDevis);
  };

  const handleUpdateStatutDossier = (dossierId: string, newStatut: StatutDossier) => {
    setDossiers((prev) => {
      const updated = prev.map((d) => {
        if (d.id === dossierId) {
          const u = { ...d, statut: newStatut };
          registerLocalDossierSave(u);
          saveDossierToSupabase(u);
          return u;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    showToast('Statut du dossier mis à jour.');
  };

  // ----------------------------------------------------
  // GESTION ARCHIVES / CORBEILLE & SÉCURITÉ 30 JOURS
  // ----------------------------------------------------
  const handleArchiveDossier = (dossierId: string, motif?: string) => {
    setDossiers((prev) => {
      const updated = prev.map((d) => {
        if (d.id === dossierId) {
          const u: DossierSinistre = {
            ...d,
            isArchive: true,
            dateArchivage: new Date().toISOString(),
            statutPrecedent: d.statut !== 'ARCHIVE' ? d.statut : 'NOUVEAU',
            statut: 'ARCHIVE',
            motifArchivage: motif || 'Dossier archivé',
          };
          registerLocalDossierSave(u);
          saveDossierToSupabase(u);
          return u;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    showToast('Dossier placé en archive sécurisée (conservé 30 jours avant suppression automatique).');
  };

  const handleRestoreDossier = (dossierId: string) => {
    setDossiers((prev) => {
      const updated = prev.map((d) => {
        if (d.id === dossierId) {
          const u: DossierSinistre = {
            ...d,
            isArchive: false,
            dateArchivage: undefined,
            statut: d.statutPrecedent || 'NOUVEAU',
          };
          registerLocalDossierSave(u);
          saveDossierToSupabase(u);
          return u;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    showToast('Dossier restauré avec succès dans les dossiers actifs.');
  };

  const handleSaveEditedDossier = async (updatedDossier: DossierSinistre) => {
    const previousDossier = dossiers.find((d) => d.id === updatedDossier.id);
    const dateChanged = previousDossier && previousDossier.dateCreation !== updatedDossier.dateCreation;

    registerLocalDossierSave(updatedDossier);
    setDossiers((prev) => {
      const updated = prev.map((d) => (d.id === updatedDossier.id ? updatedDossier : d));
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    await saveDossierToSupabase(updatedDossier);
    registerLocalDossierSave(updatedDossier);

    // Mettre à jour la facture liée si existante
    setFactures((prev) => {
      const updatedFactures = prev.map((f) => {
        if (
          f.dossierId === updatedDossier.id ||
          (updatedDossier.factureAssuranceId && f.id === updatedDossier.factureAssuranceId) ||
          (updatedDossier.factureClientId && f.id === updatedDossier.factureClientId)
        ) {
          const totalHT = +(updatedDossier.montantTotalTTC / 1.20).toFixed(2);
          const totalTVA = +(updatedDossier.montantTotalTTC - totalHT).toFixed(2);
          const uFac: Facture = {
            ...f,
            dateEmission: dateChanged ? updatedDossier.dateCreation : f.dateEmission,
            totalHT,
            totalTVA,
            totalTTC: updatedDossier.montantTotalTTC,
            clientNom: updatedDossier.client.nom,
            clientTelephone: updatedDossier.client.telephone,
            clientCin: updatedDossier.client.cin,
            vehiculeInfo: `${updatedDossier.vehicule.marque} ${updatedDossier.vehicule.modele}`,
            immatriculation: updatedDossier.vehicule.immatriculation,
          };
          saveFactureToSupabase(uFac);
          return uFac;
        }
        return f;
      });
      saveSharedStorage('gp_shared_factures', updatedFactures);
      return updatedFactures;
    });

    // Mettre à jour le bon de livraison lié si existant
    setBonsLivraison((prev) => {
      const updatedBLs = prev.map((b) => {
        if (b.dossierId === updatedDossier.id || (updatedDossier.bonLivraisonId && b.id === updatedDossier.bonLivraisonId)) {
          const uBL: BonLivraison = {
            ...b,
            dateLivraison: dateChanged ? updatedDossier.dateCreation : b.dateLivraison,
            receptionnaireNom: updatedDossier.client.nom,
            receptionnaireCin: updatedDossier.client.cin,
            clientNom: updatedDossier.client.nom,
            clientTelephone: updatedDossier.client.telephone,
            clientCin: updatedDossier.client.cin,
            clientVille: updatedDossier.client.ville,
            vehiculeInfo: `${updatedDossier.vehicule.marque} ${updatedDossier.vehicule.modele} (${updatedDossier.vehicule.annee})`.trim(),
            immatriculation: updatedDossier.vehicule.immatriculation,
            isMultiVehicules: false,
            totalTTC: updatedDossier.montantTotalTTC,
            montantFranchise: updatedDossier.montantFranchise,
            tvaExclue: updatedDossier.tvaExclueParAssurance,
            commission: updatedDossier.commission || 0,
          };
          saveBonLivraisonToSupabase(uBL);
          return uBL;
        }
        return b;
      });
      saveSharedStorage('gp_shared_bons_livraison', updatedBLs);
      return updatedBLs;
    });

    // Mettre à jour la date du bon de sortie lié si la date du dossier a changé
    if (dateChanged) {
      setBonsSortie((prev) => {
        const updatedBSs = prev.map((bs) => {
          if (bs.dossierId === updatedDossier.id || (updatedDossier.bonSortieId && bs.id === updatedDossier.bonSortieId)) {
            return { ...bs, dateSortie: updatedDossier.dateCreation };
          }
          return bs;
        });
        saveSharedStorage('gp_shared_bons_sortie', updatedBSs);
        return updatedBSs;
      });
    }

    setEditingDossier(null);
    showToast(`Dossier ${updatedDossier.numeroDossier} modifié avec succès.`);
  };

  const handleDeleteDossierPermanent = async (dossierId: string) => {
    deletedDossierIdsRef.current.add(dossierId);
    recentlySavedDossiersRef.current.delete(dossierId);
    lastFetchRef.current = Date.now();

    // 1. Suppression du dossier
    setDossiers((prev) => {
      const updated = prev.filter((d) => d.id !== dossierId);
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });

    // 2. Suppression en cascade des factures associées
    const linkedFactures = factures.filter((f) => f.dossierId === dossierId);
    setFactures((prev) => {
      const updated = prev.filter((f) => f.dossierId !== dossierId);
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });

    // 3. Suppression en cascade des bons de livraison associés
    const linkedBLs = bonsLivraison.filter((b) => b.dossierId === dossierId);
    setBonsLivraison((prev) => {
      const updated = prev.filter((b) => b.dossierId !== dossierId);
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });

    await deleteDossierFromSupabase(dossierId);
    for (const fac of linkedFactures) {
      await deleteFactureFromSupabase(fac.id);
    }
    for (const bl of linkedBLs) {
      await deleteBonLivraisonFromSupabase(bl.id);
    }

    showToast('Dossier et documents associés supprimés définitivement.');
  };

  const handleDeleteFacture = async (factureId: string) => {
    setFactures((prev) => {
      const updated = prev.filter((f) => f.id !== factureId);
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });
    await deleteFactureFromSupabase(factureId);
    showToast('Facture supprimée définitivement.');
  };

  const handleDeleteCommande = async (commandeId: string) => {
    // 1. Suppression optimiste locale immédiate
    setCommandesFournisseurs((prev) => {
      const updated = prev.filter((c) => c.id !== commandeId);
      saveSharedStorage('gp_shared_commandes', updated);
      return updated;
    });

    // 2. Suppression définitive dans Supabase Cloud
    await deleteCommandeFournisseurFromSupabase(commandeId);

    // 3. Re-filtrage de sécurité pour garantir la cohérence
    setCommandesFournisseurs((prev) => {
      const updated = prev.filter((c) => c.id !== commandeId);
      saveSharedStorage('gp_shared_commandes', updated);
      return updated;
    });

    showToast('Bon de commande supprimé définitivement.');
  };

  const handleCreateDirectFacture = async (newFac: Facture) => {
    lastFetchRef.current = Date.now();
    setFactures((prev) => {
      const updated = [newFac, ...prev.filter((f) => f.id !== newFac.id)];
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });
    await saveFactureToSupabase(newFac);
    lastFetchRef.current = Date.now();
    setFactures((prev) => {
      const exists = prev.some((f) => f.id === newFac.id);
      const updated = exists ? prev : [newFac, ...prev];
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });
    setShowNewDirectFactureModal(false);
    setActiveFactureModal({ facture: newFac, dossier: null });
    showToast(`Facture directe ${newFac.numeroFacture} créée et enregistrée avec succès.`);
  };

  const handlePurgeExpiredDossiers = async () => {
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const expired = dossiers.filter(
      (d) => (d.isArchive || d.statut === 'ARCHIVE') && d.dateArchivage && (now - new Date(d.dateArchivage).getTime() >= thirtyDaysMs)
    );

    if (expired.length === 0) {
      showToast("Aucun dossier archivé n'a atteint les 30 jours de rétention.");
      return;
    }

    const expiredIds = expired.map((d) => d.id);
    expiredIds.forEach((id) => {
      deletedDossierIdsRef.current.add(id);
      recentlySavedDossiersRef.current.delete(id);
    });
    setDossiers((prev) => {
      const updated = prev.filter((d) => !expiredIds.includes(d.id));
      saveSharedStorage('gp_shared_dossiers', updated);
      return updated;
    });
    for (const id of expiredIds) {
      await deleteDossierFromSupabase(id);
    }
    showToast(`Suppression automatique : ${expired.length} dossier(s) archivés de plus de 30 jours ont été purgés.`);
  };

  const handleOpenTransmettreAzurGlass = (dossier: DossierSinistre) => {
    setActiveTransmettreAzurGlassDossier(dossier);
  };

  const handleSendCompleteAzurGlass = (
    dossierId: string,
    transmissionData: {
      destinataire: string;
      cc?: string;
      objet: string;
      message: string;
      dateEnvoi: string;
    }
  ) => {
    setDossiers((prev) => {
      const updatedList = prev.map((d) => {
        if (d.id === dossierId) {
          const updated = {
            ...d,
            statut: 'ENVOYE_AZUR_GLASS' as StatutDossier,
            dateEnvoiAzurGlass: transmissionData.dateEnvoi,
          };
          registerLocalDossierSave(updated);
          saveDossierToSupabase(updated);
          return updated;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updatedList);
      return updatedList;
    });
    setActiveTransmettreAzurGlassDossier(null);
    showToast(`Dossier complet transmis avec succès par email à AZUR GLASS (${transmissionData.destinataire}) !`);
  };

  const handleAddDocumentToDossier = (dossierId: string, doc: DocumentAttache) => {
    setDossiers((prev) => {
      const updatedList = prev.map((d) => {
        if (d.id === dossierId) {
          const currentDocs = d.documents || [];
          const updated = {
            ...d,
            documents: [doc, ...currentDocs],
          };
          registerLocalDossierSave(updated);
          saveDossierToSupabase(updated);
          return updated;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updatedList);
      return updatedList;
    });
    showToast(`Document "${doc.nom}" optimisé et attaché au dossier.`);
  };

  const handleAddPhotosToDossier = (dossierId: string, newPhotoUrls: string[]) => {
    if (!newPhotoUrls || newPhotoUrls.length === 0) return;
    setDossiers((prev) => {
      const updatedList = prev.map((d) => {
        if (d.id === dossierId) {
          const existingGalerie = d.photos?.galerieUrls || [
            d.photos?.avantSinistreUrl,
            d.photos?.apresPoseUrl,
            d.photos?.carteGriseUrl,
            d.photos?.attestationAssuranceUrl,
            d.photos?.declarationRectoUrl,
            d.photos?.declarationVersoUrl,
            d.photos?.vignetteUrl,
            d.photos?.autreUrl,
          ].filter(Boolean) as string[];
          const mergedGalerie = [...existingGalerie, ...newPhotoUrls];
          const updated: DossierSinistre = {
            ...d,
            photos: {
              galerieUrls: mergedGalerie,
            },
          };
          registerLocalDossierSave(updated);
          saveDossierToSupabase(updated);
          return updated;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updatedList);
      return updatedList;
    });
    showToast(`${newPhotoUrls.length} photo(s) optimisée(s) ajoutée(s) au dossier.`);
  };

  const handleDeletePhotoFromDossier = (dossierId: string, photoIndexOrUrl: number | string) => {
    let photoUrlToDelete: string | null = null;

    setDossiers((prev) => {
      const updatedList = prev.map((d) => {
        if (d.id === dossierId) {
          const photosObj = (d.photos || {}) as Record<string, any>;
          const existingGalerie: string[] = Array.isArray(photosObj.galerieUrls) && photosObj.galerieUrls.length > 0
            ? photosObj.galerieUrls.filter((u: any): u is string => typeof u === 'string' && Boolean(u))
            : [
                photosObj.avantSinistreUrl,
                photosObj.apresPoseUrl,
                photosObj.carteGriseUrl,
                photosObj.vinChassisUrl,
                photosObj.compteurKmUrl,
                photosObj.permisUrl,
                photosObj.angle360Url,
                photosObj.autreUrl,
              ].filter((url): url is string => typeof url === 'string' && Boolean(url));

          if (typeof photoIndexOrUrl === 'number') {
            photoUrlToDelete = existingGalerie[photoIndexOrUrl] || null;
          } else {
            photoUrlToDelete = photoIndexOrUrl;
          }

          const updatedGalerie = existingGalerie.filter((u, idx) => {
            if (typeof photoIndexOrUrl === 'number') {
              return idx !== photoIndexOrUrl;
            }
            return u !== photoIndexOrUrl;
          });

          const updatedPhotos: Record<string, any> = {
            galerieUrls: updatedGalerie,
          };
          for (const [key, val] of Object.entries(photosObj)) {
            if (key !== 'galerieUrls') {
              if (val === photoUrlToDelete) {
                updatedPhotos[key] = undefined;
              } else {
                updatedPhotos[key] = val;
              }
            }
          }

          const updated: DossierSinistre = {
            ...d,
            photos: updatedPhotos,
          };

          registerLocalDossierSave(updated);
          saveDossierToSupabase(updated);
          return updated;
        }
        return d;
      });

      saveSharedStorage('gp_shared_dossiers', updatedList);
      return updatedList;
    });

    if (photoUrlToDelete) {
      deleteFileFromSupabase(photoUrlToDelete);
    }
    showToast('Photo supprimée du dossier avec succès.');
  };

  const handleDeleteDocumentFromDossier = (dossierId: string, documentId: string) => {
    setDossiers((prev) => {
      const updatedList = prev.map((d) => {
        if (d.id === dossierId) {
          const updatedDocs = (d.documents || []).filter((doc) => doc.id !== documentId);
          const updated: DossierSinistre = {
            ...d,
            documents: updatedDocs,
          };
          registerLocalDossierSave(updated);
          saveDossierToSupabase(updated);
          return updated;
        }
        return d;
      });
      saveSharedStorage('gp_shared_dossiers', updatedList);
      return updatedList;
    });
    showToast('Document supprimé du dossier avec succès.');
  };

  const handleAddRecette = (newRecette: ReglementRecette) => {
    setRecettes([newRecette, ...recettes]);
    showToast(`Règlement ${newRecette.numeroRecu} enregistré avec succès.`);
  };

  const handleUpdateStatutRecette = (recetteId: string, statut: StatutEncaissement) => {
    setRecettes((prev) =>
      prev.map((r) =>
        r.id === recetteId
          ? {
              ...r,
              statut,
              dateEncaissementEffectif: statut === 'ENCAISSE' ? new Date().toISOString().split('T')[0] : r.dateEncaissementEffectif,
            }
          : r
      )
    );
    showToast('Statut d\'encaissement mis à jour.');
  };

  const handleMarquerFacturePayee = (factureId: string) => {
    const fac = factures.find((f) => f.id === factureId);
    const dateNow = new Date().toISOString().split('T')[0];
    setFactures((prev) => {
      const updated = prev.map((f) => {
        if (f.id === factureId) {
          const updatedFac: Facture = {
            ...f,
            statutPaiement: 'REGLE',
            montantRegle: f.totalTTC,
            datePaiement: dateNow,
            referencePaiement: 'Virement Assurance Validé',
          };
          saveFactureToSupabase(updatedFac);
          return updatedFac;
        }
        return f;
      });
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });

    // Also automatically create a Recette entry for this settled invoice
    if (fac) {
      const matchedDossier = dossiers.find((d) => d.id === fac.dossierId);
      const newRec: ReglementRecette = {
        id: `rec-${Date.now()}`,
        numeroRecu: `REC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        dossierId: fac.dossierId,
        factureId: fac.id,
        payeurNom: fac.destinataire === 'ASSURANCE' ? (matchedDossier?.assurance?.nom || 'Assurance') : (matchedDossier?.client.nom || 'Client'),
        sourceType: fac.destinataire === 'ASSURANCE' ? 'ASSURANCE' : 'CLIENT',
        modePaiement: 'VIREMENT',
        montant: fac.totalTTC,
        datePaiement: new Date().toISOString().split('T')[0],
        referenceDocument: `VIR-FAC-${fac.numeroFacture}`,
        banque: 'Attijariwafa Bank',
        statut: 'ENCAISSE',
        dateEncaissementEffectif: new Date().toISOString().split('T')[0],
        notes: `Règlement facture ${fac.numeroFacture}`,
      };
      setRecettes((prev) => [newRec, ...prev]);
    }

    showToast('Facture marquée comme réglée et recette enregistrée.');
  };

  // Helper to open Facture modal from dossier
  const handleOpenFactureFromDossier = (dossier: DossierSinistre) => {
    let matchedFacture = factures.find(
      (f) =>
        f.dossierId === dossier.id ||
        (dossier.factureAssuranceId && f.id === dossier.factureAssuranceId) ||
        (dossier.factureClientId && f.id === dossier.factureClientId)
    );
    if (!matchedFacture) {
      const isAssurance = dossier.typeDossier === 'ASSURANCE';
      const matchedBL = bonsLivraison.find((b) => b.dossierId === dossier.id || (dossier.bonLivraisonId && b.id === dossier.bonLivraisonId));
      const newFactureNumero = getNextNumeroFacture(isAssurance ? 'AZUR_GLASS' : 'CLIENT', factures);
      const blHasPricedLignes = Boolean(
        matchedBL &&
        matchedBL.lignes &&
        matchedBL.lignes.length > 0 &&
        matchedBL.lignes.some((l) => Number(l.totalTTC || l.prixUnitaireTTC || l.totalHT || l.prixUnitaireHT || 0) > 0)
      );
      const baseFactureTotalHT = +(dossier.montantTotalTTC / 1.2).toFixed(2);
      const factureLignes: LigneFacture[] = blHasPricedLignes
        ? matchedBL!.lignes
            .filter((l) => !l.designation.toLowerCase().includes('commission'))
            .map((l) => {
            const qte = Number(l.quantite) || 1;
            const puHT = Number(l.prixUnitaireHT) > 0
              ? Number(l.prixUnitaireHT)
              : +((Number(l.prixUnitaireTTC) || (Number(l.totalTTC) ? Number(l.totalTTC) / qte : 0)) / 1.20).toFixed(2);
            const totHT = Number(l.totalHT) > 0
              ? Number(l.totalHT)
              : +(puHT * qte).toFixed(2);
            return {
              designation: l.designation,
              codeEurocode: l.codeEurocode,
              quantite: qte,
              prixUnitaireHT: puHT,
              tauxTva: 20,
              totalHT: totHT,
            };
          })
        : [
            {
              designation: `Pare-Brise conforme ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.annee})`,
              quantite: 1,
              prixUnitaireHT: +(baseFactureTotalHT - 250).toFixed(2),
              tauxTva: 20,
              totalHT: +(baseFactureTotalHT - 250).toFixed(2),
            },
            {
              designation: 'Montage (Main d\'œuvre pose & dépose + Kit colle polyuréthane)',
              quantite: 1,
              prixUnitaireHT: 250,
              tauxTva: 20,
              totalHT: 250,
            },
          ];
      const totalHT = +factureLignes.reduce((acc, l) => acc + (Number(l.totalHT) || 0), 0).toFixed(2);
      const effectiveTTC = blHasPricedLignes
        ? +(totalHT * 1.2).toFixed(2)
        : dossier.montantTotalTTC;
      const totalTVA = +(effectiveTTC - totalHT).toFixed(2);

      matchedFacture = {
        id: `fac-${Date.now()}`,
        numeroFacture: newFactureNumero,
        dossierId: dossier.id,
        destinataire: isAssurance ? 'AZUR_GLASS' : 'CLIENT',
        dateEmission: dossier.dateCreation,
        dateEcheance: isAssurance 
          ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
          : dossier.dateCreation,
        lignes: factureLignes,
        totalHT,
        totalTVA,
        totalTTC: effectiveTTC,
        montantRegle: 0,
        statutPaiement: 'EN_ATTENTE',
        clientNom: dossier.client.nom,
        clientTelephone: dossier.client.telephone,
        clientCin: dossier.client.cin,
        vehiculeInfo: `${dossier.vehicule.marque} ${dossier.vehicule.modele}`,
        immatriculation: dossier.vehicule.immatriculation,
      };
      const updatedFactures = [matchedFacture, ...factures];
      setFactures(updatedFactures);
      saveSharedStorage('gp_shared_factures', updatedFactures);
      saveFactureToSupabase(matchedFacture);
    }
    setActiveFactureModal({ facture: matchedFacture, dossier });
  };

  // Helper to open Bon Sortie modal from dossier
  const handleOpenBonSortieFromDossier = (dossier: DossierSinistre) => {
    let matchedBS = bonsSortie.find((b) => b.dossierId === dossier.id);
    if (!matchedBS) {
      const seq = Math.floor(1000 + Math.random() * 9000);
      const matchedArt = stock.find((s) => s.designation.toLowerCase().includes(dossier.vehicule.marque.toLowerCase())) || stock[0];
      matchedBS = {
        id: `bs-${Date.now()}`,
        numeroBS: `BS-2026-${seq}`,
        dossierId: dossier.id,
        dateSortie: dossier.dateCreation,
        poseur: dossier.poseur || 'Poseur Atelier',
        lignes: [
          {
            articleId: matchedArt?.id || `art-auto-${dossier.id}`,
            reference: matchedArt?.reference || `PB-${(dossier.vehicule.marque || 'VEH').slice(0, 3).toUpperCase()}`,
            designation: `Pare-Brise conforme ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.annee})`,
            quantite: 1,
            rayon: matchedArt?.rayon || matchedArt?.emplacement || 'A6',
          },
          {
            articleId: 'art-6',
            reference: 'COLLE-SIKA-DRIVE',
            designation: 'Cartouche Mastic Polyuréthane SikaTack Drive (300ml)',
            quantite: 1,
            rayon: 'ACC-01',
          },
        ],
        notes: `Affecté au véhicule ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.immatriculation})`,
      };
      setBonsSortie((prev) => [matchedBS!, ...prev]);
    }
    setActiveBonSortieModal({ bonSortie: matchedBS, dossier });
  };

  // Helper to open Bon Livraison modal from dossier
  const handleOpenBonLivraisonFromDossier = (dossier: DossierSinistre) => {
    let matchedBL = bonsLivraison.find((b) => b.dossierId === dossier.id || (dossier.bonLivraisonId && b.id === dossier.bonLivraisonId));
    const matchedFacture = factures.find((f) => f.dossierId === dossier.id);
    const vehInfo = `${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.annee})`.trim();

    if (!matchedBL) {
      const seq = Math.floor(1000 + Math.random() * 9000);
      const newLignes: BonLivraisonLigne[] = matchedFacture && matchedFacture.lignes.length > 0
        ? matchedFacture.lignes.map((l) => ({
            designation: l.designation,
            codeEurocode: l.codeEurocode,
            quantite: l.quantite,
            prixUnitaireHT: l.prixUnitaireHT,
            prixUnitaireTTC: +(l.prixUnitaireHT * 1.20).toFixed(2),
            totalHT: l.totalHT,
            totalTTC: +(l.totalHT * 1.20).toFixed(2),
          }))
        : [
            {
              designation: `Pare-Brise conforme ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.annee})`,
              quantite: 1,
              prixUnitaireTTC: Math.max(0, dossier.montantTotalTTC - 300),
              totalTTC: Math.max(0, dossier.montantTotalTTC - 300),
            },
            {
              designation: 'Montage (Main d\'œuvre pose & dépose + Kit colle polyuréthane)',
              quantite: 1,
              prixUnitaireTTC: 300,
              totalTTC: 300,
            },
          ];

      if (dossier.commission && dossier.commission > 0) {
        newLignes.push({
          designation: 'Commission',
          codeEurocode: 'COMMISSION',
          quantite: 1,
          prixUnitaireHT: +(dossier.commission / 1.20).toFixed(2),
          prixUnitaireTTC: Number(dossier.commission),
          totalHT: +(dossier.commission / 1.20).toFixed(2),
          totalTTC: Number(dossier.commission),
        });
      }

      matchedBL = {
        id: `bl-${Date.now()}`,
        numeroBL: `BL-2026-${seq}`,
        dossierId: dossier.id,
        dateLivraison: dossier.dateCreation,
        livreurPoseur: dossier.poseur || 'Karim Bennani (Chef d\'atelier)',
        receptionnaireNom: dossier.client.nom,
        receptionnaireCin: dossier.client.cin,
        clientNom: dossier.client.nom,
        clientTelephone: dossier.client.telephone,
        clientCin: dossier.client.cin,
        clientVille: dossier.client.ville,
        vehiculeInfo: vehInfo,
        immatriculation: dossier.vehicule.immatriculation,
        isMultiVehicules: false,
        lignes: newLignes,
        totalHT: matchedFacture?.totalHT,
        totalTTC: matchedFacture?.totalTTC || dossier.montantTotalTTC,
        montantFranchise: dossier.montantFranchise,
        tvaExclue: dossier.tvaExclueParAssurance,
        commission: dossier.commission || 0,
        observations: `Véhicule ${dossier.vehicule.marque} ${dossier.vehicule.modele} (${dossier.vehicule.immatriculation}) remis au client en parfait état de conformité.`,
      };
      setBonsLivraison((prev) => {
        const updated = [matchedBL!, ...prev];
        saveSharedStorage('gp_shared_bons_livraison', updated);
        return updated;
      });
      saveBonLivraisonToSupabase(matchedBL!);
    } else if (!matchedBL.immatriculation || !matchedBL.vehiculeInfo) {
      matchedBL = {
        ...matchedBL,
        immatriculation: matchedBL.immatriculation || dossier.vehicule.immatriculation,
        vehiculeInfo: matchedBL.vehiculeInfo || vehInfo,
        clientNom: matchedBL.clientNom || dossier.client.nom,
        clientTelephone: matchedBL.clientTelephone || dossier.client.telephone,
        clientCin: matchedBL.clientCin || dossier.client.cin,
        clientVille: matchedBL.clientVille || dossier.client.ville,
        isMultiVehicules: false,
      };
      setBonsLivraison((prev) => {
        const updated = prev.map((b) => (b.id === matchedBL!.id ? matchedBL! : b));
        saveSharedStorage('gp_shared_bons_livraison', updated);
        return updated;
      });
      saveBonLivraisonToSupabase(matchedBL);
    }
    setActiveBonLivraisonModal({ bonLivraison: matchedBL, dossier, facture: matchedFacture });
  };

  const handleCreateBonLivraison = (newBL: BonLivraison) => {
    // 1. Add to bonsLivraison & shared storage
    setBonsLivraison((prev) => {
      const updated = [newBL, ...prev];
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });
    // 2. Persist to Supabase
    saveBonLivraisonToSupabase(newBL);

    // 3. Deduct stock articles if any article was selected from inventory
    const articlesWithIds = newBL.lignes.filter((l) => l.articleId);
    if (articlesWithIds.length > 0) {
      setStock((prev) => {
        const updatedStock = prev.map((art) => {
          const match = articlesWithIds.find((l) => l.articleId === art.id);
          if (match) {
            const updated = {
              ...art,
              quantiteEnStock: Math.max(0, art.quantiteEnStock - match.quantite),
            };
            saveStockArticleToSupabase(updated);
            return updated;
          }
          return art;
        });
        saveSharedStorage('gp_shared_stock', updatedStock);
        return updatedStock;
      });
    }

    setShowNewBonLivraisonModal(false);
    showToast(`Bon de Livraison ${newBL.numeroBL} créé avec succès !`);
    setActiveBonLivraisonModal({ bonLivraison: newBL });
  };

  const handleDeleteBonLivraison = (blId: string) => {
    setBonsLivraison((prev) => {
      const updated = prev.filter((b) => b.id !== blId);
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });
    deleteBonLivraisonFromSupabase(blId);
    showToast('Bon de livraison supprimé avec succès.');
  };

  const handleUpdateBonLivraisonObservations = (newObservations: string) => {
    if (!activeBonLivraisonModal) return;
    const blId = activeBonLivraisonModal.bonLivraison.id;
    const updatedBL = { ...activeBonLivraisonModal.bonLivraison, observations: newObservations };
    setBonsLivraison((prev) => {
      const updated = prev.map((b) => (b.id === blId ? updatedBL : b));
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });
    saveBonLivraisonToSupabase(updatedBL);
    setActiveBonLivraisonModal((prev) =>
      prev ? { ...prev, bonLivraison: updatedBL } : null
    );
  };

  const handleUpdateBonLivraison = async (updatedBL: BonLivraison) => {
    // 1. Mettre à jour l'état local des bons de livraison
    setBonsLivraison((prev) => {
      const updated = prev.map((b) => (b.id === updatedBL.id ? updatedBL : b));
      saveSharedStorage('gp_shared_bons_livraison', updated);
      return updated;
    });

    // 2. Mettre à jour la modal active si ouverte
    setActiveBonLivraisonModal((prev) =>
      prev ? { ...prev, bonLivraison: updatedBL } : null
    );

    // 3. Mettre à jour le dossier et la facture rattachés si présents (cohérence BL -> Dossier & Facture)
    if (updatedBL.dossierId) {
      const blTotalTTC = Number(updatedBL.totalTTC) || 0;
      setDossiers((prev) => {
        const updated = prev.map((d) => {
          if (d.id === updatedBL.dossierId) {
            const newTotalTTC = blTotalTTC > 0 ? blTotalTTC : d.montantTotalTTC;
            const uDossier: DossierSinistre = {
              ...d,
              bonLivraisonId: updatedBL.id,
              montantTotalTTC: newTotalTTC,
              montantPriseEnChargeAssurance: d.typeDossier === 'ASSURANCE' ? newTotalTTC : d.montantPriseEnChargeAssurance,
              ...(updatedBL.commission !== undefined ? { commission: Number(updatedBL.commission) || 0 } : {}),
            };
            registerLocalDossierSave(uDossier);
            saveDossierToSupabase(uDossier);
            return uDossier;
          }
          return d;
        });
        saveSharedStorage('gp_shared_dossiers', updated);
        return updated;
      });

      if (updatedBL.lignes && updatedBL.lignes.length > 0 && blTotalTTC > 0) {
        const nonCommBLLignes = updatedBL.lignes.filter(
          (l) => !l.designation.toLowerCase().includes('commission')
        );
        const nonCommTotalTTC = +nonCommBLLignes.reduce((acc, l) => {
          const qte = Number(l.quantite) || 1;
          const lineTTC = Number(l.totalTTC) || (Number(l.prixUnitaireTTC) ? Number(l.prixUnitaireTTC) * qte : Number(l.totalHT || 0) * 1.20);
          return acc + lineTTC;
        }, 0).toFixed(2);

        if (nonCommBLLignes.length > 0 && nonCommTotalTTC > 0) {
          setFactures((prev) => {
            const updatedFacs = prev.map((f) => {
              if (f.dossierId === updatedBL.dossierId) {
                const newLignes: LigneFacture[] = nonCommBLLignes.map((l) => {
                  const qte = Number(l.quantite) || 1;
                  const puHT = Number(l.prixUnitaireHT) > 0
                    ? Number(l.prixUnitaireHT)
                    : +((Number(l.prixUnitaireTTC) || (Number(l.totalTTC) ? Number(l.totalTTC) / qte : 0)) / 1.20).toFixed(2);
                  const totHT = Number(l.totalHT) > 0
                    ? Number(l.totalHT)
                    : +(puHT * qte).toFixed(2);
                  return {
                    designation: l.designation,
                    codeEurocode: l.codeEurocode,
                    quantite: qte,
                    prixUnitaireHT: puHT,
                    tauxTva: 20,
                    totalHT: totHT,
                  };
                });
                const totalHT = +(nonCommTotalTTC / 1.20).toFixed(2);
                const totalTVA = +(nonCommTotalTTC - totalHT).toFixed(2);
                const uFac: Facture = {
                  ...f,
                  lignes: newLignes,
                  totalHT,
                  totalTVA,
                  totalTTC: nonCommTotalTTC,
                };
                saveFactureToSupabase(uFac);
                return uFac;
              }
              return f;
            });
            saveSharedStorage('gp_shared_factures', updatedFacs);
            return updatedFacs;
          });
        }
      }
    }

    // 4. Sauvegarder dans Supabase Cloud
    await saveBonLivraisonToSupabase(updatedBL);
    showToast(`Bon de Livraison ${updatedBL.numeroBL} modifié et enregistré avec succès !`);
  };

  const handleUpdateFactureObservations = (newObservations: string) => {
    if (!activeFactureModal) return;
    const facId = activeFactureModal.facture.id;
    const updatedFac = { ...activeFactureModal.facture, observations: newObservations };
    setFactures((prev) => {
      const updated = prev.map((f) => (f.id === facId ? updatedFac : f));
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });
    saveFactureToSupabase(updatedFac);
    setActiveFactureModal((prev) =>
      prev ? { ...prev, facture: updatedFac } : null
    );
  };

  const handleUpdateNumeroFacture = (factureId: string, newNumero: string) => {
    const cleanNum = newNumero.trim().toUpperCase();
    if (!cleanNum) return;

    setFactures((prev) => {
      const updated = prev.map((f) => {
        if (f.id === factureId) {
          const updatedFac = { ...f, numeroFacture: cleanNum };
          saveFactureToSupabase(updatedFac);
          return updatedFac;
        }
        return f;
      });
      saveSharedStorage('gp_shared_factures', updated);
      return updated;
    });

    setActiveFactureModal((prev) => {
      if (!prev || prev.facture.id !== factureId) return prev;
      return {
        ...prev,
        facture: { ...prev.facture, numeroFacture: cleanNum },
      };
    });

    showToast(`Numéro de facture modifié : ${cleanNum}`);
  };

  const handleRestoreDatasets = async (
    restoredData: SystemBackupData['data'],
    mode: 'MERGE' | 'REPLACE'
  ) => {
    lastFetchRef.current = Date.now();

    if (mode === 'REPLACE') {
      // 1. Dossiers
      setDossiers(restoredData.dossiers);
      saveSharedStorage('gp_shared_dossiers', restoredData.dossiers);
      restoredData.dossiers.forEach((d) => registerLocalDossierSave(d));

      // 2. Stock
      setStock(restoredData.stock);
      saveSharedStorage('gp_shared_stock', restoredData.stock);

      // 3. Factures
      setFactures(restoredData.factures);
      saveSharedStorage('gp_shared_factures', restoredData.factures);

      // 4. Bons de sortie
      setBonsSortie(restoredData.bonsSortie);
      saveSharedStorage('gp_shared_bons_sortie', restoredData.bonsSortie);

      // 5. Bons de livraison
      setBonsLivraison(restoredData.bonsLivraison);
      saveSharedStorage('gp_shared_bons_livraison', restoredData.bonsLivraison);

      // 6. Recettes
      setRecettes(restoredData.recettes);
      saveSharedStorage('gp_shared_recettes', restoredData.recettes);

      // 7. Devis
      setDevisList(restoredData.devis);
      saveSharedStorage('gp_shared_devis', restoredData.devis);

      // 8. Fournisseurs & Commandes
      setFournisseurs(restoredData.fournisseurs);
      saveSharedStorage('gp_shared_fournisseurs', restoredData.fournisseurs);
      setCommandesFournisseurs(restoredData.commandesFournisseurs);
      saveSharedStorage('gp_shared_commandes', restoredData.commandesFournisseurs);

      // 9. Partenaires & Assurances
      setPartenaires(restoredData.partenaires);
      saveSharedStorage('gp_shared_partenaires', restoredData.partenaires);
      if (restoredData.assurances && restoredData.assurances.length > 0) {
        setAssurances(restoredData.assurances);
        saveSharedStorage('gp_shared_assurances', restoredData.assurances);
      }
    } else {
      // MERGE MODE (Conserve l'existant et met à jour/ajoute les éléments du backup)
      // 1. Dossiers
      setDossiers((prev) => {
        const map = new Map(prev.map((d) => [d.id, d]));
        restoredData.dossiers.forEach((d) => map.set(d.id, d));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_dossiers', merged);
        merged.forEach((d) => registerLocalDossierSave(d));
        return merged;
      });

      // 2. Stock
      setStock((prev) => {
        const map = new Map(prev.map((a) => [a.id, a]));
        restoredData.stock.forEach((a) => map.set(a.id, a));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_stock', merged);
        return merged;
      });

      // 3. Factures
      setFactures((prev) => {
        const map = new Map(prev.map((f) => [f.id, f]));
        restoredData.factures.forEach((f) => map.set(f.id, f));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_factures', merged);
        return merged;
      });

      // 4. Bons de sortie
      setBonsSortie((prev) => {
        const map = new Map(prev.map((b) => [b.id, b]));
        restoredData.bonsSortie.forEach((b) => map.set(b.id, b));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_bons_sortie', merged);
        return merged;
      });

      // 5. Bons de livraison
      setBonsLivraison((prev) => {
        const map = new Map(prev.map((b) => [b.id, b]));
        restoredData.bonsLivraison.forEach((b) => map.set(b.id, b));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_bons_livraison', merged);
        return merged;
      });

      // 6. Recettes
      setRecettes((prev) => {
        const map = new Map(prev.map((r) => [r.id, r]));
        restoredData.recettes.forEach((r) => map.set(r.id, r));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_recettes', merged);
        return merged;
      });

      // 7. Devis
      setDevisList((prev) => {
        const map = new Map(prev.map((d) => [d.id, d]));
        restoredData.devis.forEach((d) => map.set(d.id, d));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_devis', merged);
        return merged;
      });

      // 8. Fournisseurs & Commandes
      setFournisseurs((prev) => {
        const map = new Map(prev.map((f) => [f.id, f]));
        restoredData.fournisseurs.forEach((f) => map.set(f.id, f));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_fournisseurs', merged);
        return merged;
      });

      setCommandesFournisseurs((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        restoredData.commandesFournisseurs.forEach((c) => map.set(c.id, c));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_commandes', merged);
        return merged;
      });

      // 9. Partenaires & Assurances
      setPartenaires((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]));
        restoredData.partenaires.forEach((p) => map.set(p.id, p));
        const merged = Array.from(map.values());
        saveSharedStorage('gp_shared_partenaires', merged);
        return merged;
      });

      if (restoredData.assurances && restoredData.assurances.length > 0) {
        setAssurances((prev) => {
          const map = new Map(prev.map((a) => [a.id, a]));
          restoredData.assurances.forEach((a) => map.set(a.id, a));
          const merged = Array.from(map.values());
          saveSharedStorage('gp_shared_assurances', merged);
          return merged;
        });
      }
    }
  };

  const stockCritiqueCount = stock.filter((a) => a.quantiteEnStock <= a.stockMinimumAlerte).length;

  // Écran d'attente lors du chargement de la session
  if (!authLoaded) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white gap-3">
        <ShieldCheck className="w-12 h-12 text-sky-400 animate-pulse" />
        <p className="text-sm font-bold text-slate-400">Chargement de Global Pare-Brise...</p>
      </div>
    );
  }

  // Écran de Connexion si aucune session active
  if (!currentUser) {
    return <LoginView onLogin={handleLogin} />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl text-xs font-semibold flex items-center gap-3 border border-slate-700 animate-in slide-in-from-top duration-300">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Desktop Sidebar */}
      <div className="hidden md:block no-print">
        <Navigation
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenNewDossier={() => setShowNewDossierModal(true)}
          onOpenBackup={() => setShowBackupModal(true)}
          dossiersCount={dossiers.length}
          stockAlerteCount={stockCritiqueCount}
          devisCount={devisList.length}
          userSession={currentUser}
          onLogout={handleLogout}
        />
      </div>

      {/* Mobile Header Bar */}
      <div className="md:hidden no-print fixed top-0 inset-x-0 bg-slate-900 text-white z-40 px-4 py-3 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-sky-400" />
          <span className="font-black text-sm uppercase">GLOBAL PARE-BRISE</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-800 text-[10px] font-bold">
            {currentUser?.role === 'SUPERADMIN' ? (
              <span className="text-amber-300">👑 Admin</span>
            ) : (
              <span className="text-sky-300">👩‍💼 Assistante</span>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
            title="Déconnexion"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm no-print">
          <div className="w-72 bg-slate-900 h-full p-4 flex flex-col justify-between">
            <Navigation
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setIsMobileMenuOpen(false);
              }}
              onOpenNewDossier={() => {
                setShowNewDossierModal(true);
                setIsMobileMenuOpen(false);
              }}
              onOpenBackup={() => {
                setShowBackupModal(true);
                setIsMobileMenuOpen(false);
              }}
              dossiersCount={dossiers.length}
              stockAlerteCount={stockCritiqueCount}
              devisCount={devisList.length}
              userSession={currentUser}
              onLogout={() => {
                setIsMobileMenuOpen(false);
                handleLogout();
              }}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 md:p-8 pt-16 md:pt-8 max-w-7xl mx-auto overflow-y-auto print:hidden">
        {activeTab === 'dashboard' && (
          <DashboardView
            dossiers={dossiers}
            stock={stock}
            factures={factures}
            userRole={currentUser?.role}
            onOpenNewDossier={() => setShowNewDossierModal(true)}
            onSelectDossier={(d) => {
              setActiveTab('dossiers');
            }}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'devis' && (
          <DevisView
            devisList={devisList}
            stockArticles={stock}
            assurances={assurances}
            onOpenNewDevis={() => {
              setEditingDevis(null);
              setShowNewDevisModal(true);
            }}
            onOpenEditDevis={(devis) => {
              setEditingDevis(devis);
              setShowNewDevisModal(true);
            }}
            onOpenViewDevis={(devis) => setActiveDevisModal(devis)}
            onUpdateStatutDevis={handleUpdateStatutDevis}
            onDeleteDevis={handleDeleteDevis}
            onConvertDevisEnDossier={handleConvertDevisEnDossier}
          />
        )}

        {activeTab === 'dossiers' && (
          <DossiersView
            dossiers={dossiers}
            onOpenNewDossier={() => setShowNewDossierModal(true)}
            onOpenQuittance={(d) => setActiveQuittanceDossier(d)}
            onOpenFacture={handleOpenFactureFromDossier}
            onOpenBonSortie={handleOpenBonSortieFromDossier}
            onOpenBonLivraison={handleOpenBonLivraisonFromDossier}
            onOpenDevis={handleOpenDevisFromDossier}
            onOpenDeclarationBrisGlace={(d) => setActiveDeclarationBrisGlaceDossier(d)}
            onOpenTransmettreAzurGlass={handleOpenTransmettreAzurGlass}
            onAddDocumentToDossier={handleAddDocumentToDossier}
            onDeleteDocumentFromDossier={handleDeleteDocumentFromDossier}
            onAddPhotosToDossier={handleAddPhotosToDossier}
            onDeletePhotoFromDossier={handleDeletePhotoFromDossier}
            onUpdateStatut={handleUpdateStatutDossier}
            onOpenEncaisserModal={handleOpenEncaisserModalFromDossier}
            onArchiveDossier={handleArchiveDossier}
            onRestoreDossier={handleRestoreDossier}
            onDeleteDossierPermanent={handleDeleteDossierPermanent}
            onPurgeExpiredDossiers={handlePurgeExpiredDossiers}
            onEditDossier={(d) => setEditingDossier(d)}
          />
        )}

        {activeTab === 'stock' && (
          <StockView
            stock={stock}
            bonsSortie={bonsSortie}
            bonsLivraison={bonsLivraison}
            dossiers={dossiers}
            onAddStock={handleAddStock}
            onUpdateStock={handleUpdateStock}
            onDeleteStock={handleDeleteStock}
            onOpenBonSortie={(bs, dossier) => {
              const resolvedDossier = dossier || dossiers.find((d) => d.id === bs.dossierId || d.bonSortieId === bs.id);
              setActiveBonSortieModal({ bonSortie: bs, dossier: resolvedDossier });
            }}
            onOpenBonLivraison={(bl, dossier, isEditMode) => {
              const resolvedDossier = dossier || dossiers.find((d) => d.id === bl.dossierId || d.bonLivraisonId === bl.id);
              const resolvedFacture = resolvedDossier ? factures.find((f) => f.dossierId === resolvedDossier.id) : undefined;
              setActiveBonLivraisonModal({ bonLivraison: bl, dossier: resolvedDossier, facture: resolvedFacture, initialEdit: Boolean(isEditMode) });
            }}
            onOpenNewBonLivraison={() => setShowNewBonLivraisonModal(true)}
            onDeleteBonLivraison={handleDeleteBonLivraison}
          />
        )}

        {activeTab === 'facturation' && (
          <FacturationView
            factures={factures}
            dossiers={dossiers}
            onOpenFactureModal={(fac, d) => setActiveFactureModal({ facture: fac, dossier: d })}
            onMarquerPayee={handleMarquerFacturePayee}
            onOpenEncaisserModal={(fac, d) => setActiveEncaisserModal({ facture: fac, dossier: d })}
            onUpdateNumeroFacture={handleUpdateNumeroFacture}
            onDeleteFacture={handleDeleteFacture}
            onNewDirectFacture={() => setShowNewDirectFactureModal(true)}
          />
        )}

        {activeTab === 'recettes' && currentUser?.role === 'SUPERADMIN' && (
          <RecettesView
            recettes={recettes}
            dossiers={dossiers}
            onAddRecette={handleAddRecette}
            onUpdateStatutRecette={handleUpdateStatutRecette}
          />
        )}

        {activeTab === 'rapports' && (
          <RapportsExportView
            dossiers={dossiers}
            assurances={assurances}
            recettes={recettes}
            bonsSortie={bonsSortie}
            bonsLivraison={bonsLivraison}
            factures={factures}
            onOpenBackup={() => setShowBackupModal(true)}
          />
        )}

        {activeTab === 'utilisateurs' && currentUser?.role === 'SUPERADMIN' && (
          <UtilisateursView currentAdmin={currentUser} />
        )}

        {activeTab === 'assurances' && (
          <AssurancesView
            assurances={assurances}
            dossiers={dossiers}
            factures={factures}
            onAddAssurance={handleAddAssurance}
            onUpdateAssurance={handleUpdateAssurance}
            onDeleteAssurance={handleDeleteAssurance}
            onUpdateStatutDossier={handleUpdateStatutDossier}
          />
        )}

        {activeTab === 'partenaires' && (
          <PartenairesView
            partenaires={partenaires}
            dossiers={dossiers}
            onAddPartenaire={handleAddPartenaire}
            onUpdatePartenaire={handleUpdatePartenaire}
            onDeletePartenaire={handleDeletePartenaire}
          />
        )}

        {activeTab === 'fournisseurs' && (
          <FournisseursView
            fournisseurs={fournisseurs}
            commandes={commandesFournisseurs}
            stockArticles={stock}
            onAddFournisseur={handleAddFournisseur}
            onUpdateFournisseur={handleUpdateFournisseur}
            onDeleteFournisseur={handleDeleteFournisseur}
            onCreateCommande={handleCreateCommandeFournisseur}
            onUpdateCommande={handleUpdateCommandeFournisseur}
            onOpenCommandeModal={handleOpenCommandeFournisseurModal}
            onDeleteCommande={handleDeleteCommande}
          />
        )}
      </main>

      {/* Modals & Printable Windows */}
      {showNewDossierModal && (
        <NewDossierModal
          assurances={assurances}
          partenaires={partenaires}
          stockArticles={stock}
          factures={factures}
          onClose={() => setShowNewDossierModal(false)}
          onSubmit={handleCreateDossier}
          onAddPartenaire={handleAddPartenaire}
        />
      )}

      {editingDossier && (
        <EditDossierModal
          dossier={editingDossier}
          assurances={assurances}
          partenaires={partenaires}
          onClose={() => setEditingDossier(null)}
          onSave={handleSaveEditedDossier}
        />
      )}

      {showNewDirectFactureModal && (
        <NewDirectFactureModal
          stockArticles={stock}
          factures={factures}
          onClose={() => setShowNewDirectFactureModal(false)}
          onSave={handleCreateDirectFacture}
        />
      )}

      {showNewDevisModal && (
        <NewDevisModal
          stockArticles={stock}
          assurances={assurances}
          initialDevis={editingDevis}
          onSave={handleSaveDevis}
          onClose={() => {
            setShowNewDevisModal(false);
            setEditingDevis(null);
          }}
        />
      )}

      {activeDevisModal && (
        <DevisClientModal
          devis={activeDevisModal}
          onClose={() => setActiveDevisModal(null)}
        />
      )}

      {activeQuittanceDossier && (
        <QuittanceModal
          dossier={activeQuittanceDossier}
          onClose={() => setActiveQuittanceDossier(null)}
        />
      )}

      {activeDeclarationBrisGlaceDossier && (
        <DeclarationBrisGlaceModal
          dossier={activeDeclarationBrisGlaceDossier}
          onClose={() => setActiveDeclarationBrisGlaceDossier(null)}
        />
      )}

      {activeFactureModal && (
        <FactureModal
          facture={activeFactureModal.facture}
          dossier={activeFactureModal.dossier}
          onClose={() => setActiveFactureModal(null)}
          onUpdateObservations={handleUpdateFactureObservations}
          onUpdateNumeroFacture={(newNum) => handleUpdateNumeroFacture(activeFactureModal.facture.id, newNum)}
        />
      )}

      {activeBonSortieModal && (
        <BonSortieModal
          bonSortie={activeBonSortieModal.bonSortie}
          dossier={activeBonSortieModal.dossier}
          onClose={() => setActiveBonSortieModal(null)}
        />
      )}

      {showNewBonLivraisonModal && (
        <NewBonLivraisonModal
          stockArticles={stock}
          partenaires={partenaires}
          onSubmit={handleCreateBonLivraison}
          onClose={() => setShowNewBonLivraisonModal(false)}
        />
      )}

      {activeBonLivraisonModal && (
        <BonLivraisonModal
          bonLivraison={activeBonLivraisonModal.bonLivraison}
          dossier={activeBonLivraisonModal.dossier}
          facture={activeBonLivraisonModal.facture}
          initialEdit={activeBonLivraisonModal.initialEdit}
          stockArticles={stock}
          onClose={() => setActiveBonLivraisonModal(null)}
          onUpdateObservations={handleUpdateBonLivraisonObservations}
          onUpdateBonLivraison={handleUpdateBonLivraison}
        />
      )}

      {activeEncaisserModal && (
        <EncaisserPaiementModal
          dossier={activeEncaisserModal.dossier}
          facture={activeEncaisserModal.facture}
          onClose={() => setActiveEncaisserModal(null)}
          onConfirmPaiement={handleConfirmerEncaissement}
        />
      )}

      {activeCommandeFournisseurModal && (
        <BonCommandeFournisseurModal
          commande={activeCommandeFournisseurModal.commande}
          fournisseur={activeCommandeFournisseurModal.fournisseur}
          onClose={() => setActiveCommandeFournisseurModal(null)}
        />
      )}

      {activeTransmettreAzurGlassDossier && (
        <TransmettreAzurGlassModal
          dossier={activeTransmettreAzurGlassDossier}
          facture={factures.find((f) => f.dossierId === activeTransmettreAzurGlassDossier.id)}
          bonSortie={bonsSortie.find((b) => b.dossierId === activeTransmettreAzurGlassDossier.id)}
          bonLivraison={bonsLivraison.find((bl) => bl.dossierId === activeTransmettreAzurGlassDossier.id)}
          onClose={() => setActiveTransmettreAzurGlassDossier(null)}
          onSendComplete={handleSendCompleteAzurGlass}
        />
      )}

      {showBackupModal && (
        <BackupRestoreModal
          currentUser={currentUser}
          dossiers={dossiers}
          stock={stock}
          factures={factures}
          bonsSortie={bonsSortie}
          bonsLivraison={bonsLivraison}
          recettes={recettes}
          assurances={assurances}
          partenaires={partenaires}
          fournisseurs={fournisseurs}
          commandesFournisseurs={commandesFournisseurs}
          devisList={devisList}
          onClose={() => setShowBackupModal(false)}
          onRestoreDatasets={handleRestoreDatasets}
          onShowToast={showToast}
        />
      )}
    </div>
  );
}
