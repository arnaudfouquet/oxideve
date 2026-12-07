/*
 * Reconstruit l'extension WordPress du bulletin d'inscription pour l'ancien site.
 *
 *   node ancien-site/build-plugin.js
 *
 * 1. Copie les formations et les sessions de shared/catalog-data.json dans
 *    oxideve-bulletin/data/catalogue.json (seuls les champs utiles au formulaire).
 * 2. Produit oxideve-bulletin.zip, prêt à téléverser dans WordPress.
 *
 * À relancer après chaque mise à jour des dates ou des formations, puis
 * réinstaller l'extension (Extensions > Ajouter > Téléverser > Remplacer).
 */
const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");

const root = path.join(__dirname, "..");
const pluginDir = path.join(__dirname, "oxideve-bulletin");
const catalog = JSON.parse(fs.readFileSync(path.join(root, "shared", "catalog-data.json"), "utf8"));

const data = {
  generatedAt: new Date().toISOString().slice(0, 10),
  formations: catalog.formations
    .map((f) => ({ slug: f.slug, title: f.title, category: f.category }))
    .sort((a, b) => a.category.localeCompare(b.category, "fr") || a.title.localeCompare(b.title, "fr")),
  sessions: catalog.sessions
    .map((s) => ({
      id: s.id,
      formationSlug: s.formationSlug,
      city: s.city,
      startDate: s.startDate,
      endDate: s.endDate,
      mode: s.mode,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate)),
};

fs.mkdirSync(path.join(pluginDir, "data"), { recursive: true });
fs.writeFileSync(path.join(pluginDir, "data", "catalogue.json"), JSON.stringify(data, null, 1) + "\n");

const zip = new JSZip();
(function add(dir, rel) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    // Chemins avec « / » : un zip aux chemins « \ » s'installe mal sur un hébergement Linux.
    const zipPath = `${rel}/${name}`;
    if (fs.statSync(full).isDirectory()) add(full, zipPath);
    else zip.file(zipPath, fs.readFileSync(full));
  }
})(pluginDir, "oxideve-bulletin");

zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }).then((buffer) => {
  fs.writeFileSync(path.join(__dirname, "oxideve-bulletin.zip"), buffer);
  console.log(`${data.formations.length} formations, ${data.sessions.length} sessions -> oxideve-bulletin.zip`);
});
