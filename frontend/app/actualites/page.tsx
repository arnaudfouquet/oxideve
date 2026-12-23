import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Container } from "@/components/ui";
import { formatArticleDate, getArticleCover } from "@/components/NewsCard";
import { NewsCategoryFilter } from "@/components/NewsCategoryFilter";
import { getPublishedArticles } from "@/lib/content";

export const metadata: Metadata = {
  title: "Actualités RGE, photovoltaïque et pompes à chaleur",
  alternates: { canonical: "/actualites" },
  description: "Actualités Oxideve : évolutions réglementaires, qualifications RGE, nouveautés formations et tendances des métiers de l'énergie et de la sécurité.",
};

export const dynamic = "force-dynamic";

export default async function ActualitesPage() {
  const articles = await getPublishedArticles();
  const sorted = [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const [featured, ...rest] = sorted;

  return (
    <div className="news-page">
      <Container>
        <header className="news-hero">
          <span className="news-pill">Actualités</span>
          <h1 className="news-hero-title">
            Nos <em>actualités</em>
          </h1>
          <p className="news-hero-copy">
            Retrouvez les dernières actualités d&apos;Oxideve, les évolutions réglementaires, les nouveautés formations et les
            tendances de vos métiers.
          </p>
        </header>

        {featured ? (
          <Link className="news-featured" href={`/actualites/${featured.slug}`}>
            <div className="news-featured-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getArticleCover(featured)} alt="" />
              <span className="news-featured-flag">A la une</span>
            </div>
            <div className="news-featured-body">
              <span className="news-card-chip news-featured-chip">{featured.category}</span>
              <span className="news-card-meta">
                <span>{formatArticleDate(featured.publishedAt)}</span>
                <span className="news-card-dot" aria-hidden="true" />
                <span>{featured.readingTime}</span>
              </span>
              <h2 className="news-featured-title">{featured.title}</h2>
              <p className="news-featured-excerpt">{featured.excerpt}</p>
              <span className="ui-button ui-button-primary home-cta-arrow news-featured-cta">Lire l&apos;article</span>
            </div>
          </Link>
        ) : null}

        {rest.length > 0 ? (
          <section className="news-section">
            <h2 className="news-section-title">
              Tous nos <em>articles</em>
            </h2>
            <NewsCategoryFilter articles={rest} />
          </section>
        ) : null}

        <aside className="news-outro">
          <div>
            <h2 className="news-outro-title">
              Prêt à développer vos <em>compétences</em> ?
            </h2>
            <p className="news-outro-copy">Découvrez nos formations : préparez-vous aux évolutions de votre métier.</p>
          </div>
          <ButtonLink className="home-cta-arrow news-outro-cta" href="/formations">
            Découvrir nos formations
          </ButtonLink>
        </aside>
      </Container>
    </div>
  );
}
