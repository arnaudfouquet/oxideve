import "server-only";
import catalogData from "../../shared/catalog-data.json";
import type { Article, BulletinInscriptionWithAttempts, CatalogData, Company, CrmInteraction, CrmTask, Formation, Participant, QuizAttempt, Registration, Session } from "../../shared/types";
import { blogArticles } from "./editorial";
import type { CategoryVisual } from "./formation-theme";
import type { Review } from "../../shared/types";

const catalog = catalogData as CatalogData;

type CatalogServiceModule = {
  listFormations: () => Promise<Formation[]>;
  getFormationBySlug: (slug: string) => Promise<Formation | null>;
  listSessions: () => Promise<Session[]>;
};

type RegistrationServiceModule = {
  listRegistrations: () => Promise<Registration[]>;
};

type BulletinInscriptionServiceModule = {
  listBulletinInscriptions: () => Promise<BulletinInscriptionWithAttempts[]>;
};

type QuizServiceModule = {
  listAllQuizAttempts: () => Promise<QuizAttempt[]>;
};

type ParticipantsServiceModule = {
  listParticipants: () => Promise<Participant[]>;
};

type CompanyServiceModule = {
  listCompanies: () => Promise<Company[]>;
};

type CrmServiceModule = {
  listCrmTasks: () => Promise<CrmTask[]>;
  listCrmInteractions: () => Promise<CrmInteraction[]>;
};

type EditorialServiceModule = {
  listArticles: () => Promise<Article[]>;
  getArticleBySlug: (slug: string) => Promise<Article | null>;
};

export const siteName = "Oxideve";
export const siteDescription =
  "Organisme de formation professionnelle généraliste : énergie, bâtiment, sécurité et bureautique.";
export const contactPhone = "06 36 44 55 93";
export const contactEmail = "contact@oxideve.com";
export const contactAddress = "39 avenue Jean-François Champollion, 31100 Toulouse";

/** Titre SEO sans la marque finale (le gabarit des pages l'ajoute déjà). */
export function cleanSeoTitle(value: string | null | undefined, fallback: string) {
  return ((value || "").trim() || fallback).replace(/\s*[|–-]\s*Oxideve\s*$/i, "");
}

/**
 * Meta description : au plus ~158 caractères, coupée en fin de phrase quand
 * c'est possible, sinon au dernier mot suivi de « … » (plusieurs descriptions
 * importées s'arrêtaient au milieu d'une phrase).
 */
