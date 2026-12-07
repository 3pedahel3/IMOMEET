// Test de bout en bout du parcours principal IMOMEET (base SQLite temporaire, paiement simulé).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imomeet-'));
process.env.DB_FILE = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.PAYMENT_PROVIDER = 'simulation';

const { createApp } = await import('../src/app.js');
const { maskContacts } = await import('../src/privacy.js');

let server;
let base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  process.env.API_PUBLIC_URL = base;
});
after(() => server.close());

async function api(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

async function pay(payment) {
  // Simule le clic « Payer avec Wave » sur la page de paiement
  const tx = payment.payment_url.split('/').pop();
  const res = await fetch(`${base}/api/payments/simulate/${tx}`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'method=Wave', redirect: 'manual',
  });
  assert.equal(res.status, 303);
}

test('masquage des coordonnées', () => {
  for (const s of ['appelle moi au 07 07 07 07 07', 'mon mail: test@gmail.com', 'wa.me/2250707070707', '+225 0102030405', 'zéro sept zéro sept un deux trois quatre']) {
    assert.equal(maskContacts(s).masked, true, s);
  }
  for (const s of ['Le loyer est de 150 000 FCFA', 'Visite le 07/12/2026 à 10h', 'Il y a 3 chambres et 2 douches']) {
    assert.equal(maskContacts(s).masked, false, s);
  }
});

test('parcours complet : annonce de déménagement, messagerie, déblocage, reprise de caution', async () => {
  const sortant = await api('POST', '/api/auth/register', { name: 'Awa Koné', phone: '0701010101', password: 'secret12' });
  assert.equal(sortant.status, 201);
  const entrant = await api('POST', '/api/auth/register', { name: 'Yao K', phone: '0502020202', password: 'secret12' });
  const A = sortant.data.token;
  const B = entrant.data.token;

  // Publication de l'annonce de déménagement
  const created = await api('POST', '/api/listings', {
    kind: 'demenagement', title: 'Je quitte mon 3 pièces', property_type: 'appartement', commune: 'Cocody', quartier: 'Angré',
    price: 250000, deposit_months: 2, bedrooms: 2, features: ['climatisation', 'parking'], move_out_date: '2027-01-15',
    landlord_name: 'M. Ahoua', landlord_phone: '0709090909', virtual_tour_url: 'https://example.com/visite.mp4', virtual_tour_price: 1500,
  }, A);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const id = created.data.id;
  assert.equal(created.data.deposit_amount, 500000);

  // Recherche par commune + équipement + prix
  const search = await api('GET', '/api/listings?commune=Cocody&features=climatisation&max_price=300000');
  assert.equal(search.data.total, 1);
  assert.equal((await api('GET', '/api/listings?commune=Yopougon')).data.total, 0);

  // Fiche vue par l'entrant : pas de coordonnées, pas de visite
  const detail = await api('GET', `/api/listings/${id}`, null, B);
  assert.equal(detail.data.contact_unlocked, false);
  assert.equal(detail.data.virtual_tour_url, undefined);
  assert.equal(detail.data.landlord_phone, undefined);
  assert.equal(detail.data.owner.pseudo.startsWith('Membre-'), true);
  assert.equal(JSON.stringify(detail.data).includes('0701010101'), false);
  assert.equal((await api('GET', `/api/listings/${id}/contact`, null, B)).status, 402);

  // Messagerie anonyme : le numéro est masqué
  const conv = await api('POST', '/api/conversations', { context_type: 'listing', context_id: id, message: 'Bonjour, mon numéro est 05 02 02 02 02' }, B);
  assert.equal(conv.status, 201);
  assert.equal(conv.data.message.masked, true);
  assert.equal(conv.data.message.body.includes('05 02'), false);
  const inbox = await api('GET', '/api/conversations', null, A);
  assert.equal(inbox.data[0].unread, 1);

  // Paiement du déblocage du contact
  const p = await api('POST', '/api/payments', { purpose: 'contact_unlock', context_type: 'listing', context_id: id }, B);
  assert.equal(p.status, 201);
  assert.equal(p.data.amount, 2000);
  await pay(p.data);
  assert.equal((await api('GET', `/api/payments/${p.data.id}`, null, B)).data.status, 'paid');
  const contact = await api('GET', `/api/listings/${id}/contact`, null, B);
  assert.equal(contact.data.phone, '+2250701010101');

  // Visite virtuelle payante
  const vt = await api('POST', '/api/payments', { purpose: 'virtual_tour', context_type: 'listing', context_id: id }, B);
  assert.equal(vt.data.amount, 1500);
  await pay(vt.data);
  assert.equal((await api('GET', `/api/listings/${id}`, null, B)).data.virtual_tour_url, 'https://example.com/visite.mp4');

  // Reprise du logement avec accord du propriétaire
  const t = await api('POST', `/api/takeovers/listing/${id}`, { message: 'Je suis intéressé' }, B);
  assert.equal(t.status, 201);
  assert.equal((await api('POST', `/api/takeovers/${t.data.id}/pay`, {}, B)).status, 409);
  const acc = await api('POST', `/api/takeovers/${t.data.id}/accept`, {}, A);
  assert.equal(acc.data.status, 'acceptee');
  const token = acc.data.landlord_link.split('/').pop();
  const landlordView = await api('GET', `/api/landlord/${token}`);
  assert.equal(landlordView.data.new_tenant.name, 'Yao K');
  assert.equal((await api('POST', `/api/landlord/${token}/decision`, { approve: true })).data.status, 'approuvee');
  const caution = await api('POST', `/api/takeovers/${t.data.id}/pay`, {}, B);
  assert.equal(caution.data.amount, 500000);
  await pay(caution.data);
  const seq = await api('GET', `/api/takeovers/${t.data.id}`, null, B);
  assert.equal(seq.data.status, 'caution_sequestree');
  assert.equal(seq.data.payout_amount, 475000);
  const fin = await api('POST', `/api/takeovers/${t.data.id}/confirm-keys`, {}, B);
  assert.equal(fin.data.status, 'finalisee');
  assert.equal((await api('GET', `/api/listings/${id}`, null, A)).data.status, 'louee');
});

test('marketplace et artisans', async () => {
  const v = await api('POST', '/api/auth/register', { name: 'Vendeur', phone: '0106060606', password: 'secret12', role: 'vendeur' });
  const prod = await api('POST', '/api/products', { title: 'Ciment', category: 'ciment', price: 5200, commune: 'Yopougon' }, v.data.token);
  assert.equal(prod.status, 201);
  assert.equal((await api('GET', '/api/products?category=ciment')).data.length, 1);

  const ar = await api('POST', '/api/auth/register', { name: 'Koffi', phone: '0505050505', password: 'secret12', role: 'artisan' });
  const s = await api('POST', '/api/services', { trade: 'plombier', title: 'Plombier', communes: ['Cocody'], days: ['lun', 'sam'], hours_from: '08:00', hours_to: '17:00' }, ar.data.token);
  assert.equal(s.status, 201);
  assert.equal((await api('GET', '/api/services?trade=plombier&commune=Cocody&available=1')).data.length, 1);
  await api('PATCH', `/api/services/${s.data.id}`, { available_now: false }, ar.data.token);
  assert.equal((await api('GET', '/api/services?trade=plombier&available=1')).data.length, 0);
});
