const catalog = require("../../shared/catalog-data.json");
const { normalizeCityName } = require("./cityName");
const { getPrismaClient } = require("./prismaClient");

const inMemoryFormations = catalog.formations.map((formation) => normalizeFormation(formation));
const inMemorySessions = catalog.sessions.map((session) => normalizeSession(session));

function normalizeProgramme(programme) {
  if (!Array.isArray(programme)) return [];

  return programme.filter(
    (day) =>
      day &&
      typeof day === "object" &&
      typeof day.title === "string" &&
      Array.isArray(day.sequences) &&
      day.sequences.every(
        (sequence) =>
          sequence &&
          typeof sequence === "object" &&
          typeof sequence.title === "string" &&
          Array.isArray(sequence.points)
      )
  );
}

/** "990 EUR", "990 euros" ou "990 €uros" -> "990 €" : un seul format d'affichage. */
function formatPriceLabel(value) {
  if (!value) return value;
  return String(value).replace(/\s*(?:€\s*uros?|euros?|EUR)\b/gi, "\u00a0€").replace(/\s*€(?!\w)/g, "\u00a0€");
}

function normalizeFormation(formation) {
  return {
    id: formation.id,
    slug: formation.slug,
    title: formation.title,
    shortTitle: formation.shortTitle,
    category: formation.category,
    duration: formation.duration,
    durationDetails: formation.durationDetails || "",
    location: formation.location,
    audience: formation.audience,
    summary: formation.summary,
    description: formation.description,
    benefits: Array.isArray(formation.benefits) ? formation.benefits : [],
    objectives: Array.isArray(formation.objectives) ? formation.objectives : [],
    prerequisites: Array.isArray(formation.prerequisites) ? formation.prerequisites : [],
    modalities: Array.isArray(formation.modalities) ? formation.modalities : [],
    programme: normalizeProgramme(formation.programme),
    certification: formation.certification || "",
    price: formatPriceLabel(formation.price),
    priceDetails: formation.priceDetails || "",
    successRate: formation.successRate || "",
    handicapPolicy: formation.handicapPolicy || "",
    levelLabel: formation.levelLabel || "",
    subCategory: formation.subCategory || "",
    cpfEligible: Boolean(formation.cpfEligible),
    // Renseignés en base mais jamais renvoyés : la page détail retombait donc
    // sur le titre et le résumé au lieu des valeurs optimisées.
    seoTitle: formation.seoTitle || "",
    seoDescription: formation.seoDescription || "",
    bannerImage: formation.bannerImage || "",
    bannerPosition: formation.bannerPosition || "",
    tilePosition: formation.tilePosition || "",
    // Absent des anciennes lignes et du fichier catalogue : publiée par défaut.
    published: formation.published !== false,
    updatedAt: formation.updatedAt ? new Date(formation.updatedAt).toISOString() : undefined,
    videoUrl: formation.videoUrl || null,
    rgeBadge: formation.rgeBadge || null,
    partnerLogos: formation.partnerLogos || null,
    priceMemberLabel: formation.priceMemberLabel || null,
    priceMember: formatPriceLabel(formation.priceMember) || null,
    memberProgram: formation.memberProgram || null,
    faq: Array.isArray(formation.faq) ? formation.faq : [],
    stats: formation.stats || null,
    gallery: Array.isArray(formation.gallery) ? formation.gallery : [],
    relatedSlugs: Array.isArray(formation.relatedSlugs) ? formation.relatedSlugs : [],
  };
}

// Sans « | Oxideve » : le gabarit des pages ajoute déjà la marque.
function buildSeoTitle(payload) {
  return (payload.seoTitle || "").trim() || payload.title;
}

function buildSeoDescription(payload) {
  return (payload.seoDescription || "").trim() || payload.summary;
}

/** À la mise à jour, les champs SEO rédigés à la main ne sont pas écrasés. */
function seoFieldsForUpdate(payload) {
  return {
    ...(payload.seoTitle ? { seoTitle: payload.seoTitle.trim() } : {}),
    ...(payload.seoDescription ? { seoDescription: payload.seoDescription.trim() } : {}),
  };
}

function normalizeSession(session) {
  return {
    id: session.id,
    formationSlug: session.formationSlug,
    // Un seul format de ville (« Montpellier », jamais « MONTPELLIER » ou « MTP »),
    // y compris pour les lignes déjà en base.
    city: normalizeCityName(session.city),
    startDate: formatDate(session.startDate),
    endDate: formatDate(session.endDate),
    mode: session.mode,
  };
}

