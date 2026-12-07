// Données de démonstration. Usage : npm run seed (efface et recrée les données).
import bcrypt from 'bcryptjs';
import { db, run, one } from './db.js';
import { ensureAdmin } from './settings.js';

const PASSWORD = 'imomeet123';

db.exec(`DELETE FROM notifications; DELETE FROM reports; DELETE FROM admin_log; DELETE FROM messages; DELETE FROM conversations; DELETE FROM unlocks; DELETE FROM takeovers; DELETE FROM payments;
DELETE FROM favorites; DELETE FROM listing_photos; DELETE FROM listings; DELETE FROM products; DELETE FROM services; DELETE FROM users;
DELETE FROM sqlite_sequence;`);

const hash = bcrypt.hashSync(PASSWORD, 10);
const users = {};
for (const [key, name, phone, role, pseudo] of [
  ['awa', 'Awa Koné', '+2250701010101', 'particulier', 'Membre-AWA01'],
  ['yao', 'Yao Kouassi', '+2250502020202', 'particulier', 'Membre-YAO02'],
  ['proprio', 'Jean-Marc Bamba', '+2250103030303', 'proprietaire', 'Proprio-JMB03'],
  ['agent', 'Fatou Traoré', '+2250704040404', 'demarcheur', 'Agent-FAT04'],
  ['artisan', 'Koffi N\'Guessan', '+2250505050505', 'artisan', 'Artisan-KOF05'],
  ['vendeur', 'Quincaillerie du Banco', '+2250106060606', 'vendeur', 'Vendeur-QDB06'],
]) {
  const r = run('INSERT INTO users (name, pseudo, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)', name, pseudo, phone, hash, role);
  users[key] = Number(r.lastInsertRowid);
}

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const listings = [
  { owner: 'awa', kind: 'demenagement', title: 'Je quitte mon 3 pièces à Angré, reprise de caution', property_type: 'appartement', commune: 'Cocody', quartier: 'Angré', price: 250000, deposit_months: 2, advance_months: 2, bedrooms: 2, bathrooms: 2, surface: 85, features: ['climatisation', 'compteur_individuel', 'parking', 'gardien', 'carrelage'], move_out_date: inDays(14), landlord_name: 'M. Ahoua', landlord_phone: '+2250709090909', description: 'Appartement lumineux au 2e étage, résidence calme et sécurisée. Je déménage pour raison professionnelle : le nouveau locataire reprend le bail et me rembourse les 2 mois de caution, avec l\'accord du propriétaire.', virtual_tour_url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', virtual_tour_price: 1000 },
  { owner: 'yao', kind: 'demenagement', title: 'Studio meublé Riviera 3, libre fin du mois', property_type: 'studio', commune: 'Cocody', quartier: 'Riviera 3', price: 120000, deposit_months: 2, advance_months: 1, bedrooms: 1, bathrooms: 1, surface: 30, furnished: 1, features: ['climatisation', 'eau_chaude', 'wifi'], move_out_date: inDays(25), description: 'Studio meublé idéal pour salarié, proche des commerces et de la voie express.' },
  { owner: 'yao', kind: 'demenagement', title: 'Chambre salon à Yopougon Niangon, caution à reprendre', property_type: 'appartement', commune: 'Yopougon', quartier: 'Niangon', price: 60000, deposit_months: 2, advance_months: 2, bedrooms: 1, bathrooms: 1, features: ['compteur_individuel', 'cour'], move_out_date: inDays(40), description: 'Chambre salon dans une cour commune propre, quartier calme, proche du goudron.' },
  { owner: 'proprio', kind: 'location', title: 'Villa duplex 5 pièces avec piscine, Riviera Palmeraie', property_type: 'duplex', commune: 'Cocody', quartier: 'Riviera Palmeraie', price: 900000, deposit_months: 3, advance_months: 3, bedrooms: 4, bathrooms: 4, surface: 320, features: ['climatisation', 'piscine', 'parking', 'gardien', 'groupe_electrogene', 'cuisine_equipee', 'staff'], available_from: inDays(7), description: 'Grande villa duplex neuve, quartier résidentiel. Idéal famille ou expatriés.', virtual_tour_url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', virtual_tour_price: 2000 },
  { owner: 'proprio', kind: 'location', title: 'Appartement 2 pièces neuf à Marcory Zone 4', property_type: 'appartement', commune: 'Marcory', quartier: 'Zone 4', price: 300000, deposit_months: 2, advance_months: 2, bedrooms: 1, bathrooms: 1, surface: 60, features: ['climatisation', 'eau_chaude', 'ascenseur', 'parking'], available_from: inDays(3), description: 'Immeuble neuf avec ascenseur, à 5 minutes du boulevard VGE.' },
  { owner: 'agent', kind: 'location', title: '3 pièces à Koumassi Remblais', property_type: 'appartement', commune: 'Koumassi', quartier: 'Remblais', price: 150000, deposit_months: 2, advance_months: 2, agency_fee: 150000, bedrooms: 2, bathrooms: 1, features: ['compteur_individuel', 'balcon'], available_from: inDays(0), description: 'Bel appartement au 1er étage, eau et électricité individuelles.' },
  { owner: 'agent', kind: 'location', title: 'Maison basse 4 pièces avec cour, Abobo PK 18', property_type: 'maison', commune: 'Abobo', quartier: 'PK 18', price: 130000, deposit_months: 2, advance_months: 2, agency_fee: 130000, bedrooms: 3, bathrooms: 2, features: ['cour', 'forage', 'compteur_individuel'], available_from: inDays(10), description: 'Maison basse spacieuse dans un quartier en plein essor.' },
  { owner: 'agent', kind: 'nouvelle_construction', title: 'Résidence neuve : appartements 3 pièces à Bingerville', property_type: 'appartement', commune: 'Bingerville', quartier: 'Feh Kessé', price: 200000, deposit_months: 2, advance_months: 2, bedrooms: 2, bathrooms: 2, surface: 90, features: ['climatisation', 'parking', 'gardien', 'carrelage', 'staff'], available_from: inDays(30), description: 'Livraison dans un mois. Réservez votre appartement dans cette résidence neuve sécurisée.' },
  { owner: 'proprio', kind: 'vente', title: 'Villa 4 pièces à vendre, Songon', property_type: 'villa', commune: 'Songon', quartier: 'Songon Agban', price: 45000000, bedrooms: 3, bathrooms: 2, surface: 500, features: ['cour', 'forage', 'parking'], description: 'Villa sur terrain de 500 m² avec ACD.' },
  { owner: 'awa', kind: 'location', title: 'Magasin bord de route à Treichville', property_type: 'magasin', commune: 'Treichville', quartier: 'Arras', price: 180000, deposit_months: 3, advance_months: 3, surface: 40, features: ['compteur_individuel'], available_from: inDays(5), description: 'Magasin très passant, idéal commerce de détail.' },
];
for (const l of listings) {
  const { owner, features = [], ...rest } = l;
  const data = { ...rest, features: JSON.stringify(features), deposit_amount: rest.deposit_months ? rest.deposit_months * rest.price : null };
  const cols = Object.keys(data);
  run(`INSERT INTO listings (owner_id, ${cols.join(',')}) VALUES (?, ${cols.map(() => '?').join(',')})`, users[owner], ...cols.map((c) => data[c]));
}

for (const p of [
  ['Ciment CPJ 42.5 (sac 50 kg)', 'ciment', 5200, 'sac', 'Yopougon', 1],
  ['Fer à béton HA 10 (barre 12 m)', 'fer', 4500, 'barre', 'Yopougon', 1],
  ['Carreaux 60x60 grès cérame', 'carreaux', 9500, 'm²', 'Marcory', 0],
  ['Peinture à eau 25 kg blanc', 'peinture', 28000, 'seau', 'Adjamé', 1],
  ['WC complet avec réservoir', 'sanitaire', 65000, 'unité', 'Cocody', 1],
  ['Tôles bac alu 6 m (occasion)', 'toiture', 7000, 'feuille', 'Abobo', 0],
]) {
  run(
    'INSERT INTO products (seller_id, title, category, price, unit, commune, delivery, description, condition) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    users.vendeur, p[0], p[1], p[2], p[3], p[4], p[5], 'Disponible en stock. Livraison possible sur Abidjan.', p[0].includes('occasion') ? 'occasion' : 'neuf',
  );
}

for (const s of [
  ['artisan', 'plombier', 'Plombier : fuites, installation sanitaire, chauffe-eau', ['Cocody', 'Bingerville', 'Marcory'], 5000, ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam'], '07:30', '18:00', 1, 8],
  ['artisan', 'electricien', 'Électricien bâtiment : installation, dépannage, mise aux normes', ['Yopougon', 'Abobo', 'Adjamé'], 5000, ['lun', 'mar', 'mer', 'jeu', 'ven'], '08:00', '17:00', 1, 10],
  ['artisan', 'menuisier', 'Menuisier : portes, placards, cuisines sur mesure', ['Cocody', 'Plateau'], 15000, ['mar', 'jeu', 'sam'], '08:00', '16:00', 0, 12],
  ['artisan', 'peintre', 'Peintre décorateur : intérieur, extérieur, enduits', ['Koumassi', 'Marcory', 'Port-Bouët'], 10000, ['lun', 'mer', 'ven', 'sam'], '07:00', '17:00', 1, 6],
  ['prestataire', 'nettoyage', 'Remise en état après déménagement (nettoyage complet)', ['Cocody', 'Marcory', 'Yopougon', 'Koumassi'], 25000, ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'], '07:00', '19:00', 1, 4],
  ['prestataire', 'demenagement', 'Déménagement avec camion et manutentionnaires', ['Cocody', 'Yopougon', 'Abobo', 'Marcory', 'Bingerville'], 50000, ['sam', 'dim', 'lun'], '06:00', '18:00', 1, 5],
]) {
  run(
    `INSERT INTO services (provider_id, kind, trade, title, communes, price_from, days, hours_from, hours_to, available_now, experience_years, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    users.artisan, s[0], s[1], s[2], JSON.stringify(s[3]), s[4], JSON.stringify(s[5]), s[6], s[7], s[8], s[9], 'Travail soigné, devis gratuit.',
  );
}

ensureAdmin();
run('UPDATE listings SET featured = 1 WHERE id IN (1, 4)');
console.log(`Données de démo créées : ${one('SELECT COUNT(*) n FROM listings').n} annonces, ${one('SELECT COUNT(*) n FROM products').n} articles, ${one('SELECT COUNT(*) n FROM services').n} services.`);
console.log(`Comptes de démo (mot de passe : ${PASSWORD}) :`);
console.log('  0701010101 Awa (déménage, Angré)   0502020202 Yao (locataire)   0103030303 Propriétaire');
console.log('  0704040404 Démarcheuse             0505050505 Artisan            0106060606 Vendeur matériaux');
