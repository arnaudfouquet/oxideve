/**
 * Visuels associés à chaque catégorie de formation : bannière de la page
 * détail et accroche affichée sur la page catalogue. Les catégories inconnues
 * retombent sur un visuel par défaut plutôt que de casser la page.
 */
export type CategoryTheme = {
  banner: string;
  blurb: string;
  /** Cadrage de la bannière de la page formation (CSS `object-position`). */
  bannerPosition?: string;
  /** Cadrage de la photo dans la tuile du catalogue (CSS `object-position`). */
  tilePosition?: string;
  /** Photo propre à la tuile, quand elle diffère de la bannière. */
  tileImage?: string;
};

const THEMES: Record<string, CategoryTheme> = {
  "Bornes de recharge": {
    banner: "/assets/formations/banner-irve.webp",
    blurb:
      "Découvrez nos formations IRVE pour apprendre à installer et mettre en service des infrastructures de recharge pour véhicules électriques.",
  },
  Bureautique: {
    banner: "/assets/formations/banner-bureautique.webp",
    blurb:
      "Gagnez en efficacité au quotidien avec nos formations bureautiques, adaptées à votre niveau et à vos usages professionnels.",
  },
  Management: {
    banner: "/assets/formations/banner-management.webp",
    blurb:
      "Développez vos pratiques managériales : animation d'équipe, communication et pilotage de l'activité au quotidien.",
  },
  Photovoltaïque: {
    banner: "/assets/formations/banner-photovoltaique.webp",
    blurb:
      "Maîtrisez la conception, la pose et la mise en service d'installations photovoltaïques conformes aux exigences en vigueur.",
  },
  "Pompes à chaleur": {
    banner: "/assets/formations/banner-pompe-chaleur.webp",
    blurb:
      "Formez-vous au dimensionnement, à l'installation et à la mise en service des pompes à chaleur.",
  },
  "Sécurité au travail": {
    banner: "/assets/formations/banner-securite.webp",
    blurb:
      "Sécurisez vos interventions et répondez à vos obligations réglementaires avec nos formations sécurité.",
  },
  "Fluides frigorigènes": {
    banner: "/assets/formations/banner-clim.webp",
    blurb:
      "Climatisation et fluides frigorigènes : intervenez en conformité sur les équipements de climatisation et de réfrigération.",
  },
  // Visuels provisoires (Unsplash) : ces trois categories n'avaient pas de
  // banniere et reprenaient celle de la securite, hors sujet.
  Accompagnement: {
    banner: "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1600&q=80",
    bannerPosition: "50% 45%",
    tilePosition: "50% 40%",
    blurb:
      "Bilan de compétences, VAE, orientation : faites le point sur votre parcours et construisez la suite avec un accompagnement individuel.",
  },
  "Chauffage bois": {
    banner: "https://images.unsplash.com/photo-1544984243-ec57ea16fe25?auto=format&fit=crop&w=1600&q=80",
    bannerPosition: "50% 50%",
    tilePosition: "50% 45%",
    blurb:
      "Installez et entretenez les appareils de chauffage au bois dans le respect des règles de l'art et des exigences de qualification.",
  },
  Commerce: {
    banner: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1600&q=80",
    bannerPosition: "50% 45%",
    tilePosition: "50% 40%",
    blurb:
      "Développez vos techniques de vente, la relation client et la négociation pour gagner en efficacité commerciale.",
  },
};

const FALLBACK: CategoryTheme = {
  banner: "/assets/formations/banner-securite.webp",
  blurb: "Découvrez nos formations professionnelles conçues pour la réalité du terrain.",
};

/**
 * Visuel propre à une sous-famille, quand elle en a un : il prend le pas sur
 * la bannière de la catégorie parente.
 */
// Visuels provisoires (Unsplash) en attendant les photos Oxideve définitives.
// Les deux formats n'ont pas le même cadrage : la bannière de la page formation
// est très large et basse, la tuile du catalogue est presque carrée. Chacun a
// donc son réglage par défaut, surchargeable formation par formation.
const SUBCATEGORY_BANNERS: Record<string, { url: string; banner: string; tile: string }> = {
  Électricité: {
    url: "https://images.unsplash.com/photo-1565608438257-fac3c27beb36?auto=format&fit=crop&w=1200&q=80",
    banner: "50% 50%",
    tile: "50% 50%",
  },
  "Travail en hauteur": {
    url: "https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1600&q=80",
    banner: "50% 40%",
    tile: "50% 35%",
  },
  "Sauveteur secouriste du travail": {
    url: "https://images.unsplash.com/photo-1612277795421-9bc7706a4a34?auto=format&fit=crop&w=1600&q=80",
    banner: "50% 45%",
    tile: "50% 40%",
  },
  Incendie: {
    url: "https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=1600&q=80",
    banner: "50% 50%",
    tile: "50% 45%",
  },
  // Image Oxideve deja presente : inutile d'aller chercher une photo libre.
  Climatisation: {
    url: "/assets/formations/banner-clim.webp",
    banner: "50% 50%",
    tile: "50% 45%",
  },
  Conduite: {
    url: "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=1600&q=80",
    banner: "50% 50%",
    tile: "50% 45%",
  },
  "Gestes et postures": {
    url: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=1600&q=80",
    banner: "50% 45%",
    tile: "50% 40%",
  },
};