export function cleanSeoDescription(value: string | null | undefined, fallback: string) {
  const text = ((value || "").trim() || (fallback || "").trim()).replace(/\s+/g, " ");
  if (text.length <= 158 && /[.!?…]$/.test(text)) return text;
  const slice = text.slice(0, 158);
  const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  if (sentenceEnd > 60) return slice.slice(0, sentenceEnd + 1);
  // Sinon, on coupe sur une virgule ou un point-virgule plutôt qu'au milieu d'un groupe de mots.
  const clauseEnd = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf(" ; "), slice.lastIndexOf(" : "));
  if (clauseEnd > 100) return `${slice.slice(0, clauseEnd).replace(/[,;:\s]+$/, "")}…`;
  if (text.length <= 158) return `${text.replace(/[,;:]$/, "")}…`;
  return `${slice.slice(0, slice.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

export function getSiteUrl() {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function getCatalogService(): CatalogServiceModule {
  return require("../../backend/services/catalogService.js") as CatalogServiceModule;
}

function getRegistrationService(): RegistrationServiceModule {
  return require("../../backend/services/registrationService.js") as RegistrationServiceModule;
}

function getBulletinInscriptionService(): BulletinInscriptionServiceModule {
  return require("../../backend/services/bulletinInscriptionService.js") as BulletinInscriptionServiceModule;
}

function getQuizService(): QuizServiceModule {
  return require("../../backend/services/quizService.js") as QuizServiceModule;
}

function getParticipantsService(): ParticipantsServiceModule {
  return require("../../backend/services/participantsService.js") as ParticipantsServiceModule;
}

function getCompanyService(): CompanyServiceModule {
  return require("../../backend/services/companyService.js") as CompanyServiceModule;
}

function getCrmService(): CrmServiceModule {
  return require("../../backend/services/crmService.js") as CrmServiceModule;
}

function getEditorialService(): EditorialServiceModule {
  return require("../../backend/services/editorialService.js") as EditorialServiceModule;
}

function mergeByKey<T>(primary: T[], fallback: T[], getKey: (item: T) => string) {
  const merged = new Map<string, T>();

  for (const item of fallback) {
    merged.set(getKey(item), item);
  }

  for (const item of primary) {
    merged.set(getKey(item), item);
  }

  return [...merged.values()];
}

/**
 * La base est la seule référence : le fichier du catalogue ne sert que de
 * secours quand la base est injoignable.
 *
 * Auparavant les deux sources étaient fusionnées, si bien qu'une formation ou
 * une session supprimée dans l'admin réapparaissait sur le site tant qu'elle
 * figurait dans le fichier — et qu'une session du fichier absente de la base
 * s'affichait alors que toute inscription dessus échouait.
 */
/** Formations visibles sur le site : les brouillons sont écartés. */
export async function getFormations(): Promise<Formation[]> {
  const formations = await getAllFormations();
  return formations.filter((formation) => formation.published !== false);
}

/** Toutes les formations, brouillons compris : réservé à l'admin. */
export async function getAllFormations(): Promise<Formation[]> {
  try {
    const service = getCatalogService();
    const formations = await service.listFormations();

    // Base vide (jamais alimentée) : on sert le fichier plutôt qu'un site nu.
    if (!formations.length) return catalog.formations;

    return [...formations].sort((left, right) => left.title.localeCompare(right.title, "fr"));
  } catch (error) {
    console.error("[content] Les formations n'ont pas pu être chargées depuis la base", error);
    return catalog.formations;
  }
}

export async function getFormationBySlug(slug: string): Promise<Formation | undefined> {
  const formations = await getFormations();
  return formations.find((formation) => formation.slug === slug);
}

/** Sessions visibles sur le site : celles des formations en brouillon sont écartées. */
export async function getSessions(): Promise<Session[]> {
  const [sessions, formations] = await Promise.all([getAllSessions(), getAllFormations()]);
  const hidden = new Set(formations.filter((formation) => formation.published === false).map((formation) => formation.slug));
  return sessions.filter((session) => !hidden.has(session.formationSlug));
}

/** Toutes les sessions : réservé à l'admin. */
export async function getAllSessions(): Promise<Session[]> {
  try {
    const service = getCatalogService();
    const sessions = await service.listSessions();

    // Aucune session en base : le site n'en affiche aucune. On ne retombe pas
    // sur le fichier, sinon on proposerait des dates inexistantes en base.
    return [...sessions].sort((left, right) => left.startDate.localeCompare(right.startDate));
  } catch (error) {
    console.error("[content] Les sessions n'ont pas pu être chargées depuis la base", error);
    return catalog.sessions;
  }
}

/** Sessions à venir d'une formation : une session déjà commencée ne se réserve plus. */
export async function getSessionsForFormation(slug: string): Promise<Session[]> {
  const sessions = await getSessions();
  const today = new Date().toISOString().slice(0, 10);
  return sessions.filter((session) => session.formationSlug === slug && (session.startDate || "") >= today);
}

export async function getRegistrations(): Promise<Registration[]> {
  try {
    const service = getRegistrationService();
    return await service.listRegistrations();
  } catch {
    return [];
  }
}

export async function getBulletinInscriptions(): Promise<BulletinInscriptionWithAttempts[]> {
  try {
    const bulletinService = getBulletinInscriptionService();
    const quizService = getQuizService();
    const [bulletins, quizAttempts] = await Promise.all([
      bulletinService.listBulletinInscriptions(),
      quizService.listAllQuizAttempts(),
    ]);

    return bulletins.map((bulletin) => ({
      ...bulletin,
      quizAttempts: quizAttempts.filter((attempt) => attempt.bulletinInscriptionId === bulletin.id),
    }));
  } catch {
    return [];
  }
}

export async function getParticipants(): Promise<Participant[]> {
  try {
    const service = getParticipantsService();
    return await service.listParticipants();
  } catch {
    return [];
  }
}

export async function getCompanies(): Promise<Company[]> {
  try {
    const service = getCompanyService();
    return await service.listCompanies();
  } catch {
    return [];
  }
}

export async function getCrmTasks(): Promise<CrmTask[]> {
  try {
    const service = getCrmService();
    return await service.listCrmTasks();
  } catch {
    return [];
  }
}

export async function getCrmInteractions(): Promise<CrmInteraction[]> {
  try {
    const service = getCrmService();
    return await service.listCrmInteractions();
  } catch {
    return [];
  }
}

export async function getArticles(): Promise<Article[]> {
  try {
    const service = getEditorialService();
    return await service.listArticles();
  } catch {
    return blogArticles;
  }
}

/**
 * Articles visibles des visiteurs : les brouillons sont réservés à l'admin et
 * à l'aperçu. `getArticles()` reste non filtré pour l'écran d'administration.
 */
export async function getPublishedArticles(): Promise<Article[]> {
  const articles = await getArticles();
  return articles.filter((article) => article.published !== false);
}

export async function getArticleBySlug(slug: string): Promise<Article | undefined> {
  try {
    const service = getEditorialService();
    const article = await service.getArticleBySlug(slug);
    return article ?? undefined;
  } catch {
    return blogArticles.find((article) => article.slug === slug);
  }
}

/**
 * Visuels de catégorie et de sous-catégorie réglés dans l'admin. En cas
 * d'erreur on renvoie une liste vide : les visuels codés en dur prennent alors
 * le relais, plutôt que de casser la page.
 */
export async function getCategoryVisuals(): Promise<CategoryVisual[]> {
  try {
    const service = require("../../backend/services/categoryVisualService.js") as {
      listCategoryVisuals: () => Promise<CategoryVisual[]>;
    };
    return await service.listCategoryVisuals();
  } catch {
    return [];
  }
}

/** Avis publiés, pour le carrousel de la page d'accueil. */
export async function getPublishedReviews(): Promise<Review[]> {
  try {
    const service = require("../../backend/services/reviewService.js") as {
      listReviews: () => Promise<Review[]>;
    };
    const reviews = await service.listReviews();
    return reviews.filter((review) => review.published !== false);
  } catch (error) {
    // Sans trace, une panne de base faisait disparaître le carrousel sans
    // qu'aucun message ne l'explique.
    console.error("[content] Les avis n'ont pas pu être chargés", error);
    return [];
  }
}

export { formatDateRange, formatShortDate } from "./dates";
