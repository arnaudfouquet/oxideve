import { contactAddress, contactEmail, contactPhone, getFormations, getSessions, getSiteUrl, siteDescription } from "@/lib/content";

export const dynamic = "force-dynamic";

function formatDate(value: string) {
  const [year, month, day] = value.split("-");
  return day && month && year ? `${day}/${month}/${year}` : value;
}

/**
 * /llms.txt : résumé en texte brut de l'organisme et du catalogue, pour les
 * moteurs de réponse (ChatGPT, Perplexity, Claude…). Construit depuis la base :
 * les brouillons n'y figurent pas, les dates sont toujours à jour.
 */
export async function GET() {
  const siteUrl = getSiteUrl();
  const [formations, sessions] = await Promise.all([getFormations(), getSessions()]);
  const today = new Date().toISOString().slice(0, 10);

  const byCategory = new Map<string, typeof formations>();
  for (const formation of formations) {
    const list = byCategory.get(formation.category) || [];
    list.push(formation);
    byCategory.set(formation.category, list);
  }

  const lines: string[] = [
    "# Oxideve",
    "",
    `> ${siteDescription}`,
    "",
    "Organisme de formation professionnelle certifié Qualiopi (actions de formation), basé à Toulouse.",
    `- Adresse : ${contactAddress}`,
    `- Téléphone : ${contactPhone}`,
    `- Email : ${contactEmail}`,
    "- SIRET : 840 764 310 000 24 — Déclaration d'activité n° 76 66 022 09 66 (préfet d'Occitanie)",
    `- Catalogue : ${siteUrl}/formations`,
    `- Financement (OPCO, FAF, entreprise) : ${siteUrl}/financement`,
    `- Contact : ${siteUrl}/contact`,
    `- Version détaillée (FAQ, certificat Qualiopi, fiches complètes) : ${siteUrl}/llms-full.txt`,
    "",
  ];

  for (const [category, list] of byCategory) {
    lines.push(`## ${category}`, "");
    for (const formation of list) {
      const next = sessions
        .filter((session) => session.formationSlug === formation.slug && session.startDate >= today)
        .sort((left, right) => left.startDate.localeCompare(right.startDate))
        .slice(0, 3)
        .map((session) => `${formatDate(session.startDate)} (${session.mode === "Distanciel" ? "à distance" : session.city})`);
      const facts = [formation.duration, formation.price, formation.certification].filter(Boolean).join(" ; ");
      lines.push(
        `- [${formation.title}](${siteUrl}/formations/${formation.slug}) : ${facts}${next.length ? ` ; prochaines sessions : ${next.join(", ")}` : ""}`,
      );
    }
    lines.push("");
  }

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
