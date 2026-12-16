import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getSiteUrl } from "@/lib/content";

export const dynamic = "force-dynamic";

/**
 * Production (oxideve.com) : tout est ouvert sauf l'admin et l'API, robots des
 * IA compris (visibilité dans leurs réponses). Préprod : rien n'est indexé.
 * ALLOW_INDEXING=true/false force le comportement (voir createApp.js).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = ((await headers()).get("x-forwarded-host") || (await headers()).get("host") || "").split(":")[0];
  const forced = process.env.ALLOW_INDEXING;
  const indexable = forced === "true" || (forced !== "false" && /^(www\.)?oxideve\.com$/i.test(host));

  if (!indexable) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/dossier/", "/auto-evaluation/", "/retours", "/outils/"] },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
