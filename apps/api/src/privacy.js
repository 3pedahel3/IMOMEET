// Filtre anti-contournement : masque les coordonnées échangées dans la messagerie
// tant que le contact n'a pas été débloqué par paiement sur IMOMEET.

export const MASK = '[coordonnées masquées par IMOMEET]';

const PATTERNS = [
  // Emails
  /[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\sarobase\s)\s*[A-Z0-9.-]+\s*(?:\.|\sdot\s|\spoint\s)\s*[A-Z]{2,}/gi,
  // Liens de messageries / réseaux sociaux
  /\b(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|m\.me|instagram\.com|facebook\.com|fb\.com|tiktok\.com|snapchat\.com)\/\S*/gi,
  // Pseudos de type @quelquechose
  /(^|\s)@[A-Za-z0-9_.]{3,}/g,
  // Numéros de téléphone : 10 chiffres ou plus (format ivoirien), éventuellement séparés (espaces, points, tirets), avec ou sans +225 / 00225
  /(?:\+|00)?\d(?:[\s.\-/]*\d){9,}/g,
];

// Numéros écrits en toutes lettres (« zéro sept zéro sept … »)
const DIGIT_WORDS = 'z[ée]ro|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent';
const WORD_NUMBER = new RegExp(`(?:\\b(?:${DIGIT_WORDS})\\b[\\s,.-]*){6,}`, 'gi');

// Mots-clés indiquant une tentative de passer hors plateforme
const KEYWORDS = /\b(whats?app|watsap|wathsapp|telegram|signal|messenger|mon\s+num[ée]ro|mon\s+contact|appelle[- ]?moi|appelez[- ]?moi|joignable\s+au)\b/gi;

/**
 * Retourne { text, masked } : masked = true si des coordonnées ont été retirées.
 */
export function maskContacts(input) {
  let text = String(input ?? '');
  let masked = false;
  for (const re of [...PATTERNS, WORD_NUMBER]) {
    text = text.replace(re, (m, lead) => {
      masked = true;
      return (typeof lead === 'string' && /^\s$/.test(lead) ? lead : '') + MASK;
    });
  }
  const keywords = new RegExp(KEYWORDS.source, 'gi');
  if (keywords.test(text)) {
    masked = true;
    text = text.replace(new RegExp(KEYWORDS.source, 'gi'), '[hors plateforme]');
  }
  return { text, masked };
}
