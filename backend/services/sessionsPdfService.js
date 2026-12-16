const PDFDocument = require("pdfkit");
const {
  BLUE,
  MUTED,
  NAVY,
  PAGE_MARGINS,
  applyPageFrame,
  drawDocumentTitle,
  drawSectionTitle,
  formatDate,
} = require("./pdfTheme");

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

function parts(value) {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return { year, month, day };
}

function dayLabel(day) {
  return day === 1 ? "1er" : String(day);
}

/** « le 22 janvier 2027 », « du 19 au 21 janvier 2027 », « du 30 janvier au 2 février 2027 ». */
function formatDateRange(startDate, endDate) {
  const start = parts(startDate);
  const end = parts(endDate || startDate);

  if (start.year === end.year && start.month === end.month && start.day === end.day) {
    return `le ${dayLabel(start.day)} ${MONTHS[start.month - 1]} ${start.year}`;
  }
  if (start.year === end.year && start.month === end.month) {
    return `du ${dayLabel(start.day)} au ${dayLabel(end.day)} ${MONTHS[end.month - 1]} ${end.year}`;
  }
  if (start.year === end.year) {
    return `du ${dayLabel(start.day)} ${MONTHS[start.month - 1]} au ${dayLabel(end.day)} ${MONTHS[end.month - 1]} ${end.year}`;
  }
  return `du ${dayLabel(start.day)} ${MONTHS[start.month - 1]} ${start.year} au ${dayLabel(end.day)} ${MONTHS[end.month - 1]} ${end.year}`;
}

function priceLabel(formation) {
  return String(formation.price || "").replace(/\s*EUR\b/i, " €");
}

/**
 * PDF « Calendrier des sessions » : toutes les formations avec leurs dates et
 * leurs lieux, dans la charte Oxideve (bannière et mentions légales sur chaque
 * page), du même type que le PDF des dates fourni par l'équipe.
 * Les sessions déjà terminées restent listées, en gris. Les formations en
 * brouillon sont exclues. Retourne une Promise<Buffer>.
 */
function generateSessionsPdf(formations, sessions) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        margins: PAGE_MARGINS,
        info: { Title: "Calendrier des sessions", Author: "Oxideve" },
      });
      const chunks = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      applyPageFrame(doc);

      const today = new Date().toISOString().slice(0, 10);
      const published = formations.filter((formation) => formation.published !== false);
      const bySlug = new Map(published.map((formation) => [formation.slug, formation]));

      const groups = new Map();
      for (const session of sessions) {
        if (!bySlug.has(session.formationSlug)) continue;
        const list = groups.get(session.formationSlug) || [];
        list.push(session);
        groups.set(session.formationSlug, list);
      }

      // Formations classées par leur prochaine date (les passées en dernier).
      const ordered = [...groups.entries()]
        .map(([slug, list]) => {
          const sorted = [...list].sort((left, right) => left.startDate.localeCompare(right.startDate) || left.city.localeCompare(right.city, "fr"));
          const upcoming = sorted.find((session) => session.endDate >= today);
          return { formation: bySlug.get(slug), sessions: sorted, sortKey: upcoming ? upcoming.startDate : `9${sorted[0].startDate}` };
        })
        .sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.formation.title.localeCompare(right.formation.title, "fr"));

      const total = ordered.reduce((sum, item) => sum + item.sessions.length, 0);

      drawDocumentTitle(doc, "Calendrier des sessions", `Mis à jour le ${formatDate(new Date())}`);

      if (!ordered.length) {
        doc.fillColor(MUTED).fontSize(11).font("Helvetica").text("Aucune session planifiée pour le moment.");
      } else {
        doc
          .fillColor(MUTED)
          .fontSize(9.5)
          .font("Helvetica")
          .text(`${ordered.length} formation${ordered.length > 1 ? "s" : ""} · ${total} session${total > 1 ? "s" : ""}`);
      }

      for (const { formation, sessions: list } of ordered) {
        const price = priceLabel(formation);
        drawSectionTitle(doc, `${formation.title}${price ? ` : ${price}` : ""}`);
        doc.fillColor(MUTED).fontSize(9).font("Helvetica").text(formation.durationDetails || formation.duration || "", { lineGap: 1 });
        doc.moveDown(0.3);

        for (const session of list) {
          const past = session.endDate < today;
          const place = session.mode === "Distanciel" ? "À distance (visio)" : session.city;

          // Évite de couper une ligne en bas de page.
          if (doc.y + 18 > doc.page.height - doc.page.margins.bottom) doc.addPage();

          // Deux textes posés sur la même ligne de base : le mode « continued »
          // de pdfkit décale la seconde police verticalement.
          const left = doc.page.margins.left;
          const top = doc.y;
          const label = `${place} : `;

          // Le lieu (gras) et la date (normal) n'ont pas la même hauteur de
          // police : on décale la date de la différence des ascendantes pour
          // que les deux textes partagent la même ligne de base.
          doc.fillColor(past ? MUTED : BLUE).fontSize(10.5).font("Helvetica-Bold");
          const labelWidth = doc.widthOfString(label);
          const labelAscent = (doc._font.ascender * 10.5) / 1000;
          const lineHeight = doc.currentLineHeight();
          doc.text(label, left, top, { lineBreak: false });
          doc.fillColor(past ? MUTED : NAVY).font("Helvetica").fontSize(10.5);
          const dateAscent = (doc._font.ascender * 10.5) / 1000;
          doc.text(
            `${formatDateRange(session.startDate, session.endDate)}${past ? " (terminée)" : ""}`,
            left + labelWidth,
            top + (labelAscent - dateAscent),
            { lineBreak: false },
          );
          doc.x = left;
          doc.y = top + lineHeight + 3;
        }
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = { generateSessionsPdf, formatDateRange };
