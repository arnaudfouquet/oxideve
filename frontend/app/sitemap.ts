import type { MetadataRoute } from "next";
import { getFormations, getPublishedArticles, getSiteUrl } from "@/lib/content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  // L'espace d'administration n'a rien à faire dans un sitemap public.
  const routes = [
    "",
    "/qui-sommes-nous",
    "/formations",
    "/financement",
    "/actualites",
    "/contact",
    "/mentions-legales",
    "/politique-confidentialite",
  ];

  // Formations de la base, brouillons et formations supprimées exclus.
  const formations = await getFormations();
  const formationRoutes = formations.map((formation) => `/formations/${formation.slug}`);

  // Seuls les articles publiés ET référençables entrent dans le sitemap.
  const articles = await getPublishedArticles();
  const articleRoutes = articles
    .filter((article) => article.indexable !== false)
    .map((article) => `/actualites/${article.slug}`);

  // Date de dernière modification : celle de la formation en base, la date de publication pour un article.
  // Pas de date pour les pages fixes : une date inventée ferait perdre sa valeur au signal.
  const lastModified = new Map<string, string>();
  for (const formation of formations) {
    if (formation.updatedAt) lastModified.set(`/formations/${formation.slug}`, formation.updatedAt);
  }
  for (const article of articles) {
    lastModified.set(`/actualites/${article.slug}`, article.publishedAt);
  }
  const newestFormation = formations.map((formation) => formation.updatedAt || "").sort().pop();
  if (newestFormation) lastModified.set("/formations", newestFormation);

  return [...routes, ...formationRoutes, ...articleRoutes].map((route) => ({
    url: `${siteUrl}${route}`,
    ...(lastModified.get(route) ? { lastModified: lastModified.get(route) } : {}),
  }));
}