/**
 * Photo par défaut propre à une formation (par slug), quand celle de sa
 * catégorie ne lui correspond pas. Fichiers servis depuis /public. Une photo
 * envoyée depuis la fiche de la formation dans l'admin reste prioritaire.
 */
// Photos libres de droits (licence Pexels / Unsplash, usage commercial sans
// attribution), recadrées et converties en WebP 1600 px.
const FORMATION_BANNERS: Record<string, { url: string; banner: string; tile: string; tileUrl?: string }> = {
  "vendre-solaire-autoconsommation-2-jours": { url: "/assets/formations/photos/vente-solaire.webp", banner: "60% 40%", tile: "75% 40%" },
  "transformer-savoir-faire-en-chiffre-affaires": { url: "/assets/formations/photos/vente-particuliers.webp", banner: "50% 35%", tile: "55% 40%" },
  "sst-initial": { url: "/assets/formations/photos/secourisme-initial.webp", banner: "50% 30%", tile: "45% 55%" },
  "sst-recyclage": { url: "/assets/formations/photos/secourisme-recyclage.webp", banner: "50% 60%", tile: "40% 60%" },
  "prap-initial": { url: "/assets/formations/photos/manutention.webp", banner: "60% 45%", tile: "65% 45%" },
  "mise-en-service-entretien-chaudieres-granules-bois": { url: "/assets/formations/photos/poele-bois.webp", banner: "50% 55%", tile: "45% 55%" },
  "word-niveau-debutant": { url: "/assets/formations/photos/word-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/word-pc-tuile.webp" },
  "powerpoint-niveau-debutant": { url: "/assets/formations/photos/powerpoint-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/powerpoint-pc-tuile.webp" },
  "powerpoint-niveau-avance": { url: "/assets/formations/photos/powerpoint-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/powerpoint-pc-tuile.webp" },
  "excel-niveau-1": { url: "/assets/formations/photos/excel-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/excel-pc-tuile.webp" },
  "excel-niveau-2": { url: "/assets/formations/photos/excel-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/excel-pc-tuile.webp" },
  "excel-niveau-avance": { url: "/assets/formations/photos/excel-pc-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/excel-pc-tuile.webp" },
  "mise-en-service-certification-huawei": { url: "/assets/formations/photos/onduleur-huawei-bandeau.webp", banner: "50% 50%", tile: "53% 50%", tileUrl: "/assets/formations/photos/onduleur-huawei.webp" },
  "initiation-multi-split-triple-c": { url: "/assets/formations/photos/hitachi-triple-c-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/hitachi-triple-c-tuile.webp" },
  "initiation-installation-ballons-thermodynamiques": { url: "/assets/formations/photos/ballon-bourgeois-bandeau.webp", banner: "50% 50%", tile: "40% 45%", tileUrl: "/assets/formations/photos/ballon-bourgeois.webp" },
  "habilitation-electrique-b0-h0-h0v": { url: "/assets/formations/photos/habilitation-electrique-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/habilitation-electrique-tuile.webp" },
  "habilitation-electrique-recyclage-b0-h0-h0v": { url: "/assets/formations/photos/habilitation-electrique-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/habilitation-electrique-tuile.webp" },
  "habilitation-electrique-b1v-br-be-essai-b2v-bc": { url: "/assets/formations/photos/habilitation-electrique-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/habilitation-electrique-tuile.webp" },
  "habilitation-electrique-recyclage-b1v-br-be-essai-b2v-bc": { url: "/assets/formations/photos/habilitation-electrique-bandeau.webp", banner: "50% 50%", tile: "50% 50%", tileUrl: "/assets/formations/photos/habilitation-electrique-tuile.webp" },
  "habilitation-electrique-bp-photovoltaique": { url: "/assets/formations/photos/habilitation-pv.webp", banner: "50% 45%", tile: "55% 45%" },
  "habilitation-electrique-recyclage-bp-photovoltaique": { url: "/assets/formations/photos/habilitation-pv-recyclage.webp", banner: "50% 45%", tile: "40% 45%" },
  "gestion-priorites-intra-entreprise": { url: "/assets/formations/photos/gestion-priorites.webp", banner: "50% 35%", tile: "60% 35%" },
  "equipier-premiere-intervention-3h30": { url: "/assets/formations/photos/extincteur.webp", banner: "50% 65%", tile: "40% 65%" },
  "equipier-premiere-intervention-7h": { url: "/assets/formations/photos/extincteur-2.webp", banner: "50% 55%", tile: "55% 55%" },
  "demarches-administratives-pv-36kva-batterie": { url: "/assets/formations/photos/demarches-administratives.webp", banner: "50% 28%", tile: "55% 40%" },
  "demarches-administratives-pv-superieur-36kva-batterie": { url: "/assets/formations/photos/demarches-administratives.webp", banner: "50% 28%", tile: "55% 40%" },
  "demarches-administratives-pv-36kva-batterie-visio": { url: "/assets/formations/photos/demarches-administratives-visio.webp", banner: "50% 28%", tile: "45% 40%" },
  "decouvrir-intelligence-artificielle": { url: "/assets/formations/photos/intelligence-artificielle.webp", banner: "50% 50%", tile: "60% 50%" },
  "autorisation-de-conduite": { url: "/assets/formations/photos/chariot-elevateur.webp", banner: "50% 45%", tile: "45% 45%" },
  "prevention-chutes-hauteur-harnais-pont-fixe": { url: "/assets/formations/photos/travail-hauteur.webp", banner: "45% 30%", tile: "35% 35%" },
  // Photos réelles fournies par OXIDEVE (Aura installée). En portrait et en
  // petite taille : la bannière les présente côte à côte sur fond flouté, la
  // tuile reprend la plus nette.
  "mise-en-service-batterie-aura-bourgeois-global": {
    url: "/assets/formations/photos/batterie-aura-bandeau.webp",
    banner: "50% 50%",
    tile: "50% 60%",
    tileUrl: "/assets/formations/photos/batterie-aura.webp",
  },
};

