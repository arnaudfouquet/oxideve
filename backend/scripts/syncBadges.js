/**
 * Aligne les badges de qualification (QualiPV, QualiPAC, Recharge+ elec) des
 * formations de la base sur shared/catalog-data.json, sans toucher au reste des
 * fiches. À lancer une fois en production après le passage aux logos 2027 :
 *
 *   npm run db:sync-badges
 */
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { loadDotEnv } = require("./loadDotEnv");

async function main() {
  loadDotEnv(path.join(__dirname, "..", "..", ".env"));

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to sync the badges");
  }

  const { formations } = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "..", "shared", "catalog-data.json"), "utf8"),
  );
  const prisma = new PrismaClient();

  try {
    let updated = 0;

    for (const formation of formations.filter((item) => item.rgeBadge)) {
      const result = await prisma.formation.updateMany({
        where: { slug: formation.slug },
        data: { rgeBadge: formation.rgeBadge },
      });
      updated += result.count;
    }

    console.log(`${updated} formation(s) mise(s) à jour avec les badges 2027.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