function formatDate(value) {
  if (typeof value === "string") {
    return value.slice(0, 10);
  }

  return new Date(value).toISOString().slice(0, 10);
}

async function listFormations() {
  const prisma = getPrismaClient();

  if (!prisma) {
    return [...inMemoryFormations].sort((left, right) => left.title.localeCompare(right.title, "fr"));
  }

  const formations = await prisma.formation.findMany({
    orderBy: [{ category: "asc" }, { title: "asc" }],
  });

  return formations.map(normalizeFormation);
}

async function getFormationBySlug(slug) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const formation = inMemoryFormations.find((item) => item.slug === slug);
    return formation ? normalizeFormation(formation) : null;
  }

  const formation = await prisma.formation.findUnique({ where: { slug } });
  return formation ? normalizeFormation(formation) : null;
}

async function listSessions() {
  const prisma = getPrismaClient();

  if (!prisma) {
    return [...inMemorySessions].sort((left, right) => left.startDate.localeCompare(right.startDate));
  }

  const sessions = await prisma.session.findMany({
    orderBy: [{ startDate: "asc" }, { city: "asc" }],
  });

  return sessions.map(normalizeSession);
}

async function createFormation(payload) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const formation = normalizeFormation({ id: payload.slug, ...payload });
    inMemoryFormations.push(formation);
    return formation;
  }

  const formation = await prisma.formation.create({
    data: {
      slug: payload.slug,
      title: payload.title,
      shortTitle: payload.shortTitle,
      category: payload.category,
      duration: payload.duration,
      durationDetails: payload.durationDetails,
      location: payload.location,
      audience: payload.audience,
      summary: payload.summary,
      description: payload.description,
      benefits: payload.benefits,
      objectives: payload.objectives,
      prerequisites: payload.prerequisites,
      modalities: payload.modalities,
      programme: payload.programme,
      certification: payload.certification,
      price: payload.price,
      priceDetails: payload.priceDetails,
      successRate: payload.successRate,
      handicapPolicy: payload.handicapPolicy,
      levelLabel: payload.levelLabel || null,
      subCategory: payload.subCategory || null,
      cpfEligible: Boolean(payload.cpfEligible),
      bannerImage: payload.bannerImage || null,
      bannerPosition: payload.bannerPosition || null,
      tilePosition: payload.tilePosition || null,
      seoTitle: buildSeoTitle(payload),
      seoDescription: buildSeoDescription(payload),
      videoUrl: payload.videoUrl ?? null,
      rgeBadge: payload.rgeBadge ?? null,
      partnerLogos: payload.partnerLogos ?? null,
      priceMemberLabel: payload.priceMemberLabel ?? null,
      priceMember: payload.priceMember ?? null,
      memberProgram: payload.memberProgram ?? null,
      faq: payload.faq ?? null,
      stats: payload.stats ?? null,
      gallery: payload.gallery ?? null,
      relatedSlugs: payload.relatedSlugs ?? null,
    },
  });

  return normalizeFormation(formation);
}

async function updateFormation(slug, payload) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const index = inMemoryFormations.findIndex((item) => item.slug === slug);

    if (index === -1) {
      throw new Error("Formation not found");
    }

    const formation = normalizeFormation({
      ...inMemoryFormations[index],
      ...payload,
      slug,
    });

    inMemoryFormations[index] = formation;
    return formation;
  }

  const formation = await prisma.formation.update({
    where: { slug },
    data: {
      title: payload.title,
      shortTitle: payload.shortTitle,
      category: payload.category,
      duration: payload.duration,
      durationDetails: payload.durationDetails,
      location: payload.location,
      audience: payload.audience,
      summary: payload.summary,
      description: payload.description,
      benefits: payload.benefits,
      objectives: payload.objectives,
      prerequisites: payload.prerequisites,
      modalities: payload.modalities,
      programme: payload.programme,
      certification: payload.certification,
      price: payload.price,
      priceDetails: payload.priceDetails,
      successRate: payload.successRate,
      handicapPolicy: payload.handicapPolicy,
      levelLabel: payload.levelLabel || null,
      subCategory: payload.subCategory || null,
      cpfEligible: Boolean(payload.cpfEligible),
      bannerImage: payload.bannerImage || null,
      bannerPosition: payload.bannerPosition || null,
      tilePosition: payload.tilePosition || null,
      ...seoFieldsForUpdate(payload),
      videoUrl: payload.videoUrl ?? null,
      rgeBadge: payload.rgeBadge ?? null,
      partnerLogos: payload.partnerLogos ?? null,
      priceMemberLabel: payload.priceMemberLabel ?? null,
      priceMember: payload.priceMember ?? null,
      memberProgram: payload.memberProgram ?? null,
      faq: payload.faq ?? null,
      stats: payload.stats ?? null,
      gallery: payload.gallery ?? null,
      relatedSlugs: payload.relatedSlugs ?? null,
    },
  });

  return normalizeFormation(formation);
}

