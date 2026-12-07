// Référentiels partagés avec les applications web et mobile (exposés via GET /api/meta)

export const ZONES = {
  // Abidjan
  Abobo: ['Abobo Gare', 'PK 18', 'Avocatier', 'Akeikoi', 'Baoulé', 'Belleville', 'Sagbé'],
  'Adjamé': ['220 Logements', 'Williamsville', 'Liberté', 'Bracodi', 'Paillet'],
  'Attécoubé': ['Santé', 'Locodjro', 'Agban', 'Abobo-Doumé'],
  Cocody: ['Angré', 'Riviera 2', 'Riviera 3', 'Riviera Palmeraie', 'Riviera Faya', 'II Plateaux', 'Vallon', 'Blockhauss', 'Danga', 'Ambassades', 'Saint-Jean', 'Mermoz', 'Bonoumin', 'Attoban'],
  Koumassi: ['Remblais', 'Sicogi', 'Campement', 'Divo', 'Grand Campement'],
  Marcory: ['Zone 4', 'Biétry', 'Anoumabo', 'Remblais', 'Sans-Fil', 'Résidentiel'],
  Plateau: ['Plateau Centre', 'Indénié', 'Cité Administrative'],
  'Port-Bouët': ['Vridi', 'Gonzagueville', 'Jean Folly', 'Derrière Wharf', 'Adjouffou'],
  Treichville: ['Arras', 'Biafra', 'Belleville', 'Zone portuaire'],
  Yopougon: ['Niangon', 'Sicogi', 'Selmer', 'Maroc', 'Toits Rouges', 'Ananeraie', 'Sideci', 'Andokoi', 'Kouté', 'Wassakara'],
  Bingerville: ['Centre', 'Feh Kessé', 'Akandjé', 'Cité Esculape'],
  Songon: ['Songon Agban', 'Kassemblé', 'Songon Té'],
  Anyama: ['Centre', 'Ebimpé', 'Akoupé-Zeudji'],
  // Autres villes
  'Grand-Bassam': ['Quartier France', 'Mockeyville', 'Petit Paris', 'Modeste'],
  'Bouaké': ['Commerce', 'Koko', 'Air France', 'Belleville', 'Nimbo'],
  'Yamoussoukro': ['Habitat', 'Kokrenou', 'Millionnaire', 'Dioulakro'],
  'San-Pédro': ['Bardot', 'Cité', 'Lac', 'Séwéké'],
};

export const LISTING_KINDS = {
  demenagement: 'Déménagement / reprise de logement',
  location: 'Location',
  vente: 'Vente',
  nouvelle_construction: 'Nouvelle construction',
};

export const PROPERTY_TYPES = {
  chambre: 'Chambre',
  studio: 'Studio',
  appartement: 'Appartement',
  maison: 'Maison basse',
  villa: 'Villa',
  duplex: 'Duplex',
  magasin: 'Magasin',
  bureau: 'Bureau',
  terrain: 'Terrain',
};

export const FEATURES = {
  climatisation: 'Climatisation',
  eau_chaude: 'Eau chaude',
  compteur_individuel: 'Compteur individuel (CIE/SODECI)',
  parking: 'Parking',
  gardien: 'Gardien / sécurité',
  balcon: 'Balcon / terrasse',
  cour: 'Cour',
  piscine: 'Piscine',
  forage: 'Forage / château d\'eau',
  groupe_electrogene: 'Groupe électrogène',
  cuisine_equipee: 'Cuisine équipée',
  placards: 'Placards',
  wifi: 'Internet / fibre',
  carrelage: 'Carrelage',
  staff: 'Plafond staff',
  ascenseur: 'Ascenseur',
};

export const USER_ROLES = {
  particulier: 'Particulier (locataire / déménageur)',
  proprietaire: 'Propriétaire',
  demarcheur: 'Démarcheur / agent immobilier',
  artisan: 'Artisan',
  prestataire: 'Prestataire de services',
  vendeur: 'Vendeur de matériaux',
};

export const PRODUCT_CATEGORIES = {
  ciment: 'Ciment & béton',
  fer: 'Fer & acier',
  sable_gravier: 'Sable & gravier',
  briques: 'Briques & parpaings',
  carreaux: 'Carreaux & revêtements',
  peinture: 'Peinture',
  plomberie: 'Plomberie',
  electricite: 'Électricité',
  sanitaire: 'Sanitaire',
  bois: 'Bois & menuiserie',
  toiture: 'Toiture',
  quincaillerie: 'Quincaillerie',
  autre: 'Autre',
};

export const SERVICE_TRADES = {
  plombier: 'Plombier',
  electricien: 'Électricien',
  menuisier: 'Menuisier',
  macon: 'Maçon',
  peintre: 'Peintre',
  carreleur: 'Carreleur',
  frigoriste: 'Frigoriste / climatisation',
  serrurier: 'Serrurier',
  soudeur: 'Soudeur / ferronnier',
  vitrier: 'Vitrier',
  staffeur: 'Staffeur',
  nettoyage: 'Nettoyage / remise en état',
  demenagement: 'Déménageur',
  desinsectisation: 'Désinsectisation / dératisation',
  jardinier: 'Jardinier',
};

export const WEEK_DAYS = { lun: 'Lundi', mar: 'Mardi', mer: 'Mercredi', jeu: 'Jeudi', ven: 'Vendredi', sam: 'Samedi', dim: 'Dimanche' };

export const PAYMENT_METHODS = ['Orange Money', 'MTN MoMo', 'Moov Money', 'Wave', 'Carte bancaire'];

// Étapes de la reprise de logement (déménagement + caution)
export const TAKEOVER_STATUSES = {
  demandee: 'Demande envoyée au locataire sortant',
  acceptee: 'Acceptée par le locataire sortant, en attente du propriétaire',
  refusee: 'Refusée par le locataire sortant',
  approuvee: 'Approuvée par le propriétaire, caution à verser',
  rejetee_proprietaire: 'Refusée par le propriétaire',
  caution_sequestree: 'Caution versée et sécurisée par IMOMEET',
  finalisee: 'Remise des clés confirmée, caution reversée au locataire sortant',
  annulee: 'Annulée',
};
