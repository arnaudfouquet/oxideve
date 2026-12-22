import type { Metadata } from "next";
import { Container } from "@/components/ui";
import { FormationCatalog } from "@/components/FormationCatalog";
import { getCategoryVisuals, getFormations, getSessions, getSiteUrl } from "@/lib/content";
import { jsonLdString } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Catalogue des formations professionnelles",
  alternates: { canonical: "/formations" },
  description:
    "Trouvez la formation adaptée à votre activité, à vos objectifs et à vos besoins parmi l'ensemble de nos domaines.",
};

export default async function FormationsPage() {
  const formations = await getFormations();
  const categoryVisuals = await getCategoryVisuals();
  const categories = Array.from(new Set(formations.map((formation) => formation.category))).sort((left, right) =>
    left.localeCompare(right, "fr"),
  );

  // Villes réellement programmées, par formation : alimente le filtre Ville.
  const sessions = await getSessions();
  const citiesByFormation = sessions.reduce<Record<string, string[]>>((accumulator, session) => {
    const cities = accumulator[session.formationSlug] || [];
    if (!cities.includes(session.city)) cities.push(session.city);
    accumulator[session.formationSlug] = cities;
    return accumulator;
  }, {});

  // Prochaines dates à venir, par formation, pour les afficher sur les tuiles.
  const today = new Date().toISOString().slice(0, 10);
  const sessionsByFormation = sessions
    .filter((session) => session.endDate >= today)
    .sort((left, right) => left.startDate.localeCompare(right.startDate))
    .reduce<Record<string, { startDate: string; endDate: string; city: string; mode: string }[]>>((accumulator, session) => {
      const list = accumulator[session.formationSlug] || [];
      list.push({ startDate: session.startDate, endDate: session.endDate, city: session.city, mode: session.mode });
      accumulator[session.formationSlug] = list;
      return accumulator;
    }, {});

  const siteUrl = getSiteUrl();
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Catalogue des formations Oxideve",
    numberOfItems: formations.length,
    itemListElement: formations.map((formation, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: formation.title,
      url: `${siteUrl}/formations/${formation.slug}`,
    })),
  };

  return (
    <section className="catalog-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(itemListJsonLd) }} />
      <Container>
        <div className="catalog-intro">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="catalog-intro-illustration" alt="" src="/assets/formations/illustration-2.png" />
          <div className="catalog-intro-copy">
            <h1>
              Nos formations
              <br />
              <em>professionnelles</em>
            </h1>
          </div>
        </div>

        {/* Les fiches du catalogue sont des h3 : ce h2 évite de sauter un niveau de titre. */}
        <h2 className="sr-only">Catalogue des formations</h2>
        <FormationCatalog
          categoryVisuals={categoryVisuals}
          categories={categories}
          citiesByFormation={citiesByFormation}
          sessionsByFormation={sessionsByFormation}
          formations={formations}
        />
      </Container>
    </section>
  );
}