async function createSession(payload) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const session = normalizeSession({ id: payload.id, ...payload });
    inMemorySessions.push(session);
    return session;
  }

  const session = await prisma.session.create({
    data: {
      formationSlug: payload.formationSlug,
      city: normalizeCityName(payload.city),
      startDate: new Date(payload.startDate),
      endDate: new Date(payload.endDate),
      mode: payload.mode,
    },
  });

  return normalizeSession(session);
}

async function updateSession(id, payload) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const index = inMemorySessions.findIndex((item) => item.id === id);

    if (index === -1) {
      throw new Error("Session not found");
    }

    const session = normalizeSession({
      ...inMemorySessions[index],
      ...payload,
      id,
    });

    inMemorySessions[index] = session;
    return session;
  }

  const session = await prisma.session.update({
    where: { id },
    data: {
      formationSlug: payload.formationSlug,
      city: normalizeCityName(payload.city),
      startDate: new Date(payload.startDate),
      endDate: new Date(payload.endDate),
      mode: payload.mode,
    },
  });

  return normalizeSession(session);
}

async function deleteSession(id) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const index = inMemorySessions.findIndex((item) => item.id === id);

    if (index === -1) {
      throw new Error("Session not found");
    }

    const [session] = inMemorySessions.splice(index, 1);
    return normalizeSession(session);
  }

  const session = await prisma.session.delete({ where: { id } });
  return normalizeSession(session);
}

/** Change uniquement la photo et les cadrages d'une formation (écran Visuels). */
async function setFormationVisual(slug, visual) {
  const prisma = getPrismaClient();
  const data = {
    bannerImage: visual.bannerImage || null,
    bannerPosition: visual.bannerPosition || null,
    tilePosition: visual.tilePosition || null,
  };

  if (!prisma) {
    const formation = inMemoryFormations.find((item) => item.slug === slug);
    if (!formation) throw new Error("Formation not found");
    Object.assign(formation, {
      bannerImage: data.bannerImage || "",
      bannerPosition: data.bannerPosition || "",
      tilePosition: data.tilePosition || "",
    });
    return normalizeFormation(formation);
  }

  const formation = await prisma.formation.update({ where: { slug }, data });
  return normalizeFormation(formation);
}

/** Passe une formation en brouillon (masquée du site) ou la republie. */
async function setFormationPublished(slug, published) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const formation = inMemoryFormations.find((item) => item.slug === slug);
    if (!formation) throw new Error("Formation not found");
    formation.published = Boolean(published);
    return normalizeFormation(formation);
  }

  const formation = await prisma.formation.update({ where: { slug }, data: { published: Boolean(published) } });
  return normalizeFormation(formation);
}

/**
 * Supprime une formation et ses sessions (suppression en cascade). Refusée si
 * des inscriptions la concernent : on perdrait le lien avec leur formation.
 * Le brouillon reste alors la solution.
 */
async function deleteFormation(slug) {
  const prisma = getPrismaClient();

  if (!prisma) {
    const index = inMemoryFormations.findIndex((item) => item.slug === slug);
    if (index === -1) throw new Error("Formation not found");
    const [formation] = inMemoryFormations.splice(index, 1);
    for (let i = inMemorySessions.length - 1; i >= 0; i -= 1) {
      if (inMemorySessions[i].formationSlug === slug) inMemorySessions.splice(i, 1);
    }
    return normalizeFormation(formation);
  }

  const inscriptions = await prisma.inscription.count({ where: { formationSlug: slug } });
  if (inscriptions > 0) {
    const error = new Error(
      `Cette formation a ${inscriptions} inscription${inscriptions > 1 ? "s" : ""} : elle ne peut pas être supprimée. Passez-la plutôt en brouillon.`,
    );
    error.statusCode = 409;
    error.expose = true;
    throw error;
  }

  const formation = await prisma.formation.delete({ where: { slug } });
  return normalizeFormation(formation);
}

module.exports = {
  createFormation,
  deleteFormation,
  setFormationPublished,
  setFormationVisual,
  createSession,
  deleteSession,
  updateFormation,
  updateSession,
  listFormations,
  getFormationBySlug,
  listSessions,
};
