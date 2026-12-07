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
process.env.ADMIN_PHONE = '0700000000';
process.env.ADMIN_PASSWORD = 'admin-test-123';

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

test('administration : signalement, suspension, tarifs, reversement de caution, notifications', async () => {
  const admin = (await api('POST', '/api/auth/login', { phone: '0700000000', password: 'admin-test-123' })).data;
  assert.equal(admin.user.is_admin, 1);
  const A = admin.token;
  const user = await api('POST', '/api/auth/register', { name: 'Fraudeur', phone: '0708080808', password: 'secret12', role: 'demarcheur' });
  const victim = await api('POST', '/api/auth/register', { name: 'Victime', phone: '0709080808', password: 'secret12' });
  assert.equal((await api('GET', '/api/admin/stats', null, user.data.token)).status, 403);

  const l = await api('POST', '/api/listings', { kind: 'location', title: 'Faux appart', property_type: 'studio', commune: 'Plateau', price: 50000 }, user.data.token);
  const rep = await api('POST', '/api/reports', { target_type: 'listing', target_id: l.data.id, reason: 'arnaque', details: 'Demande un acompte' }, victim.data.token);
  assert.equal(rep.status, 201);

  const stats = await api('GET', '/api/admin/stats', null, A);
  assert.equal(stats.status, 200);
  assert.ok(stats.data.reports_open >= 1);
  assert.ok(stats.data.escrow.payouts_pending >= 475000);

  const reports = await api('GET', '/api/admin/reports', null, A);
  const r = reports.data.find((x) => x.target_id === l.data.id);
  assert.equal(r.target.label, 'Faux appart');
  await api('PATCH', `/api/admin/reports/${r.id}`, { status: 'traite', action: 'suspend_target', admin_note: 'Annonce frauduleuse' }, A);
  assert.equal((await api('GET', `/api/listings/${l.data.id}`, null, victim.data.token)).status, 404);
  const notif = await api('GET', '/api/notifications', null, victim.data.token);
  assert.ok(notif.data.items.some((n) => n.type === 'moderation'));

  // Suspension d'un compte : il ne peut plus se connecter
  await api('PATCH', `/api/admin/users/${user.data.user.id}`, { status: 'suspended' }, A);
  assert.equal((await api('POST', '/api/auth/login', { phone: '0708080808', password: 'secret12' })).status, 403);
  assert.equal((await api('GET', '/api/auth/me', null, user.data.token)).status, 401);

  // Tarifs modifiables
  const set = await api('PUT', '/api/admin/settings', { fees: { contact_listing: 2500 } }, A);
  assert.equal(set.data.fees.contact_listing, 2500);
  assert.equal((await api('GET', '/api/meta')).data.fees.contact_listing, 2500);

  // Reversement de la caution de la reprise finalisée du premier test
  const pending = await api('GET', '/api/admin/takeovers?payout=pending', null, A);
  assert.equal(pending.data.length, 1);
  const payout = await api('POST', `/api/admin/takeovers/${pending.data[0].id}/payout`, { reference: 'OM-123456' }, A);
  assert.equal(payout.status, 200);
  assert.equal((await api('GET', '/api/admin/takeovers?payout=pending', null, A)).data.length, 0);
  assert.ok((await api('GET', '/api/admin/logs', null, A)).data.length >= 3);
});
