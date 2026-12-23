import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import { ConsentBanner } from "@/components/ConsentBanner";
import { LayoutShell } from "@/components/LayoutShell";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getSiteUrl, siteDescription, siteName } from "@/lib/content";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-sans",
});

const siteUrl = getSiteUrl();
const defaultTitle = `${siteName} | Organisme de formation professionnelle`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: defaultTitle,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
  // Pas de canonical par défaut : hérité, il désignait la page d'accueil comme
  // version officielle de toutes les pages. Chaque page déclare la sienne.
  // Titre, description et url des aperçus de partage sont repris de chaque page.
  openGraph: {
    type: "website",
    siteName,
    locale: "fr_FR",
    images: ["/assets/home/illustration-home.png"],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/assets/home/illustration-home.png"],
  },
  // Validation Google Search Console par balise meta (facultatif : la validation DNS ne demande rien).
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

/**
 * Données structurées communes à tout le site : l'organisme de formation et le
 * site lui-même. Elles aident Google à rattacher les pages à l'entité Oxideve.
 */
const organizationJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "EducationalOrganization",
      "@id": `${siteUrl}/#organisation`,
      name: siteName,
      description: siteDescription,
      url: siteUrl,
      logo: `${siteUrl}/assets/brand/logo-oxideve-blanc.svg`,
      telephone: "+33636445593",
      email: "contact@oxideve.com",
      foundingDate: "2018",
      identifier: [
        { "@type": "PropertyValue", propertyID: "SIRET", value: "84076431000024" },
        { "@type": "PropertyValue", propertyID: "Numéro de déclaration d'activité", value: "76660220966" },
      ],
      hasCredential: {
        "@type": "EducationalOccupationalCredential",
        name: "Certification Qualiopi – actions de formation",
        credentialCategory: "certification",
        identifier: "QUA006534",
        recognizedBy: { "@type": "Organization", name: "ICPF", url: "https://www.certif-icpf.org" },
        validFrom: "2026-12-12",
        validUntil: "2029-12-11",
      },
      sameAs: [
        "https://www.facebook.com/OXIDEVE/",
        "https://www.linkedin.com/company/oxideve",
        // Fiche Google Business Profile.
        "https://maps.google.com/?cid=14532971468094570792",
      ],
      openingHoursSpecification: [
        { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday"], opens: "08:00", closes: "12:00" },
        { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday"], opens: "13:30", closes: "17:30" },
        { "@type": "OpeningHoursSpecification", dayOfWeek: "Friday", opens: "08:00", closes: "12:00" },
        { "@type": "OpeningHoursSpecification", dayOfWeek: "Friday", opens: "13:30", closes: "16:30" },
      ],
      // Seconde adresse, celle du certificat Qualiopi.
      location: [
        {
          "@type": "Place",
          name: "Oxideve Narbonne",
          address: { "@type": "PostalAddress", streetAddress: "38 avenue du Champs de Mars", postalCode: "11100", addressLocality: "Narbonne", addressCountry: "FR" },
        },
      ],
      address: {
        "@type": "PostalAddress",
        streetAddress: "39 avenue Jean-François Champollion",
        postalCode: "31100",
        addressLocality: "Toulouse",
        addressCountry: "FR",
      },
      areaServed: "FR",
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#site`,
      name: siteName,
      url: siteUrl,
      inLanguage: "fr-FR",
      publisher: { "@id": `${siteUrl}/#organisation` },
    },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={nunito.variable}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
        />
        <LayoutShell header={<SiteHeader />} footer={<SiteFooter />}>
          {children}
        </LayoutShell>
        <ConsentBanner measurementId={process.env.GA_MEASUREMENT_ID} />
      </body>
    </html>
  );
}
