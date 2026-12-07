/**
 * Modalités pédagogiques, reprises mot pour mot des programmes : « Moyens
 * permettant d'apprécier les résultats : A l'issue de cette formation… » peut
 * faire huit lignes. Les éléments courts restent affichés ; les longs se
 * réduisent à un intitulé court qui se déplie au clic (sans JavaScript).
 */

/* Intitulés courts des rubriques récurrentes des programmes. */
const SHORT_LABELS: [RegExp, string][] = [
  [/^moyens permettant d.appr[ée]cier/i, "Évaluation"],
  [/^appr[ée]ciation des r[ée]sultats/i, "Évaluation"],
  [/^modalit[ée] d.[ée]valuation/i, "Évaluation"],
  [/^moyens permettant de suivre/i, "Suivi de la formation"],
  [/^suivi de l.ex[ée]cution/i, "Suivi de la formation"],
  [/^tenue/i, "Tenue et équipement"],
  [/^mat[ée]riel/i, "Matériel nécessaire"],
  [/^intervenant/i, "Intervenants"],
  [/^modalit[ée]s? de mise en/i, "Mise en œuvre"],
];

/** Au-delà, l'élément est replié derrière son intitulé. */
const MAX_VISIBLE_LENGTH = 70;

function split(item: string) {
  const colon = item.indexOf(":");
  const rawLabel = colon > 0 && colon < 80 ? item.slice(0, colon).trim() : "";
  const body = rawLabel ? item.slice(colon + 1).trim() : item;
  const short = SHORT_LABELS.find(([pattern]) => pattern.test(item))?.[1];
  return { label: short || rawLabel, body };
}

export function ModalityList({ items }: { items: string[] }) {
  // Deux éléments peuvent partager l'intitulé court « Évaluation » : on les regroupe.
  const groups: { label: string; bodies: string[] }[] = [];
  const short: string[] = [];

  for (const item of items) {
    if (item.length <= MAX_VISIBLE_LENGTH) {
      short.push(item);
      continue;
    }
    const { label, body } = split(item);
    // Sans intitulé, rien à afficher en titre : l'élément reste visible.
    if (!label) {
      short.push(item);
      continue;
    }
    const group = groups.find((entry) => entry.label === label);
    if (group) group.bodies.push(body);
    else groups.push({ label, bodies: [body] });
  }

  return (
    <>
      {short.length ? (
        <ul>
          {short.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {groups.map((group) => (
        <details className="fd-modality" key={group.label}>
          <summary>{group.label}</summary>
          {group.bodies.map((body) => (
            <p key={body}>{body}</p>
          ))}
        </details>
      ))}
    </>
  );
}
