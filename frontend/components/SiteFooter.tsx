import Link from "next/link";
import { Container, Text } from "@/components/ui";
import { CookieSettingsButton } from "@/components/ConsentBanner";
import { contactAddress, contactEmail, contactPhone, getFormations } from "@/lib/content";

const navLinks = [
  { href: "/qui-sommes-nous", label: "Qui sommes-nous" },
  { href: "/formations", label: "Formations" },
  { href: "/actualites", label: "Actualités" },
  { href: "/contact", label: "Contact" },
];

// Copie locale : l'ancien WordPress disparaîtra au basculement du domaine.
const logoUrl = "/assets/brand/logo-oxideve-blanc.svg";

// Le catalogue restaure ses filtres depuis l'URL via ?categorie=<nom exact>
// (voir FormationCatalog.tsx). Une ancre #category-... ne cochait donc rien.
function categoryHref(category: string) {
  return `/formations?categorie=${encodeURIComponent(category)}`;
}

export async function SiteFooter() {
  const formations = await getFormations();
  const categories = Array.from(new Set(formations.map((formation) => formation.category)));

  return (
    <footer className="site-footer">
      <Container>
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <div className="brand-mark brand-mark-footer">
              <img loading="lazy" decoding="async" alt="Oxideve" className="brand-logo brand-logo-footer" src={logoUrl} />
            </div>
            <Text className="site-footer-tagline" tone="inverse">Organisme de formation professionnelle généraliste : sécurité, bureautique, management, habilitations et énergies renouvelables.</Text>
          </div>

          <div>
            <h3>Navigation</h3>
            <div className="site-footer-links">
              {navLinks.map((link) => (
                <Link href={link.href} key={link.href}>
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h3>Formations principales</h3>
            <div className="site-footer-links">
              {categories.map((category) => (
                <Link href={categoryHref(category)} key={category}>
                  {category}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h3>Contact</h3>
            <div className="site-footer-links">
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              <a href={`tel:${contactPhone.replace(/\s+/g, "")}`}>{contactPhone}</a>
              <span>{contactAddress}</span>
            </div>
          </div>
        </div>

        {/* Mentions administratives deplacees depuis la page contact, qui a ete
            allegee : elles ont leur place sur toutes les pages. */}
        <div className="site-footer-legal">
          <span>Organisme de formation déclaré auprès du préfet de l'Occitanie n° 76 66 022 09 66</span>
          <span>SIRET : 840 764 310 000 24</span>
          <span>APE : 8559A</span>
        </div>

        <div className="site-footer-bottom">
          <Link href="/mentions-legales">Mentions légales</Link>
          <Link href="/politique-confidentialite">Politique de confidentialité</Link>
          <CookieSettingsButton enabled={Boolean(process.env.GA_MEASUREMENT_ID)} />
        </div>
      </Container>
    </footer>
  );
}
