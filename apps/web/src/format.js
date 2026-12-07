export const fcfa = (n) => (n === null || n === undefined ? '—' : `${Number(n).toLocaleString('fr-FR')} FCFA`);

export const date = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : `${d.replace(' ', 'T')}Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

export const time = (d) => (d ? new Date(`${d.replace(' ', 'T')}Z`).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

export function daysUntil(d) {
  if (!d) return null;
  const diff = Math.ceil((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);
  return diff;
}

export function moveOutLabel(d) {
  const n = daysUntil(d);
  if (n === null) return '';
  if (n < 0) return 'Déjà libéré';
  if (n === 0) return 'Libre aujourd\'hui';
  if (n < 7) return `Libre dans ${n} jour${n > 1 ? 's' : ''}`;
  if (n < 31) return `Libre dans ${Math.round(n / 7)} semaine${n >= 14 ? 's' : ''}`;
  return `Libre dans ${Math.round(n / 30)} mois`;
}

export const priceSuffix = (kind) => (kind === 'vente' ? '' : ' / mois');
