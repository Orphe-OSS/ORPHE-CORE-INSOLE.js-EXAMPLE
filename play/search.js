// One normalization for public names, folder paths and bilingual descriptions.
export function normalizeSearch(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s_-]+/g, '');
}
function texts(value) {
  if (Array.isArray(value)) return value.flatMap(texts);
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
  return value == null ? [] : [String(value)];
}
const aliases = { 'じゃんぷ': ['じゃんぷ', 'jump', '跳び'], 'ふたり': ['ふたり', '2人', '二人', 'two players'], '歩容': ['歩容', 'gait'], gait: ['歩容', 'gait'] };
export function matchesSearch(entry, query, additionalFields = []) {
  const fields = texts([entry.id, entry.path, entry.title, entry.value, entry.topics, entry.data, additionalFields]);
  const needle = normalizeSearch(query);
  if (!needle) return true;
  // Match each field separately so unrelated adjacent fields cannot create a folder name.
  if ([entry.id, entry.path].some(field => normalizeSearch(field).includes(needle))) return true;
  function contains(field, term) {
    const raw = String(term).normalize('NFKC').toLowerCase();
    // Preserve acronym searches such as LED without matching the tail of controlled.
    if (/^[a-z]+$/.test(raw)) return new RegExp('\\b' + raw + '\\b').test(String(field).normalize('NFKC').toLowerCase());
    return normalizeSearch(field).includes(normalizeSearch(term));
  }
  if (fields.some(field => contains(field, query))) return true;
  const terms = String(query).normalize('NFKC').trim().split(/\s+/);
  return terms.every(term => (aliases[normalizeSearch(term)] || [term]).some(word =>
    fields.some(field => contains(field, word))));
}
