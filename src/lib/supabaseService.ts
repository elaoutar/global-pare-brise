import { supabase, isSupabaseConfigured } from './supabaseClient';
import { 
  DossierSinistre, 
  ArticleStock, 
  Facture, 
  BonSortie, 
  BonLivraison, 
  DevisClient, 
  ReglementRecette, 
  Fournisseur, 
  BonCommandeFournisseur, 
  Assurance, 
  Partenaire 
} from '@/types';

const normalizeMatriculeText = (val?: string | null): string | undefined => {
  if (!val || typeof val !== 'string') return val || undefined;
  return val.replace(/\s*\|\s*/g, '-');
};

// ==============================================================================
// 1. SERVICE DE STOCKAGE DE FICHIERS (SUPABASE STORAGE)
// ==============================================================================
export const uploadFileToSupabase = async (
  file: File, 
  folder: string = 'documents'
): Promise<string | null> => {
  if (!isSupabaseConfigured || !supabase) {
    console.warn('Supabase non configuré, retour URL locale');
    return URL.createObjectURL(file);
  }

  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${folder}/${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${fileExt}`;

    const { data, error } = await supabase.storage
      .from('sinistre-documents')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (error) {
      console.error('Erreur upload Supabase Storage:', error);
      return null;
    }

    const { data: publicData } = supabase.storage
      .from('sinistre-documents')
      .getPublicUrl(data.path);

    return publicData.publicUrl;
  } catch (err) {
    console.error('Exception upload Supabase:', err);
    return null;
  }
};

export const deleteFileFromSupabase = async (fileUrl: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase || !fileUrl) return false;
  try {
    const match = fileUrl.match(/sinistre-documents\/(.+)$/);
    if (match && match[1]) {
      const filePath = decodeURIComponent(match[1].split('?')[0]);
      await supabase.storage.from('sinistre-documents').remove([filePath]);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Erreur suppression fichier storage Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 2. DOSSIERS SINISTRES (CRUD SUPABASE)
// ==============================================================================
export const fetchDossiersFromSupabase = async (): Promise<DossierSinistre[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('dossiers')
      .select('*')
      .order('date_creation', { ascending: false });

    if (error) {
      console.error('Erreur fetch dossiers Supabase:', error);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => {
      const rawVehicule = row.vehicule || {};
      const vehicule = {
        ...rawVehicule,
        immatriculation: normalizeMatriculeText(rawVehicule.immatriculation) || '',
      };
      return {
        id: row.id,
        numeroDossier: row.numero_dossier,
        typeDossier: row.type_dossier,
        dateCreation: row.date_creation,
        client: row.client,
        vehicule,
        assurance: row.assurance,
        agenceAssurance: row.agence_assurance,
        partenaire: row.partenaire,
        numeroSinistre: row.numero_sinistre,
        numeroPolice: row.numero_police,
        dateSinistre: row.date_sinistre,
        typeClientAssurance: row.type_client_assurance,
        referenceDossierAzurGlass: row.reference_dossier_azur_glass,
        dateEnvoiAzurGlass: row.date_envoi_azur_glass,
        montantTotalTTC: Number(row.montant_total_ttc || 0),
        montantFranchise: Number(row.montant_franchise || 0),
        franchisePayeeParClient: Boolean(row.franchise_payee_par_client),
        franchiseOfferte: Boolean(row.franchise_offerte),
        tvaExclueParAssurance: Number(row.tva_exclue_par_assurance || 0),
        montantReversementAzurGlass: Number(row.montant_reversement_azur_glass || 0),
        montantPriseEnChargeAssurance: Number(row.montant_prise_en_charge_assurance || 0),
        commission: Number(row.commission ?? row.partenaire?.commission ?? 0),
        statut: row.statut,
        isArchive: row.statut === 'ARCHIVE',
        dateArchivage: row.statut === 'ARCHIVE' ? (row.updated_at || row.date_creation) : undefined,
        poseur: row.poseur,
        observations: normalizeMatriculeText(row.observations),
        photos: row.photos || {},
        documents: row.documents || [],
        bonSortieId: row.bon_sortie_id,
        bonLivraisonId: row.bon_livraison_id,
        factureAssuranceId: row.facture_assurance_id,
        factureClientId: row.facture_client_id,
      };
    });
  } catch (err) {
    console.error('Exception fetch dossiers:', err);
    return null;
  }
};

export const saveDossierToSupabase = async (dossier: DossierSinistre): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const cleanVehicule = dossier.vehicule
      ? {
          ...dossier.vehicule,
          immatriculation: normalizeMatriculeText(dossier.vehicule.immatriculation) || '',
        }
      : {};

    // Éviter toute duplication entre galerieUrls et les anciennes clés nommées pour alléger le JSON
    let cleanPhotos: DossierSinistre['photos'] = dossier.photos || {};
    if (Array.isArray(cleanPhotos.galerieUrls) && cleanPhotos.galerieUrls.length > 0) {
      cleanPhotos = {
        galerieUrls: Array.from(new Set(cleanPhotos.galerieUrls.filter(Boolean))),
      };
    }

    const payload = {
      id: dossier.id,
      numero_dossier: dossier.numeroDossier,
      type_dossier: dossier.typeDossier || 'ASSURANCE',
      date_creation: dossier.dateCreation || new Date().toISOString(),
      client: dossier.client || {},
      vehicule: cleanVehicule,
      assurance: dossier.assurance || null,
      agence_assurance: dossier.agenceAssurance || null,
      partenaire: dossier.partenaire 
        ? { ...dossier.partenaire, commission: dossier.commission } 
        : (dossier.commission ? { commission: dossier.commission } : null),
      numero_sinistre: dossier.numeroSinistre || null,
      numero_police: dossier.numeroPolice || null,
      date_sinistre: dossier.dateSinistre || null,
      type_client_assurance: dossier.typeClientAssurance || 'PARTICULIER',
      reference_dossier_azur_glass: dossier.referenceDossierAzurGlass || null,
      date_envoi_azur_glass: dossier.dateEnvoiAzurGlass ? dossier.dateEnvoiAzurGlass : null,
      montant_total_ttc: Number(dossier.montantTotalTTC) || 0,
      montant_franchise: Number(dossier.montantFranchise) || 0,
      franchise_payee_par_client: Boolean(dossier.franchisePayeeParClient),
      franchise_offerte: Boolean(dossier.franchiseOfferte),
      tva_exclue_par_assurance: Number(dossier.tvaExclueParAssurance) || 0,
      montant_reversement_azur_glass: Number(dossier.montantReversementAzurGlass) || 0,
      montant_prise_en_charge_assurance: Number(dossier.montantPriseEnChargeAssurance) || 0,
      statut: dossier.isArchive ? 'ARCHIVE' : (dossier.statut || 'NOUVEAU'),
      is_archive: Boolean(dossier.isArchive),
      date_archivage: (dossier.isArchive && dossier.dateArchivage) ? dossier.dateArchivage : null,
      poseur: dossier.poseur || null,
      observations: normalizeMatriculeText(dossier.observations) || null,
      photos: cleanPhotos,
      documents: dossier.documents || [],
      bon_sortie_id: dossier.bonSortieId || null,
      bon_livraison_id: dossier.bonLivraisonId || null,
      facture_assurance_id: dossier.factureAssuranceId || null,
      facture_client_id: dossier.factureClientId || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('dossiers')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert dossier Supabase, tentative de repli sans colonnes optionnelles:', error.message);
      // Fallback sans colonnes optionnelles d'archivage
      const { is_archive, date_archivage, ...safePayload } = payload;
      const { error: retryError } = await supabase
        .from('dossiers')
        .upsert(safePayload, { onConflict: 'id' });
      if (retryError) {
        console.warn('Erreur persistante upsert dossier, repli allégé:', retryError.message);
        const lightDocs = (payload.documents || []).map((doc: any) => ({
          ...doc,
          url: typeof doc.url === 'string' && doc.url.length > 1500000 ? '#' : doc.url,
        }));
        const { error: finalError } = await supabase
          .from('dossiers')
          .upsert({ ...safePayload, documents: lightDocs }, { onConflict: 'id' });
        if (finalError) {
          console.error('Erreur finale upsert dossier:', finalError);
          return false;
        }
      }
    }
    return true;
  } catch (err) {
    console.error('Exception save dossier Supabase:', err);
    return false;
  }
};

export const deleteDossierFromSupabase = async (dossierId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('dossiers')
      .delete()
      .eq('id', dossierId);

    if (error) {
      console.error('Erreur delete dossier Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception delete dossier Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 3. STOCK ARTICLES (CRUD SUPABASE)
// ==============================================================================
export const fetchStockFromSupabase = async (): Promise<ArticleStock[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('stock')
      .select('*')
      .order('quantite_stock', { ascending: true });

    if (error) {
      console.error('Erreur fetch stock Supabase:', error);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      reference: row.reference,
      codeEurocode: row.code_eurocode,
      designation: row.designation || `Vitrage ${row.reference}`,
      type: row.type || 'PARE_BRISE',
      quantiteEnStock: Number(row.quantite_en_stock ?? row.quantite_stock ?? 0),
      stockMinimumAlerte: Number(row.stock_minimum_alerte ?? row.seuil_alerte ?? 2),
      prixAchatHT: Number(row.prix_achat_ht || 0),
      prixVenteHT: Number(row.prix_vente_ht || 0),
      emplacement: row.emplacement,
      rayon: row.rayon || row.emplacement,
    }));
  } catch (err) {
    console.error('Exception fetch stock Supabase:', err);
    return null;
  }
};

export const saveStockArticleToSupabase = async (article: ArticleStock): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: article.id,
      reference: article.reference,
      code_eurocode: article.codeEurocode,
      designation: article.designation,
      type: article.type,
      quantite_en_stock: article.quantiteEnStock,
      stock_minimum_alerte: article.stockMinimumAlerte,
      prix_achat_ht: article.prixAchatHT,
      prix_vente_ht: article.prixVenteHT,
      emplacement: article.emplacement || article.rayon,
      rayon: article.rayon,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('stock')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert article Supabase, tentative de repli sans rayon:', error.message);
      const { rayon, ...safePayload } = payload;
      const { error: retryError } = await supabase
        .from('stock')
        .upsert(safePayload, { onConflict: 'id' });
      if (retryError) {
        console.error('Erreur persistante upsert article:', retryError);
        return false;
      }
    }
    return true;
  } catch (err) {
    console.error('Exception save article Supabase:', err);
    return false;
  }
};

export const deleteStockArticleFromSupabase = async (articleId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('stock')
      .delete()
      .eq('id', articleId);

    if (error) {
      console.error('Erreur delete article stock Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception delete article stock Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 4. FACTURES (CRUD SUPABASE)
// ==============================================================================
export const fetchFacturesFromSupabase = async (): Promise<Facture[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('factures')
      .select('*')
      .order('date_emission', { ascending: false });

    if (error) {
      console.error('Erreur fetch factures Supabase:', error);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => {
      const rawLignes = Array.isArray(row.lignes) ? row.lignes : [];
      const meta = rawLignes[0]?._meta || {};
      const cleanLignes = rawLignes.map((l: any) => {
        const { _meta, ...rest } = l;
        return rest;
      });

      return {
        id: row.id,
        numeroFacture: row.numero_facture,
        dossierId: row.dossier_id === 'DIRECT' ? undefined : row.dossier_id,
        destinataire: row.destinataire,
        dateEmission: row.date_emission ? String(row.date_emission).slice(0, 10) : '',
        dateEcheance: row.date_echeance ? String(row.date_echeance).slice(0, 10) : '',
        lignes: cleanLignes,
        totalHT: Number(row.total_ht || 0),
        totalTVA: Number(row.total_tva || 0),
        totalTTC: Number(row.total_ttc || 0),
        montantRegle: Number(row.montant_regle || 0),
        statutPaiement: row.statut_paiement,
        datePaiement: row.date_paiement ? String(row.date_paiement).slice(0, 10) : undefined,
        referencePaiement: row.reference_paiement || undefined,
        observations: normalizeMatriculeText(row.observations || meta.observations),
        montantRegleEspeces: meta.montantRegleEspeces !== undefined ? Number(meta.montantRegleEspeces) : undefined,
        montantSoldeVirement: meta.montantSoldeVirement !== undefined ? Number(meta.montantSoldeVirement) : undefined,
        clientNom: row.client_nom || meta.clientNom || undefined,
        clientTelephone: row.client_telephone || meta.clientTelephone || undefined,
        clientCin: row.client_cin || meta.clientCin || undefined,
        clientIce: row.client_ice || meta.clientIce || undefined,
        clientAdresse: row.client_adresse || meta.clientAdresse || undefined,
        vehiculeInfo: row.vehicule_info || meta.vehiculeInfo || undefined,
        immatriculation: normalizeMatriculeText(row.immatriculation || meta.immatriculation),
      };
    });
  } catch (err) {
    console.error('Exception fetch factures Supabase:', err);
    return null;
  }
};

export const saveFactureToSupabase = async (facture: Facture): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const metaFields = {
      observations: normalizeMatriculeText(facture.observations),
      montantRegleEspeces: facture.montantRegleEspeces,
      montantSoldeVirement: facture.montantSoldeVirement,
      clientNom: facture.clientNom,
      clientTelephone: facture.clientTelephone,
      clientCin: facture.clientCin,
      clientIce: facture.clientIce,
      clientAdresse: facture.clientAdresse,
      vehiculeInfo: facture.vehiculeInfo,
      immatriculation: normalizeMatriculeText(facture.immatriculation),
    };

    const baseLignes = Array.isArray(facture.lignes) && facture.lignes.length > 0
      ? facture.lignes
      : [
          {
            designation: 'Prestation vitrage automobile',
            quantite: 1,
            prixUnitaireHT: Number(facture.totalHT) || 0,
            tauxTva: 20,
            totalHT: Number(facture.totalHT) || 0,
          },
        ];

    const lignesWithMeta = baseLignes.map((l, idx) =>
      idx === 0 ? { ...l, _meta: metaFields } : l
    );

    const payload = {
      id: facture.id,
      numero_facture: facture.numeroFacture,
      dossier_id: facture.dossierId || 'DIRECT',
      destinataire: facture.destinataire || 'CLIENT',
      date_emission: facture.dateEmission ? String(facture.dateEmission).slice(0, 10) : new Date().toISOString().split('T')[0],
      date_echeance: facture.dateEcheance ? String(facture.dateEcheance).slice(0, 10) : new Date().toISOString().split('T')[0],
      lignes: lignesWithMeta,
      total_ht: Number(facture.totalHT) || 0,
      total_tva: Number(facture.totalTVA) || 0,
      total_ttc: Number(facture.totalTTC) || 0,
      montant_regle: Number(facture.montantRegle) || 0,
      statut_paiement: facture.statutPaiement || 'EN_ATTENTE',
      date_paiement: facture.datePaiement ? String(facture.datePaiement).slice(0, 10) : null,
      reference_paiement: facture.referencePaiement || null,
    };

    const { error } = await supabase
      .from('factures')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.error('Erreur upsert facture Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception save facture Supabase:', err);
    return false;
  }
};

export const deleteFactureFromSupabase = async (factureId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('factures')
      .delete()
      .eq('id', factureId);

    if (error) {
      console.error('Erreur delete facture Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception delete facture Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 5. DEVIS CLIENTS (CRUD SUPABASE)
// ==============================================================================
export const fetchDevisFromSupabase = async (): Promise<DevisClient[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('devis')
      .select('*')
      .order('date_creation', { ascending: false });

    if (error) {
      console.error('Erreur fetch devis Supabase:', error);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      numeroDevis: row.numero_devis,
      dateDevis: row.date_devis || row.date_creation || new Date().toISOString().split('T')[0],
      dateValidite: row.date_validite,
      agenceVille: row.agence_ville || 'Marrakech',
      clientNom: row.client_nom,
      clientTelephone: row.client_telephone,
      clientCin: row.client_cin,
      clientEmail: row.client_email,
      clientVille: row.client_ville,
      vehiculeMarque: row.vehicule_marque,
      vehiculeModele: row.vehicule_modele,
      vehiculeAnnee: Number(row.vehicule_annee || 2022),
      vehiculeImmatriculation: normalizeMatriculeText(row.vehicule_immatriculation) || '',
      vehiculeChassisVin: row.vehicule_chassis_vin,
      typeDemande: row.type_demande || 'PARTICULIER_DIRECT',
      compagnieAssurance: row.compagnie_assurance || row.assurance_nom,
      lignes: row.lignes || [],
      totalHT: Number(row.total_ht || 0),
      totalTVA: Number(row.total_tva || 0),
      totalTTC: Number(row.total_ttc || 0),
      statut: row.statut || 'BROUILLON',
      dossierIdGenere: row.dossier_id_genere,
      observations: normalizeMatriculeText(row.observations),
    }));
  } catch (err) {
    console.error('Exception fetch devis Supabase:', err);
    return null;
  }
};

export const saveDevisToSupabase = async (devis: DevisClient): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: devis.id,
      numero_devis: devis.numeroDevis,
      date_devis: devis.dateDevis,
      date_validite: devis.dateValidite,
      agence_ville: devis.agenceVille,
      client_nom: devis.clientNom,
      client_telephone: devis.clientTelephone,
      client_cin: devis.clientCin,
      client_email: devis.clientEmail,
      client_ville: devis.clientVille,
      vehicule_marque: devis.vehiculeMarque,
      vehicule_modele: devis.vehiculeModele,
      vehicule_annee: devis.vehiculeAnnee,
      vehicule_immatriculation: normalizeMatriculeText(devis.vehiculeImmatriculation) || '',
      vehicule_chassis_vin: devis.vehiculeChassisVin,
      type_demande: devis.typeDemande,
      compagnie_assurance: devis.compagnieAssurance,
      lignes: devis.lignes,
      total_ht: devis.totalHT,
      total_tva: devis.totalTVA,
      total_ttc: devis.totalTTC,
      statut: devis.statut,
      dossier_id_genere: devis.dossierIdGenere,
      observations: normalizeMatriculeText(devis.observations),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('devis')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.error('Erreur upsert devis Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception upsert devis Supabase:', err);
    return false;
  }
};

export const deleteDevisFromSupabase = async (devisId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('devis')
      .delete()
      .eq('id', devisId);

    if (error) {
      console.error('Erreur delete devis Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception delete devis Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 6. FOURNISSEURS (CRUD SUPABASE)
// ==============================================================================
export const fetchFournisseursFromSupabase = async (): Promise<Fournisseur[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('fournisseurs')
      .select('*')
      .order('nom', { ascending: true });

    if (error) {
      console.warn('Erreur ou table fournisseurs absente Supabase:', error.message);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      nom: row.nom,
      ice: row.ice || undefined,
      telephone: row.telephone || '',
      email: row.email || undefined,
      ville: row.ville || 'Casablanca',
      specialite: row.specialite || 'Vitrages automobiles',
    }));
  } catch (err) {
    console.warn('Exception fetch fournisseurs Supabase:', err);
    return null;
  }
};

export const saveFournisseurToSupabase = async (fournisseur: Fournisseur): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: fournisseur.id,
      nom: fournisseur.nom,
      ice: fournisseur.ice || null,
      telephone: fournisseur.telephone || '',
      email: fournisseur.email || null,
      ville: fournisseur.ville || 'Casablanca',
      specialite: fournisseur.specialite || 'Vitrages automobiles',
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('fournisseurs')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert fournisseur Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception save fournisseur Supabase:', err);
    return false;
  }
};

export const deleteFournisseurFromSupabase = async (fournisseurId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('fournisseurs')
      .delete()
      .eq('id', fournisseurId);

    if (error) {
      console.warn('Erreur delete fournisseur Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception delete fournisseur Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 7. COMMANDES FOURNISSEURS (CRUD SUPABASE)
// ==============================================================================
export const fetchCommandesFournisseursFromSupabase = async (): Promise<BonCommandeFournisseur[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('commandes_fournisseurs')
      .select('*')
      .order('date_commande', { ascending: false });

    if (error) {
      console.warn('Erreur ou table commandes_fournisseurs absente Supabase:', error.message);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      numeroBC: row.numero_commande || row.numero_bc || '',
      fournisseurId: row.fournisseur_id || '',
      fournisseurNom: row.fournisseur_nom || '',
      dateCommande: row.date_commande ? String(row.date_commande).slice(0, 10) : '',
      dateLivraisonPrevue: row.date_livraison_prevue ? String(row.date_livraison_prevue).slice(0, 10) : undefined,
      agenceVille: row.agence_ville || 'Marrakech',
      lignes: row.lignes || [],
      totalHT: Number(row.total_ht || row.montant_total_ht || 0),
      tauxTva: 20,
      totalTVA: Number(row.total_tva || 0),
      totalTTC: Number(row.total_ttc || row.montant_total_ttc || 0),
      statutCommande: row.statut || row.statut_commande || 'ENVOYEE',
      statutPaiement: row.statut_paiement || 'NON_PAYE',
      montantPaye: Number(row.montant_paye || 0),
      modePaiement: row.mode_paiement || undefined,
      referencePaiement: row.reference_paiement || undefined,
      dateEcheancePaiement: row.date_echeance_paiement ? String(row.date_echeance_paiement).slice(0, 10) : undefined,
      numeroBLFournisseur: row.numero_bl_fournisseur || undefined,
      numeroFactureFournisseur: row.numero_facture_fournisseur || undefined,
      notes: row.notes || undefined,
    }));
  } catch (err) {
    console.warn('Exception fetch commandes fournisseurs Supabase:', err);
    return null;
  }
};

export const saveCommandeFournisseurToSupabase = async (cmd: BonCommandeFournisseur): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: cmd.id,
      numero_commande: cmd.numeroBC,
      fournisseur_id: cmd.fournisseurId,
      fournisseur_nom: cmd.fournisseurNom || 'Fournisseur',
      date_commande: cmd.dateCommande ? cmd.dateCommande.slice(0, 10) : new Date().toISOString().split('T')[0],
      date_livraison_prevue: cmd.dateLivraisonPrevue ? cmd.dateLivraisonPrevue.slice(0, 10) : null,
      agence_ville: cmd.agenceVille || 'Marrakech',
      lignes: cmd.lignes || [],
      total_ht: Number(cmd.totalHT) || 0,
      total_tva: Number(cmd.totalTVA) || 0,
      total_ttc: Number(cmd.totalTTC) || 0,
      statut: cmd.statutCommande || 'ENVOYEE',
      mode_paiement: cmd.modePaiement || null,
      date_echeance_paiement: cmd.dateEcheancePaiement ? cmd.dateEcheancePaiement.slice(0, 10) : null,
      numero_bl_fournisseur: cmd.numeroBLFournisseur || null,
      numero_facture_fournisseur: cmd.numeroFactureFournisseur || null,
      notes: cmd.notes || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('commandes_fournisseurs')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert commande fournisseur Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception save commande fournisseur Supabase:', err);
    return false;
  }
};

export const deleteCommandeFournisseurFromSupabase = async (cmdId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('commandes_fournisseurs')
      .delete()
      .eq('id', cmdId);

    if (error) {
      console.warn('Erreur delete commande fournisseur Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception delete commande fournisseur Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 8. PARTENAIRES (CRUD SUPABASE)
// ==============================================================================
export const fetchPartenairesFromSupabase = async (): Promise<Partenaire[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('partenaires')
      .select('*')
      .order('nom', { ascending: true });

    if (error) {
      console.warn('Erreur ou table partenaires absente Supabase:', error.message);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      nom: row.nom,
      type: row.type || 'COURTIER',
      telephone: row.telephone || '',
      ville: row.ville || '',
      tauxCommissionPourcent: Number(row.taux_commission_pourcent || 0),
    }));
  } catch (err) {
    console.warn('Exception fetch partenaires Supabase:', err);
    return null;
  }
};

export const savePartenaireToSupabase = async (part: Partenaire): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: part.id,
      nom: part.nom,
      type: part.type || 'COURTIER',
      telephone: part.telephone || null,
      ville: part.ville || null,
      taux_commission_pourcent: part.tauxCommissionPourcent || 0,
    };

    const { error } = await supabase
      .from('partenaires')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert partenaire Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception save partenaire Supabase:', err);
    return false;
  }
};

export const deletePartenaireFromSupabase = async (partenaireId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('partenaires')
      .delete()
      .eq('id', partenaireId);

    if (error) {
      console.warn('Erreur delete partenaire Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception delete partenaire Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 9. BONS DE LIVRAISON (CRUD SUPABASE - MULTI-VÉHICULES & DOSSIERS)
// ==============================================================================
export const fetchBonsLivraisonFromSupabase = async (): Promise<BonLivraison[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('bons_livraison')
      .select('*')
      .order('date_livraison', { ascending: false });

    if (error) {
      console.warn('Erreur ou table bons_livraison absente Supabase:', error.message);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => {
      const rawLignes = Array.isArray(row.lignes) ? row.lignes : [];
      const meta = rawLignes[0]?._meta || {};
      const cleanLignes = rawLignes.map((l: any) => {
        if (l && typeof l === 'object' && '_meta' in l) {
          const { _meta, ...rest } = l;
          return rest;
        }
        return l;
      });
      const resolvedCommission = row.commission !== undefined && row.commission !== null
        ? Number(row.commission)
        : (meta.commission !== undefined ? Number(meta.commission) : undefined);

      return {
        id: row.id,
        numeroBL: row.numero_bl,
        dossierId: row.dossier_id === 'DIRECT' ? undefined : (row.dossier_id || undefined),
        clientNom: row.client_nom || undefined,
        clientTelephone: row.client_telephone || undefined,
        clientCin: row.client_cin || undefined,
        clientVille: row.client_ville || undefined,
        clientAdresse: row.client_adresse || undefined,
        isMultiVehicules: Boolean(row.is_multi_vehicules),
        vehiculeInfo: row.vehicule_info || undefined,
        immatriculation: normalizeMatriculeText(row.immatriculation),
        dateLivraison: row.date_livraison,
        livreurPoseur: row.livreur_poseur || 'Poseur Atelier',
        receptionnaireNom: row.receptionnaire_nom || row.client_nom || 'Client',
        receptionnaireCin: row.receptionnaire_cin || row.client_cin || undefined,
        lignes: cleanLignes,
        totalHT: Number(row.total_ht || 0),
        totalTTC: Number(row.total_ttc || 0),
        montantFranchise: Number(row.montant_franchise || 0),
        tvaExclue: Number(row.tva_exclue || 0),
        commission: resolvedCommission,
        observations: normalizeMatriculeText(row.observations),
        created_at: row.created_at,
      };
    });
  } catch (err) {
    console.warn('Exception fetch bons livraison Supabase:', err);
    return null;
  }
};

export const saveBonLivraisonToSupabase = async (bl: BonLivraison): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const baseLignes = Array.isArray(bl.lignes) ? bl.lignes : [];
    const lignesWithMeta = bl.commission !== undefined
      ? (baseLignes.length > 0
          ? baseLignes.map((l, idx) => (idx === 0 ? { ...l, _meta: { commission: Number(bl.commission) || 0 } } : l))
          : [{ designation: 'Prestation vitrage', quantite: 1, _meta: { commission: Number(bl.commission) || 0 } }])
      : baseLignes;

    const payload = {
      id: bl.id,
      numero_bl: bl.numeroBL,
      dossier_id: bl.dossierId || null,
      client_nom: bl.clientNom || bl.receptionnaireNom || null,
      client_telephone: bl.clientTelephone || null,
      client_cin: bl.clientCin || bl.receptionnaireCin || null,
      client_ville: bl.clientVille || null,
      client_adresse: bl.clientAdresse || null,
      is_multi_vehicules: Boolean(bl.isMultiVehicules),
      vehicule_info: bl.vehiculeInfo || null,
      immatriculation: normalizeMatriculeText(bl.immatriculation) || null,
      date_livraison: bl.dateLivraison || new Date().toISOString(),
      livreur_poseur: bl.livreurPoseur || 'Poseur Atelier',
      receptionnaire_nom: bl.receptionnaireNom || bl.clientNom || 'Client',
      receptionnaire_cin: bl.receptionnaireCin || bl.clientCin || null,
      lignes: lignesWithMeta,
      total_ht: Number(bl.totalHT || 0),
      total_ttc: Number(bl.totalTTC || 0),
      montant_franchise: Number(bl.montantFranchise || 0),
      tva_exclue: Number(bl.tvaExclue || 0),
      observations: normalizeMatriculeText(bl.observations) || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('bons_livraison')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert bon livraison Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception save bon livraison Supabase:', err);
    return false;
  }
};

export const deleteBonLivraisonFromSupabase = async (blId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('bons_livraison')
      .delete()
      .eq('id', blId);

    if (error) {
      console.warn('Erreur delete bon livraison Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception delete bon livraison Supabase:', err);
    return false;
  }
};

// ==============================================================================
// 10. COMPAGNIES D'ASSURANCE (CRUD SUPABASE)
// ==============================================================================
export const fetchAssurancesFromSupabase = async (): Promise<Assurance[] | null> => {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from('assurances')
      .select('*')
      .order('nom', { ascending: true });

    if (error) {
      console.warn('Erreur ou table assurances absente Supabase:', error.message);
      return null;
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      nom: row.nom,
      code: row.code || '',
      telephone: row.telephone || '',
      email: row.email || '',
      adresse: row.adresse || '',
      delaiReglementMoyenJours: Number(row.delai_reglement_moyen_jours || 30),
    }));
  } catch (err) {
    console.warn('Exception fetch assurances Supabase:', err);
    return null;
  }
};

export const saveAssuranceToSupabase = async (ass: Assurance): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const payload = {
      id: ass.id,
      nom: ass.nom,
      code: ass.code || null,
      telephone: ass.telephone || null,
      email: ass.email || null,
      adresse: ass.adresse || null,
      delai_reglement_moyen_jours: ass.delaiReglementMoyenJours || 30,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('assurances')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erreur upsert assurance Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception save assurance Supabase:', err);
    return false;
  }
};

export const deleteAssuranceFromSupabase = async (assuranceId: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { error } = await supabase
      .from('assurances')
      .delete()
      .eq('id', assuranceId);

    if (error) {
      console.warn('Erreur delete assurance Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception delete assurance Supabase:', err);
    return false;
  }
};


