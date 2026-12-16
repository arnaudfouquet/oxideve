/**
 * Nom de ville unique : « Ville » (première lettre de chaque mot en
 * majuscule), jamais « MONTPELLIER » ni « montpellier ». Les abréviations
 * internes (MTP, TLS) sont remplacées par le nom complet. « Distanciel » reste
 * tel quel : c'est le lieu des sessions à distance.
 */
const CITY_ALIASES = {
  mtp: "Montpellier",
  tls: "Toulouse",
  toulouse: "Toulouse",
  montpellier: "Montpellier",
  distanciel: "Distanciel",
  visio: "Distanciel",
};

// Mots qui restent en minuscules à l'intérieur d'un nom (Saint-Jean-de-Védas).
const LOWERCASE_WORDS = new Set(["de", "du", "des", "la", "le", "les", "sur", "sous", "en", "d", "l"]);

function capitalizeWord(word, isFirst) {
  const lower = word.toLowerCase();
  if (!isFirst && LOWERCASE_WORDS.has(lower)) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function normalizeCityName(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";

  const alias = CITY_ALIASES[text.toLowerCase()];
  if (alias) return alias;

  // Mots séparés par espace, tiret ou apostrophe : chacun passe en « Xxxx ».
  let index = 0;
  return text
    .toLowerCase()
    .split(/(\s+|-|'|’)/)
    .map((part) => {
      if (!part || /^(\s+|-|'|’)$/.test(part)) return part;
      const isFirst = index === 0;
      index += 1;
      return capitalizeWord(part, isFirst);
    })
    .join("");
}

module.exports = { normalizeCityName };
