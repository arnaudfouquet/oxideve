/**
 * Aligne les SESSIONS de la base sur shared/catalog-data.json, sans toucher aux
 * fiches formations (contrairement à SEED_FORCE=true npm run db:seed, qui
 * écraserait aussi les corrections faites dans l'admin).
 *
 *   npm run db:sync-sessions                         ajoute / met à jour les sessions du fichier
 *                                                    et uniformise les noms de ville
 *   SESSIONS_REPLACE=true npm run db:sync-sessions   supprime en plus TOUTES les autres sessions
 *
 * À lancer avec SESSIONS_REPLACE=true une seule fois, quand le planning est
 * remplacé (nouveau PDF des dates). Ne pas l'ajouter à la commande de
 * déploiement : chaque déploiement supprimerait les sessions saisies dans l'admin.
 * Les inscriptions liées à une session supprimée sont conservées (leur session
 * passe à « non planifiée »).
 */
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { loadDotEnv } = require("./loadDotEnv");
const { normalizeCityName } = require("../services/cityName");

async function main() {
  loadDotEnv(path.join(__dirname, "..", "..", ".env"));

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to sync the sessions");
  }

  const replace = process.env.SESSIONS_REPLACE === "true";
  const { sessions } = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "catalog-data.json"), "utf8"));
  const prisma = new PrismaClient();

  try {
    const knownSlugs = new Set((await prisma.formation.findMany({ select: { slug: true } })).map((item) => item.slug));
    let upserted = 0;

    for (const session of sessions) {
      if (!knownSlugs.has(session.formationSlug)) {
        console.warn(`Formation absente de la base, session ignorée : ${session.id}`);
        continue;
      }

      const data = {
        formationSlug: session.formationSlug,
        city: normalizeCityName(session.city),
        startDate: new Date(session.startDate),
        endDate: new Date(session.endDate),
        mode: session.mode,
        source: "catalog",
      };
      await prisma.session.upsert({ where: { id: session.id }, create: { id: session.id, ...data }, update: data });
      upserted += 1;
    }

    let removed = 0;
    if (replace) {
      const result = await prisma.session.deleteMany({ where: { id: { notIn: sessions.map((session) => session.id) } } });
      removed = result.count;
    }

    // Un seul format de ville pour toutes les sessions restantes.
    let renamed = 0;
    for (const row of await prisma.session.findMany({ select: { id: true, city: true } })) {
      const clean = normalizeCityName(row.city);
      if (clean && clean !== row.city) {
        await prisma.session.update({ where: { id: row.id }, data: { city: clean } });
        renamed += 1;
      }
    }

    console.log(
      `${upserted} session(s) du fichier appliquée(s)` +
        (replace ? `, ${removed} autre(s) supprimée(s)` : " (autres sessions conservées : SESSIONS_REPLACE=true pour les supprimer)") +
        `, ${renamed} ville(s) uniformisée(s).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Session sync failed", error);
  process.exit(1);
});
