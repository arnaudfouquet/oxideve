const fs = require("fs");
const path = require("path");

// SITE_URL vit dans le .env racine, que seul server.js charge à l'exécution.
// `next build` ne le voyait pas : les pages pré-rendues gardaient
// http://localhost:3000 dans leurs canonical, og:url et JSON-LD.
if (!process.env.SITE_URL) {
  const rootEnv = path.resolve(__dirname, "..", ".env");
  if (fs.existsSync(rootEnv)) {
    const match = fs.readFileSync(rootEnv, "utf8").match(/^\s*SITE_URL\s*=\s*["']?([^"'\r\n]+)["']?\s*$/m);
    if (match) process.env.SITE_URL = match[1].trim();
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pas d'en-tête « X-Powered-By: Next.js ».
  poweredByHeader: false,
  // Le site n'utilise pas next/image : l'optimiseur reste coupé (voir aussi
  // createApp.js, qui ferme /_next/image).
  images: { unoptimized: true },
  // Titre, description et canonical dans le <head> pour tous les robots
  // (Google, Bing, robots des IA) au lieu d'être diffusés plus tard dans le body.
  htmlLimitedBots: /.*/,
};

module.exports = nextConfig;
