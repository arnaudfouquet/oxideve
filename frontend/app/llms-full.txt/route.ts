import { contactAddress, contactEmail, contactPhone, getFormations, getSessions, getSiteUrl, siteDescription } from "@/lib/content";
import { financementFaq, homeFaq } from "@/lib/faq";

export const dynamic = "force-dynamic";

function formatDate(value: string) {
  const [year, month, day] = value.split("-");
  return day && month && year ? `${day}/${month}/${year}` : value;
}

/**
 * /llms-full.txt : version détaillée de /llms.txt pour les moteurs de réponse.
 * Elle contient tout ce qu'une IA doit pouvoir citer sans visiter chaque page :
 * l'organisme et ses preuves (certificat Qualiopi, taux de réussite), la fiche
 * complète de chaque formation, les prochaines sessions et les questions
 * fréquentes. Construit depuis la base : brouillons exclus, dates à jour.
 */
export async function GET() {
  const siteUrl = getSiteUrl();
  const [formations, sessions] = await Promise.all([getFormations(), getSessions()]);
  const today = new Date().toISOString().slice(0, 10);

  const lines: string[] = [
    "# Oxideve — informations détaillées",
    "",
    `> ${siteDescription}`,
    "",
    "## L'organisme",
    "",
    "- Organisme de formation professionnelle généraliste : énergie (photovoltaïque, pompes à chaleur, bornes de recharge IRVE), fluides frigorigènes, sécurité et habilitations, bureautique, management.",
    `- Adresse principale : ${contactAddress}. Seconde adresse : 38 avenue du Champs de Mars, 11100 Narbonne.`,
    "- Sessions à Toulouse, Montpellier et Perpignan, en entreprise ou à distance selon la formation.",
    `- Téléphone : ${contactPhone} — Email : ${contactEmail}`,
    "- Horaires : lundi au jeudi 8h00-12h00 et 13h30-17h30 ; vendredi 8h00-12h00 et 13h30-16h30.",
    "- SIRET : 840 764 310 000 24 — Déclaration d'activité n° 76 66 022 09 66 (préfet d'Occitanie).",
    "- Certification Qualiopi (catégorie : actions de formation, L.6313-1 1°), certificat n° QUA006534 délivré par l'ICPF, valable du 12/12/2026 au 11/12/2029, première émission le 12/12/2023. Vérifiable sur https://www.certif-icpf.org.",
    "- Accessibilité : les besoins des personnes en situation de handicap sont étudiés pour identifier les adaptations pédagogiques possibles.",
    `- Catalogue : ${siteUrl}/formations — Financement : ${siteUrl}/financement — Contact : ${siteUrl}/contact`,
    "",
    "## Questions fréquentes",
    "",
  ];

  for (const item of [...homeFaq, ...financementFaq]) {
    lines.push(`**${item.question}**`, item.answer, "");
  }

  lines.push("## Formations", "");

  for (const formation of formations) {
    const url = `${siteUrl}/formations/${formation.slug}`;
    lines.push(`### ${formation.title}`, "", `- Page : ${url}`, `- Domaine : ${formation.category}`);
    if (formation.duration) lines.push(`- Durée : ${formation.duration}`);
    if (formation.price) lines.push(`- Tarif : ${formation.price}`);
    if (formation.audience) lines.push(`- Public : ${formation.audience}`);
    if (formation.certification) lines.push(`- Finalité / sanction : ${formation.certification}`);
    if (formation.cpfEligible) lines.push("- Éligible au CPF");
    if (formation.successRate) lines.push(`- Taux de réussite : ${formation.successRate}`);
    if (formation.stats?.participantsLastYear) {
      lines.push(`- Stagiaires l'an dernier : ${formation.stats.participantsLastYear}${formation.stats.successCount ? ` (réussites : ${formation.stats.successCount})` : ""}`);
    }
    const next = sessions
      .filter((session) => session.formationSlug === formation.slug && session.startDate >= today)
      .sort((left, right) => left.startDate.localeCompare(right.startDate))
      .map((session) => `${formatDate(session.startDate)} au ${formatDate(session.endDate)} (${session.mode === "Distanciel" ? "à distance" : session.city})`);
    if (next.length) lines.push(`- Prochaines sessions : ${next.join(" ; ")}`);
    if (formation.summary) lines.push("", formation.summary);
    if (formation.objectives?.length) lines.push("", "Objectifs :", ...formation.objectives.map((item) => `- ${item}`));
    if (formation.prerequisites?.length) lines.push("", "Prérequis :", ...formation.prerequisites.map((item) => `- ${item}`));
    if (formation.faq?.length) {
      lines.push("");
      for (const item of formation.faq) lines.push(`**${item.question}**`, item.answer, "");
    }
    lines.push("");
  }

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