/** Vrai si la sous-catégorie a une photo intégrée, distincte de celle de sa catégorie. */
export function hasBuiltInSubCategoryPhoto(subCategory: string) {
  return Boolean(SUBCATEGORY_BANNERS[subCategory]);
}

/** Visuel saisi dans l'admin pour une catégorie ou une sous-catégorie. */
export type CategoryVisual = {
  scope: "category" | "subCategory";
  name: string;
  image?: string | null;
  bannerPosition?: string | null;
  tilePosition?: string | null;
};

/** Index des visuels admin, par portée et libellé, pour un accès direct. */
export function indexCategoryVisuals(visuals: CategoryVisual[]): Record<string, CategoryVisual> {
  const index: Record<string, CategoryVisual> = {};
  visuals.forEach((visual) => {
    index[`${visual.scope}:${visual.name}`] = visual;
  });
  return index;
}

/**
 * Visuel à afficher pour une formation, du plus précis au plus général :
 * réglage de la formation, visuel admin de la sous-catégorie, photo admin de la
 * catégorie, photo codée de la sous-catégorie, cadrage admin de la catégorie,
 * puis valeur codée de la catégorie. `bannerPosition` sert à la page formation,
 * `tilePosition` à la tuile du catalogue : les deux sont indépendants.
 */
/** Vrai si la formation a une photo par défaut qui lui est propre (voir FORMATION_BANNERS). */
export function hasOwnFormationPhoto(slug: string) {
  return Boolean(FORMATION_BANNERS[slug]);
}

export function getCategoryTheme(
  category: string,
  subCategory?: string | null,
  overrides?: {
    slug?: string | null;
    bannerImage?: string | null;
    bannerPosition?: string | null;
    tilePosition?: string | null;
  },
  visuals?: Record<string, CategoryVisual>,
): CategoryTheme {
  const base = THEMES[category] || FALLBACK;
  const sub = subCategory ? SUBCATEGORY_BANNERS[subCategory] : undefined;
  const own = overrides?.slug ? FORMATION_BANNERS[overrides.slug] : undefined;
  const ownLayer = own ? { image: own.url, bannerPosition: own.banner, tilePosition: own.tile } : undefined;

  const adminSub = subCategory ? visuals?.[`subCategory:${subCategory}`] : undefined;
  const adminCategory = visuals?.[`category:${category}`];

  type Layer = { image?: string | null; bannerPosition?: string | null; tilePosition?: string | null };

  // Couches du plus précis au plus général. Une photo de catégorie envoyée
  // depuis l'admin remplace les photos de sous-catégorie codées en dur ; un
  // simple cadrage de catégorie, lui, ne vaut que pour la photo de catégorie.
  const layers: (Layer | undefined)[] = [
    overrides ? { image: overrides.bannerImage, ...overrides } : undefined,
    ownLayer,
    adminSub,
    adminCategory?.image ? adminCategory : undefined,
    sub ? { image: sub.url, bannerPosition: sub.banner, tilePosition: sub.tile } : undefined,
    adminCategory?.image ? undefined : adminCategory,
    { image: base.banner, bannerPosition: base.bannerPosition, tilePosition: base.tilePosition },
  ];

  // Le cadrage doit rester lié à la photo réellement affichée : on ne regarde
  // que les couches situées au-dessus de celle qui fournit la photo.
  const imageIndex = layers.findIndex((layer) => layer?.image);
  const relevant = layers.slice(0, imageIndex + 1);
  const pick = (key: "bannerPosition" | "tilePosition") =>
    relevant.map((layer) => layer?.[key]).find((value) => value) || undefined;

  return {
    ...base,
    banner: layers[imageIndex]?.image || base.banner,
    // La photo de tuile dédiée ne vaut que si la photo par défaut de la
    // formation est bien celle affichée (pas de photo propre envoyée en admin).
    tileImage: layers[imageIndex] === ownLayer ? own?.tileUrl : undefined,
    bannerPosition: pick("bannerPosition"),
    tilePosition: pick("tilePosition"),
  };
}
