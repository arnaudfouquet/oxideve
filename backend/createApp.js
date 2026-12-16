const path = require("path");
const express = require("express");
const helmet = require("helmet");
const { apiLimiter, sanitizeInputs } = require("./middleware/security");
const { adminAuth } = require("./middleware/adminAuth");
const { requestLogger } = require("./middleware/requestLogger");
const { createApiRouter } = require("./routes/api");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
// Anciennes adresses du site WordPress (oxideve.com) -> pages du nouveau site.
const legacyRedirects = require("./data/legacy-redirects.json");

// Pages jamais indexées, quel que soit le domaine.
const PRIVATE_PATHS = /^\/(admin|api|dossier|auto-evaluation|bulletin-inscription|retours|outils|uploads\/(documents|retours))(\/|$)/;

/** Seul le domaine de production est indexable (la préprod dev.oxideve.com ne l'est pas). */
function isIndexableHost(req) {
  if (process.env.ALLOW_INDEXING === "true") return true;
  if (process.env.ALLOW_INDEXING === "false") return false;
  return /^(www\.)?oxideve\.com$/i.test(req.hostname || "");
}

function createBackendApp({ handle }) {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(requestLogger);
  // Aucun chemin légitime ne contient « // » : on coupe court (contournement de
  // garde par /api//admin/...).
  app.use((req, res, next) => {
    if (req.path.includes("//")) {
      return res.status(404).json({ error: "Ressource introuvable." });
    }
    return next();
  });
  // L'optimiseur d'images de Next n'est pas utilisé (balises <img> simples) et
  // concentre les failles connues de Next 15.5 : on le ferme.
  app.use("/_next/image", (_req, res) => res.status(404).end());
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use((req, res, next) => {
    const target = legacyRedirects[req.path.replace(/\/+$/, "") || "/"];
    if (target && req.method === "GET") return res.redirect(301, target);
    if (!isIndexableHost(req) || PRIVATE_PATHS.test(req.path)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    return next();
  });
  app.use(express.json({ limit: "250kb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use(sanitizeInputs);
  app.use("/api", apiLimiter);
  app.use("/api/admin", adminAuth);
  app.use("/admin", adminAuth);
  app.use("/uploads", express.static(path.join(__dirname, "uploads")));

  app.get("/health", async (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "oxideve",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api", createApiRouter());

  app.all("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }

    return handle(req, res);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = {
  createBackendApp,
};
