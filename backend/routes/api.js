const express = require("express");
const archiver = require("archiver");
const { z } = require("zod");
const { formLimiter, honeypotGuard, loginLimiter } = require("../middleware/security");
const { adminAuth } = require("../middleware/adminAuth");
const { isDatabaseConnected } = require("../services/prismaClient");
const {
  listFormations,
  getFormationBySlug,
  listSessions,
  deleteFormation,
  setFormationPublished,
  setFormationVisual,
  createFormation,
  createSession,
  deleteSession,
  updateFormation,
  updateSession,
} = require("../services/catalogService");
const { createArticle, deleteArticle, getArticleBySlug, listArticles, updateArticle } = require("../services/editorialService");
const {
  createImageUploadHandler,
  handleArticleImageUpload,
  handleFormationImageUpload,
} = require("../middleware/articleImageUpload");
const {
  FEEDBACK_KINDS,
  FEEDBACK_PAGES,
  createFeedback,
  deleteFeedback,
  listFeedbacks,
  updateFeedbackStatus,
} = require("../services/feedbackService");
const { handleDocumentUpload } = require("../middleware/documentUpload");
const {
  createDocument,
  deleteDocument,
  getFolderByToken,
  getOrCreateFolder,
  getTemplate,
  listDocuments,
  listDocumentsForFormation,
  listFoldersByRegistrations,
  listTemplates,
  saveTemplate,
  updateDocument,
} = require("../services/inscriptionFolderService");
const { listCategoryVisuals, saveCategoryVisual } = require("../services/categoryVisualService");
const { listReviews, createReview, updateReview, deleteReview } = require("../services/reviewService");
const { createCompany, listCompanies, updateCompany } = require("../services/companyService");
const { createCrmInteraction, createCrmTask, listCrmInteractions, listCrmTasks, updateCrmTask } = require("../services/crmService");
const { buildWeeklyExportWorkbook, weeklyExportFileName } = require("../services/weeklyExportService");
const { runWeeklyExport } = require("../scheduler");
const {
  createRegistration,
  createManualRegistration,
  listRegistrations,
  updateRegistrationStatus,
  listRegistrationNotes,
  addRegistrationNote,
  linkOrCreateRegistrationForBulletin,
  markRegistrationCompleteForBulletin,
  deleteRegistration,
  MANUAL_STATUSES,
} = require("../services/registrationService");
const { createBulletinInscription, listBulletinInscriptions, getBulletinInscriptionById } = require("../services/bulletinInscriptionService");
const { listParticipants } = require("../services/participantsService");
const { generateBulletinPdf, generateQuizPdf } = require("../services/pdfService");
const { generateProgrammePdf } = require("../services/programmePdfService");
const { generateSessionsPdf } = require("../services/sessionsPdfService");
const {
  sendBulletinConfirmationEmail,
  sendQuizResultEmail,
  sendInternalRegistrationNotification,
  sendRegistrationAcknowledgement,
  sendInternalBulletinNotification,
  sendLearnerQuizInviteEmail,
} = require("../services/mailService");
const {
  listAdminUsers,
  getAdminUserById,
  createAdminUser,
  deleteAdminUser,
  verifyAdminCredentials,
  countAdminUsers,
} = require("../services/adminUserService");
const { setSessionCookie, clearSessionCookie } = require("../services/adminSession");
const {
  getQuizBySlug,
  listQuizzesForAdmin,
  getPublicQuizByFormationSlug,
  getPublicQuizBySlug,
  submitQuizAttempt,
  listAllQuizAttempts,
  getQuizAttemptById,
} = require("../services/quizService");

const inscriptionSchema = z.object({
  company: z.string().min(2).max(120),
  contactName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(30),
  formationSlug: z.string().min(2),
  // Facultative : 35 formations sur 49 n'ont aucune session programmée, et le
  // formulaire de leur page envoyait une session vide, rejetée en erreur 500.
  // Une demande sans date est légitime : l'équipe propose ensuite une session.
  sessionId: z.string().max(120).optional().default(""),
  message: z.string().max(1000).optional().default(""),
});

/** "2026-10-26" -> "26 octobre 2026", pour les messages envoyes aux prospects. */
function formatDateFr(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

// Retour de recette. La capture est facultative : son URL vient de la route
// d'upload, elle n'est donc jamais saisie a la main.
const feedbackSchema = z.object({
  page: z.string().min(2).max(120),
  kind: z.string().max(40).optional().default("Problème"),
  author: z.string().min(2).max(120),
  message: z.string().min(5).max(2000),
  // Seulement une capture déposée sur ce site (pas d'image externe servant de traceur).
  imageUrl: z
    .string()
    .max(300)
    .regex(/^(\/uploads\/retours\/[0-9a-f-]{36}\.(png|jpe?g|webp|gif))?$/i, "Image invalide.")
    .optional()
    .default(""),
});

const manualRegistrationSchema = z.object({
  company: z.string().min(2).max(120),
  contactName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(30),
  formationSlug: z.string().min(2),
  sessionId: z.string().min(2).optional(),
  message: z.string().max(1000).optional().default(""),
});

/*
 * Limites calées sur les programmes officiels repris mot pour mot (décembre
 * 2026) : jusqu'à 29 points par séquence, 12 séquences par jour, des
 * modalités de près de 500 caractères, et des séquences sans points
 * (« Bilan de la journée »). Les anciennes limites refusaient 30 fiches sur 49.
 */
const programmeSequenceSchema = z.object({
  title: z.string().min(2).max(400),
  // L'éditeur de programme envoie les lignes telles quelles : une ligne
  // ajoutée puis laissée vide bloquait tout l'enregistrement. On l'ignore.
  points: z.preprocess(
    (value) =>
      Array.isArray(value)
        ? value.map((item) => (typeof item === "string" ? item.trim() : item)).filter((item) => item !== "")
        : value,
    z.array(z.string().min(1).max(1000)).max(60)
  ),
});

const programmeDaySchema = z.object({
  title: z.string().min(2).max(400),
  sequences: z.array(programmeSequenceSchema).min(1).max(40),
});

const formationSchema = z.object({
  slug: z.string().min(3).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(160),
  shortTitle: z.string().min(2).max(80),
  category: z.string().min(2).max(100),
  duration: z.string().min(2).max(60),
  // « 3h30 » est une durée détaillée valable.
  durationDetails: z.string().min(2).max(1000),
  location: z.string().min(2).max(160),
  audience: z.string().min(2).max(600),
  summary: z.string().min(10).max(1000),
  description: z.string().min(10).max(4000),
  // Liste vide acceptée : le bloc « Points forts » est alors masqué.
  benefits: z.array(z.string().min(2).max(1000)).max(30),
  objectives: z.array(z.string().min(2).max(1000)).min(1).max(30),
  prerequisites: z.array(z.string().min(2).max(1000)).min(1).max(30),
  modalities: z.array(z.string().min(2).max(1500)).min(1).max(30),
  programme: z.array(programmeDaySchema).min(1).max(20),
  certification: z.string().min(10).max(1000),
  price: z.string().min(2).max(60),
  priceDetails: z.string().min(10).max(1000),
  // Pas encore de taux pour certaines formations : champ vide accepté.
  successRate: z.string().max(200),
  handicapPolicy: z.string().min(10).max(2000),
  levelLabel: z.string().max(60).optional().default(""),
  subCategory: z.string().max(80).optional().default(""),
  cpfEligible: z.coerce.boolean().optional().default(false),
  bannerImage: z.string().max(500).optional().default(""),
  bannerPosition: z.string().max(40).optional().default(""),
  tilePosition: z.string().max(40).optional().default(""),
});

const categoryVisualSchema = z.object({
  scope: z.enum(["category", "subCategory"]),
  name: z.string().min(1).max(120),
  image: z.string().max(500).optional().default(""),
  bannerPosition: z.string().max(40).optional().default(""),
  tilePosition: z.string().max(40).optional().default(""),
});

const reviewSchema = z.object({
  author: z.string().min(2).max(160),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  quote: z.string().min(5).max(2000),
  source: z.string().max(60).optional().default("Google"),
  city: z.string().max(80).optional().default(""),
  period: z.string().max(60).optional().default(""),
  published: z.coerce.boolean().optional().default(true),
  position: z.coerce.number().int().min(0).max(999).optional().default(0),
});

const sessionSchema = z.object({
  formationSlug: z.string().min(3).max(120),
  city: z.string().min(2).max(120),
  startDate: z.string().min(10).max(10),
  endDate: z.string().min(10).max(10),
  mode: z.string().min(2).max(40),
});

const registrationStatusSchema = z.object({ status: z.string().min(2).max(40) });

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

const adminUserCreateSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  name: z.string().max(160).optional(),
});

const articleSchema = z.object({
  // Le slug est déduit du titre à la création ; il n'est pas imposé par le
  // client et ne change plus ensuite.
  slug: z.string().max(160).regex(/^[a-z0-9-]*$/).optional().default(""),
  title: z.string().min(5).max(220),
  category: z.string().min(2).max(80),
  // L'extrait et le temps de lecture sont calculés quand ils sont vides.
  excerpt: z.string().max(600).optional().default(""),
  readingTime: z.string().max(40).optional().default(""),
  // Contenu riche de l'éditeur ; il est filtré côté serveur avant stockage.
  bodyHtml: z.string().max(200000).optional().default(""),
  publishedAt: z.string().min(10).max(10),
  featuredFormationSlug: z.string().max(120).optional().default(""),
  coverImageUrl: z.string().max(500).optional(),
  published: z.coerce.boolean().optional().default(true),
  indexable: z.coerce.boolean().optional().default(true),
  seoTitle: z.string().max(200).optional().default(""),
  seoDescription: z.string().max(400).optional().default(""),
});

const companySchema = z.object({
  name: z.string().min(2).max(160),
  contactName: z.string().min(2).max(160),
  email: z.string().email(),
  phone: z.string().min(8).max(40),
  status: z.string().min(2).max(40),
  source: z.string().min(2).max(60),
  priority: z.string().min(2).max(40),
  owner: z.string().max(120).optional().default(""),
  notes: z.string().max(4000).optional().default(""),
  nextFollowUpAt: z.string().max(10).optional().or(z.literal("")),
  lastContactAt: z.string().max(10).optional().or(z.literal("")),
});

const crmTaskSchema = z.object({
  companyId: z.string().min(2),
  title: z.string().min(2).max(180),
  description: z.string().max(2000).optional().default(""),
  status: z.string().min(2).max(40),
  dueDate: z.string().max(10).optional().or(z.literal("")),
  owner: z.string().max(120).optional().default(""),
});

const crmInteractionSchema = z.object({
  companyId: z.string().min(2),
  type: z.string().min(2).max(80),
  channel: z.string().max(80).optional().default(""),
  summary: z.string().min(4).max(4000),
  owner: z.string().max(120).optional().default(""),
  occurredAt: z.string().max(10).optional().or(z.literal("")),
});

const learnerSchema = z.object({
  fullName: z.string().min(2).max(160),
  email: z.string().email(),
  role: z.string().max(160).optional(),
  phone: z.string().max(30).optional(),
  birthDate: z.string().max(10).optional(),
  hasDisability: z.coerce.boolean().optional().default(false),
  disabilityDetails: z.string().max(1000).optional(),
});

const bulletinInscriptionSchema = z.object({
  formationSlug: z.string().min(2).max(160),
  sessionId: z.string().max(120).optional(),
  sessionDates: z.string().max(160).optional(),
  sessionLocation: z.string().max(160).optional(),
  source: z.string().max(160).optional(),
  distributorName: z.string().max(160).optional(),
  companyName: z.string().min(2).max(200),
  siret: z.string().max(20).optional(),
  apeCode: z.string().max(10).optional(),
  companyAddress: z.string().max(300).optional(),
  sponsorFullName: z.string().min(2).max(160),
  sponsorRole: z.string().max(160).optional(),
  sponsorEmail: z.string().email(),
  sponsorPhone: z.string().min(8).max(30),
  learners: z.array(learnerSchema).min(1).max(3),
});

const quizAttemptSchema = z.object({
  // Absent avec le lien général du questionnaire : société, formation et session sont alors obligatoires.
  bulletinInscriptionId: z.string().min(2).optional(),
  formationSlug: z.string().max(120).optional(),
  sessionLabel: z.string().max(160).optional(),
  quizSlug: z.string().min(2).max(80),
  learnerFullName: z.string().min(2).max(160),
  learnerEmail: z.string().email(),
  companyName: z.string().max(200).optional(),
  // Libellé (choix unique), liste de libellés (cases à cocher) ou texte libre.
  answers: z
    .record(z.string().max(80), z.union([z.string().max(2000), z.array(z.string().max(300)).max(40)]))
    .refine((value) => Object.keys(value).length <= 120, "Trop de réponses."),
  selfRatings: z.record(z.string().max(80), z.string().max(40)).optional(),
});

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function createApiRouter() {
  const router = express.Router();

  // Garde admin posée aussi dans le routeur : montée seulement sur /api/admin
  // dans createApp, elle était contournée par /api//admin/... (Express retire
  // /api puis le routeur voit /admin/...).
  router.use("/admin", adminAuth);

  router.get(
    "/formations",
    asyncHandler(async (_req, res) => {
      const formations = await listFormations();
      // Les brouillons ne sortent pas de l'admin.
      res.json({ data: formations.filter((formation) => formation.published) });
    })
  );

  router.get(
    "/formations/:slug",
    asyncHandler(async (req, res) => {
      const formation = await getFormationBySlug(req.params.slug);

      if (!formation || !formation.published) {
        return res.status(404).json({ error: "Formation not found" });
      }

      return res.json({ data: formation });
    })
  );

  router.get(
    "/sessions",
    asyncHandler(async (_req, res) => {
      const [sessions, formations] = await Promise.all([listSessions(), listFormations()]);
      const hidden = new Set(formations.filter((formation) => !formation.published).map((formation) => formation.slug));
      res.json({ data: sessions.filter((session) => !hidden.has(session.formationSlug)) });
    })
  );

  router.get(
    "/articles",
    asyncHandler(async (_req, res) => {
      // API publique : jamais les brouillons (l'admin a sa propre route).
      const articles = await listArticles();
      res.json({ data: articles.filter((article) => article.published !== false) });
    })
  );

  router.get(
    "/articles/:slug",
    asyncHandler(async (req, res) => {
      const article = await getArticleBySlug(req.params.slug);

      if (!article || article.published === false) {
        return res.status(404).json({ error: "Article not found" });
      }

      return res.json({ data: article });
    })
  );

  router.post(
    "/inscription",
    formLimiter,
    honeypotGuard,
    asyncHandler(async (req, res) => {
      const payload = inscriptionSchema.parse(req.body);

      // La session doit exister en base : si le catalogue a ete redeploye sans
      // reseed, la page propose des sessions absentes de la base et l'insertion
      // echouait sur la cle etrangere, avec une erreur 500 incomprehensible.
      const knownSessions = await listSessions();
      if (payload.sessionId && !knownSessions.some((item) => item.id === payload.sessionId)) {
        return res.status(409).json({
          error:
            "Cette session n'est plus disponible. Rechargez la page pour voir les dates à jour, ou contactez-nous directement.",
        });
      }

      const registration = await createRegistration(payload);

      // On répond tout de suite : le visiteur attendait jusqu'ici l'envoi de
      // l'email interne, soit plusieurs secondes (voire un échec apparent)
      // quand le serveur SMTP est lent. La notification part ensuite.
      res.status(201).json({ data: registration, message: "Inscription enregistrée" });

      Promise.all([getFormationBySlug(registration.formationSlug), listSessions()])
        .then(([formation, sessions]) => {
          const session = sessions.find((item) => item.id === registration.sessionId) || null;
          return Promise.all([
            sendInternalRegistrationNotification({ registration, formation, session }),
            // Accusé de réception au prospect : il n'avait aucune trace de sa
            // demande jusqu'ici.
            sendRegistrationAcknowledgement({ registration, formation, session }),
          ]);
        })
        .catch((error) => {
          console.error("[api] Échec de l'envoi des emails de pré-inscription", error);
        });
    })
  );

  router.post(
    "/bulletin-inscription",
    formLimiter,
    honeypotGuard,
    asyncHandler(async (req, res) => {
      const payload = bulletinInscriptionSchema.parse(req.body);
      const formationBeforeCreate = await getFormationBySlug(payload.formationSlug);

      if (!formationBeforeCreate) {
        return res.status(400).json({ error: "Formation inconnue." });
      }

      const bulletin = await createBulletinInscription(payload);

      const [formation, sessions] = await Promise.all([
        getFormationBySlug(bulletin.formationSlug),
        listSessions(),
      ]);
      const session = sessions.find((item) => item.id === bulletin.sessionId) || null;

      const pdfBuffer = await generateBulletinPdf(bulletin, formation, session);
      const quiz = getPublicQuizByFormationSlug(bulletin.formationSlug);
      // Un bulletin peut porter plusieurs apprenants (1 à 3) : chacun doit faire sa propre
      // auto-évaluation, donc on génère un lien par apprenant avec son nom et l'entreprise
      // du bulletin verrouillés en query params (voir QuizForm.tsx pour les noms de champs).
      const quizLinks = quiz
        ? bulletin.learners.map((learner) => ({
            learnerFullName: learner.fullName,
            learnerEmail: learner.email,
            url: `${process.env.SITE_URL || "http://localhost:3000"}/auto-evaluation/${quiz.slug}?bulletinInscriptionId=${bulletin.id}&learnerFullName=${encodeURIComponent(learner.fullName)}&learnerEmail=${encodeURIComponent(learner.email)}&companyName=${encodeURIComponent(bulletin.companyName)}`,
          }))
        : [];

      const emailResult = await sendBulletinConfirmationEmail({
        bulletin,
        formation,
        session,
        pdfBuffer,
        quizLinks,
      });

      try {
        await sendInternalBulletinNotification({ bulletin, formation, session });
      } catch (error) {
        console.error("[api] Échec de l'envoi de la notification interne de bulletin d'inscription", error);
      }

      // Envoi défensif par apprenant : un échec individuel ne doit jamais faire échouer
      // la requête ni empêcher l'envoi aux autres apprenants du même bulletin.
      if (quiz) {
        for (const learner of bulletin.learners) {
          const link = quizLinks.find((item) => item.learnerEmail === learner.email);
          if (!link) continue;

          try {
            await sendLearnerQuizInviteEmail({ learner, formation, quizUrl: link.url });
          } catch (error) {
            console.error("[api] Échec de l'envoi de l'invitation à l'auto-évaluation à un apprenant", error);
          }
        }
      }

      try {
        await linkOrCreateRegistrationForBulletin(bulletin, { hasQuiz: Boolean(quiz) });
      } catch (error) {
        console.error("[api] Échec du rattachement du bulletin à une pré-inscription", error);
      }

      res.status(201).json({
        data: { id: bulletin.id, quizSlug: quiz ? quiz.slug : null, quizLinks },
        message: emailResult.sent
          ? "Bulletin d'inscription enregistré, un email de confirmation vous a été envoyé."
          : "Bulletin d'inscription enregistré. L'envoi de l'email de confirmation n'est pas encore configuré.",
      });
    })
  );

  router.get(
    "/quiz/:formationSlug",
    asyncHandler(async (req, res) => {
      const quiz = getPublicQuizByFormationSlug(req.params.formationSlug);

      if (!quiz) {
        return res.status(404).json({ error: "Aucune auto-évaluation pour cette formation" });
      }

      return res.json({ data: quiz });
    })
  );

  router.get(
    "/quiz-by-slug/:quizSlug",
    asyncHandler(async (req, res) => {
      const quiz = getPublicQuizBySlug(req.params.quizSlug);

      if (!quiz) {
        return res.status(404).json({ error: "Auto-évaluation introuvable" });
      }

      return res.json({ data: quiz });
    })
  );

  router.post(
    "/quiz-attempt",
    formLimiter,
    honeypotGuard,
    asyncHandler(async (req, res) => {
      const payload = quizAttemptSchema.parse(req.body);
      const result = await submitQuizAttempt(payload);
      const quiz = getQuizBySlug(payload.quizSlug);

      const pdfBuffer = await generateQuizPdf(quiz, result);
      await sendQuizResultEmail({ quizTitle: quiz?.title || payload.quizSlug, attempt: result.attempt, pdfBuffer });

      try {
        if (payload.bulletinInscriptionId) await markRegistrationCompleteForBulletin(payload.bulletinInscriptionId);
      } catch (error) {
        console.error("[api] Échec de la mise à jour du statut suite à l'auto-évaluation", error);
      }

      res.status(201).json({
        data: {
          scoreOn20: result.attempt.scoreOn20,
          correctCount: result.correctCount,
          totalQuestions: result.totalQuestions,
          details: result.details,
        },
        message: "Auto-évaluation enregistrée",
      });
    })
  );

  router.get(
    "/admin/registrations",
    asyncHandler(async (_req, res) => {
      const registrations = await listRegistrations();
      res.json({ data: registrations });
    })
  );

  router.post(
    "/admin/registrations",
    asyncHandler(async (req, res) => {
      const payload = manualRegistrationSchema.parse(req.body);
      const registration = await createManualRegistration(payload);
      res.status(201).json({ data: registration, message: "Inscription ajoutée." });
    })
  );

  router.patch(
    "/admin/registrations/:id/status",
    asyncHandler(async (req, res) => {
      const { status } = registrationStatusSchema.parse(req.body);
      const updated = await updateRegistrationStatus(req.params.id, status);
      if (!updated) return res.status(404).json({ error: "Inscription introuvable" });
      return res.json({ data: updated });
    })
  );

  router.delete(
    "/admin/registrations/:id",
    asyncHandler(async (req, res) => {
      const deleted = await deleteRegistration(req.params.id);
      if (!deleted) return res.status(404).json({ error: "Inscription introuvable" });
      return res.status(204).send();
    })
  );

  router.get(
    "/admin/registrations/:id/notes",
    asyncHandler(async (req, res) => {
      const notes = await listRegistrationNotes(req.params.id);
      return res.json({ data: notes });
    })
  );

  router.post(
    "/admin/registrations/:id/notes",
    asyncHandler(async (req, res) => {
      const { text } = z.object({ text: z.string().min(1).max(2000) }).parse(req.body);
      const adminUser = await getAdminUserById(req.adminUserId);
      const authorName = adminUser?.name || adminUser?.email || "Administrateur";

      const created = await addRegistrationNote(req.params.id, { authorName, text });
      if (!created) return res.status(404).json({ error: "Inscription introuvable" });
      return res.status(201).json({ data: created });
    })
  );

  router.get(
    "/admin/overview",
    asyncHandler(async (_req, res) => {
      const [formations, sessions, registrations, articles, companies, crmTasks, crmInteractions] = await Promise.all([
        listFormations(),
        listSessions(),
        listRegistrations(),
        listArticles(),
        listCompanies(),
        listCrmTasks(),
        listCrmInteractions(),
      ]);

      res.json({ data: { formations, sessions, registrations, articles, companies, crmTasks, crmInteractions } });
    })
  );

  router.get(
    "/admin/bulletin-inscriptions",
    asyncHandler(async (_req, res) => {
      const [bulletins, quizAttempts] = await Promise.all([
        listBulletinInscriptions(),
        listAllQuizAttempts(),
      ]);

      const data = bulletins.map((bulletin) => ({
        ...bulletin,
        quizAttempts: quizAttempts.filter((attempt) => attempt.bulletinInscriptionId === bulletin.id),
      }));

      res.json({ data });
    })
  );

  router.get(
    "/admin/participants",
    asyncHandler(async (_req, res) => {
      const participants = await listParticipants();
      res.json({ data: participants });
    })
  );

  router.get("/admin/system-status", (_req, res) => {
    res.json({ data: { databaseConnected: isDatabaseConnected() } });
  });

  // Telechargement direct de l'export, sans attendre l'envoi du vendredi.
  router.get(
    "/admin/export-hebdomadaire",
    asyncHandler(async (_req, res) => {
      const { buffer } = await buildWeeklyExportWorkbook();

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${weeklyExportFileName()}"`);
      res.send(buffer);
    })
  );

  // Declenche l'envoi par mail a la demande, pour verifier le parametrage.
  router.post(
    "/admin/export-hebdomadaire/envoyer",
    asyncHandler(async (_req, res) => {
      const result = await runWeeklyExport();

      if (!result.sent) {
        return res.status(502).json({
          error:
            result.reason === "smtp_not_configured"
              ? "SMTP non configuré : l'export n'a pas pu être envoyé."
              : "L'envoi de l'export a échoué.",
        });
      }

      res.json({ data: result, message: `Export envoyé à ${result.recipients.join(", ")}` });
    })
  );

  router.get(
    "/admin/bulletin-inscriptions/:id/pdf",
    asyncHandler(async (req, res) => {
      const bulletin = await getBulletinInscriptionById(req.params.id);

      if (!bulletin) {
        return res.status(404).json({ error: "Bulletin d'inscription introuvable" });
      }

      const [formation, sessions] = await Promise.all([
        getFormationBySlug(bulletin.formationSlug),
        listSessions(),
      ]);
      const session = sessions.find((item) => item.id === bulletin.sessionId) || null;

      const pdfBuffer = await generateBulletinPdf(bulletin, formation, session);

      res.set("Content-Type", "application/pdf");
      res.set("Content-Disposition", `inline; filename="bulletin-${bulletin.id}.pdf"`);
      return res.send(pdfBuffer);
    })
  );

  router.get(
    "/admin/formations/:slug/programme.pdf",
    asyncHandler(async (req, res) => {
      const formation = await getFormationBySlug(req.params.slug);

      if (!formation) {
        return res.status(404).json({ error: "Formation introuvable" });
      }

      const pdfBuffer = await generateProgrammePdf(formation);

      res.set("Content-Type", "application/pdf");
      // inline : le PDF s'ouvre dans l'onglet au lieu d'etre telecharge. Le
      // nom de fichier reste utilise si le lecteur propose l'enregistrement.
      res.set("Content-Disposition", `inline; filename="programme-${formation.slug}.pdf"`);
      return res.send(pdfBuffer);
    })
  );

  // Calendrier de toutes les sessions (formations, dates, lieux) en un seul PDF.
  router.get(
    "/admin/sessions.pdf",
    asyncHandler(async (_req, res) => {
      const [formations, sessions] = await Promise.all([listFormations(), listSessions()]);
      const pdfBuffer = await generateSessionsPdf(formations, sessions);

      res.set("Content-Type", "application/pdf");
      res.set("Content-Disposition", `inline; filename="calendrier-sessions.pdf"`);
      return res.send(pdfBuffer);
    })
  );

  router.get(
    "/admin/sessions/:id/documents.zip",
    asyncHandler(async (req, res) => {
      const [sessions, bulletins, quizAttempts, registrations] = await Promise.all([
        listSessions(),
        listBulletinInscriptions(),
        listAllQuizAttempts(),
        listRegistrations(),
      ]);
      const session = sessions.find((item) => item.id === req.params.id);

      if (!session) {
        return res.status(404).json({ error: "Session introuvable" });
      }

      // Un bulletin porte son propre sessionId (saisi dans le formulaire du bulletin), qui
      // peut différer de celui de la pré-inscription d'origine liée. On rassemble donc les
      // bulletins qui pointent directement vers cette session ET ceux rattachés (via
      // bulletinInscriptionId) à une pré-inscription de cette session, pour ne rater aucun
      // document déjà visible dans le tableau "Inscrits à cette session".
      const bulletinsById = new Map(bulletins.map((bulletin) => [bulletin.id, bulletin]));
      const relevantBulletinIds = new Set();

      for (const bulletin of bulletins) {
        if (bulletin.sessionId === session.id) relevantBulletinIds.add(bulletin.id);
      }
      for (const registration of registrations) {
        if (registration.sessionId === session.id && registration.bulletinInscriptionId) {
          relevantBulletinIds.add(registration.bulletinInscriptionId);
        }
      }

      const sessionBulletins = Array.from(relevantBulletinIds)
        .map((id) => bulletinsById.get(id))
        .filter(Boolean);

      if (sessionBulletins.length === 0) {
        return res.status(404).json({ error: "Aucun bulletin d'inscription pour cette session." });
      }

      const formation = await getFormationBySlug(session.formationSlug);

      const usedNames = new Set();
      function uniqueName(baseName) {
        let candidate = baseName;
        let suffix = 2;
        while (usedNames.has(candidate)) {
          candidate = `${baseName.replace(/\.pdf$/, "")}-${suffix}.pdf`;
          suffix += 1;
        }
        usedNames.add(candidate);
        return candidate;
      }

      function slugifyName(value) {
        return (
          String(value || "")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .replace(/[^a-zA-Z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .toLowerCase() || "sans-nom"
        );
      }

      // On génère tous les PDF AVANT d'envoyer le moindre header : si l'un d'eux plante,
      // on peut encore répondre avec une erreur JSON propre au lieu de corrompre un flux
      // déjà entamé (ce qui provoquait ERR_INVALID_RESPONSE côté navigateur).
      const files = [];
      for (const bulletin of sessionBulletins) {
        const bulletinPdf = await generateBulletinPdf(bulletin, formation, session);
        const companySlug = slugifyName(bulletin.companyName);
        files.push({ name: uniqueName(`bulletin-${companySlug}.pdf`), buffer: bulletinPdf });

        const learners = Array.isArray(bulletin.learners) ? bulletin.learners : [];
        for (const learner of learners) {
          const attempt = quizAttempts.find(
            (item) =>
              item.bulletinInscriptionId === bulletin.id &&
              (item.learnerEmail || "").trim().toLowerCase() === (learner.email || "").trim().toLowerCase(),
          );
          if (!attempt) continue;

          const quiz = getQuizBySlug(attempt.quizSlug);
          const attemptResult = await getQuizAttemptById(attempt.id);
          const quizPdf = await generateQuizPdf(quiz, attemptResult, { forTrainer: true });
          const learnerSlug = slugifyName(learner.fullName);
          files.push({ name: uniqueName(`autoeval-${companySlug}-${learnerSlug}.pdf`), buffer: quizPdf });
        }
      }

      res.set("Content-Type", "application/zip");
      res.set("Content-Disposition", `attachment; filename="documents-session-${session.id}.zip"`);

      const archive = archiver("zip", { zlib: { level: 9 } });
      archive.on("error", (error) => {
        console.error("[api] Échec de la génération de l'archive ZIP", error);
        res.destroy(error);
      });
      archive.pipe(res);

      for (const file of files) {
        archive.append(file.buffer, { name: file.name });
      }

      await archive.finalize();
    })
  );

  router.get(
    "/admin/quiz-attempts/:id/pdf",
    asyncHandler(async (req, res) => {
      const attemptResult = await getQuizAttemptById(req.params.id);

      if (!attemptResult) {
        return res.status(404).json({ error: "Auto-évaluation introuvable" });
      }

      const quiz = getQuizBySlug(attemptResult.attempt.quizSlug);
      const pdfBuffer = await generateQuizPdf(quiz, attemptResult, { forTrainer: true });

      res.set("Content-Type", "application/pdf");
      res.set("Content-Disposition", `inline; filename="auto-evaluation-${attemptResult.attempt.id}.pdf"`);
      return res.send(pdfBuffer);
    })
  );

  router.get(
    "/admin/companies",
    asyncHandler(async (_req, res) => {
      const companies = await listCompanies();
      res.json({ data: companies });
    })
  );

  router.post(
    "/admin/companies",
    asyncHandler(async (req, res) => {
      const payload = companySchema.parse(req.body);
      const company = await createCompany(payload);
      res.status(201).json({ data: company, message: "Fiche entreprise créée" });
    })
  );

  router.patch(
    "/admin/companies/:id",
    asyncHandler(async (req, res) => {
      const payload = companySchema.parse(req.body);
      const company = await updateCompany(req.params.id, payload);
      res.json({ data: company, message: "Fiche entreprise mise à jour" });
    })
  );

  router.get(
    "/admin/crm/tasks",
    asyncHandler(async (_req, res) => {
      const tasks = await listCrmTasks();
      res.json({ data: tasks });
    })
  );

  router.post(
    "/admin/crm/tasks",
    asyncHandler(async (req, res) => {
      const payload = crmTaskSchema.parse(req.body);
      const task = await createCrmTask(payload);
      res.status(201).json({ data: task, message: "Tâche créée" });
    })
  );

  router.patch(
    "/admin/crm/tasks/:id",
    asyncHandler(async (req, res) => {
      const payload = crmTaskSchema.parse(req.body);
      const task = await updateCrmTask(req.params.id, payload);
      res.json({ data: task, message: "Tâche mise à jour" });
    })
  );

  router.get(
    "/admin/crm/interactions",
    asyncHandler(async (_req, res) => {
      const interactions = await listCrmInteractions();
      res.json({ data: interactions });
    })
  );

  router.post(
    "/admin/crm/interactions",
    asyncHandler(async (req, res) => {
      const payload = crmInteractionSchema.parse(req.body);
      const interaction = await createCrmInteraction(payload);
      res.status(201).json({ data: interaction, message: "Échange enregistré" });
    })
  );

  router.post(
    "/admin/formations",
    asyncHandler(async (req, res) => {
      const payload = formationSchema.parse(req.body);
      const formation = await createFormation(payload);
      res.status(201).json({ data: formation, message: "Formation créée" });
    })
  );

  router.patch(
    "/admin/formations/:slug",
    asyncHandler(async (req, res) => {
      const payload = formationSchema.omit({ slug: true }).parse(req.body);
      const formation = await updateFormation(req.params.slug, payload);
      res.json({ data: formation, message: "Formation mise à jour" });
    })
  );

  // Questionnaires de positionnement, bonnes réponses comprises : réservé à l'admin
  // (validation par les formateurs). Les résultats reçus sont renvoyés sans le
  // détail des réponses, consultable dans le PDF de chaque tentative.
  router.get(
    "/admin/quizzes",
    asyncHandler(async (_req, res) => {
      const attempts = await listAllQuizAttempts();

      res.json({
        data: listQuizzesForAdmin(),
        attempts: attempts.map((attempt) => ({
          id: attempt.id,
          quizSlug: attempt.quizSlug,
          bulletinInscriptionId: attempt.bulletinInscriptionId,
          learnerFullName: attempt.learnerFullName,
          learnerEmail: attempt.learnerEmail,
          companyName: attempt.companyName,
          formationSlug: attempt.formationSlug || "",
          sessionLabel: attempt.sessionLabel || "",
          scoreOn20: attempt.scoreOn20,
          correctCount: attempt.correctCount ?? null,
          totalQuestions: attempt.totalQuestions ?? null,
          createdAt: attempt.createdAt,
        })),
      });
    })
  );

  router.patch(
    "/admin/formations/:slug/visual",
    asyncHandler(async (req, res) => {
      const payload = z
        .object({
          bannerImage: z.string().max(500).optional().default(""),
          bannerPosition: z.string().max(40).optional().default(""),
          tilePosition: z.string().max(40).optional().default(""),
        })
        .parse(req.body);
      const formation = await setFormationVisual(req.params.slug, payload);
      res.json({ data: formation, message: "Photo enregistrée" });
    })
  );

  router.patch(
    "/admin/formations/:slug/status",
    asyncHandler(async (req, res) => {
      const { published } = z.object({ published: z.boolean() }).parse(req.body);
      const formation = await setFormationPublished(req.params.slug, published);
      res.json({ data: formation, message: published ? "Formation publiée" : "Formation passée en brouillon" });
    })
  );

  router.delete(
    "/admin/formations/:slug",
    asyncHandler(async (req, res) => {
      const formation = await deleteFormation(req.params.slug);
      res.json({ data: formation, message: "Formation supprimée" });
    })
  );

  router.post(
    "/admin/sessions",
    asyncHandler(async (req, res) => {
      const payload = sessionSchema.parse(req.body);
      const session = await createSession({ ...payload, id: `session-${Date.now()}` });
      res.status(201).json({ data: session, message: "Session créée" });
    })
  );

  router.patch(
    "/admin/sessions/:id",
    asyncHandler(async (req, res) => {
      const payload = sessionSchema.parse(req.body);
      const session = await updateSession(req.params.id, payload);
      res.json({ data: session, message: "Session mise à jour" });
    })
  );

  router.delete(
    "/admin/sessions/:id",
    asyncHandler(async (req, res) => {
      const session = await deleteSession(req.params.id);
      res.json({ data: session, message: "Session supprimée" });
    })
  );

  // --- Retours des testeuses -------------------------------------------
  // Le depot est public : les testeuses n'ont pas de compte, le lien leur est
  // simplement partage. Le limiteur et le honeypot protegent du spam.
  const handleFeedbackImageUpload = createImageUploadHandler("retours");

  // --- Dossiers d'inscription -------------------------------------------
  // Page publique consultee par le prospect : le jeton tient lieu d'adresse,
  // on enregistre la consultation au passage.
  router.get(
    "/dossier/:token",
    asyncHandler(async (req, res) => {
      const dossier = await getFolderByToken(req.params.token, { trackView: true });

      if (!dossier) {
        return res.status(404).json({ error: "Dossier introuvable." });
      }

      const [formation, sessions, documents] = await Promise.all([
        getFormationBySlug(dossier.formationSlug),
        listSessions(),
        listDocumentsForFormation(dossier.formationSlug),
      ]);

      const session = dossier.sessionId ? sessions.find((item) => item.id === dossier.sessionId) || null : null;

      res.json({
        data: {
          formation: formation
            ? { slug: formation.slug, title: formation.title.trim(), duration: formation.duration }
            : null,
          session,
          companyName: dossier.companyName || "",
          contactName: dossier.contactName || "",
          contactEmail: dossier.contactEmail || "",
          contactPhone: dossier.contactPhone || "",
          documents,
        },
      });
    })
  );

  router.get(
    "/admin/inscription-documents",
    asyncHandler(async (_req, res) => {
      const documents = await listDocuments();
      res.json({ data: documents });
    })
  );

  // Apercu : ce que verra le prospect pour une formation donnee, sans avoir
  // a creer un dossier ni envoyer de message.
  router.get(
    "/admin/inscription-preview",
    asyncHandler(async (req, res) => {
      const formationSlug = String(req.query.formationSlug || "");

      if (!formationSlug) {
        return res.status(400).json({ error: "Formation manquante." });
      }

      const [formation, sessions, documents, modele] = await Promise.all([
        getFormationBySlug(formationSlug),
        listSessions(),
        listDocumentsForFormation(formationSlug),
        getTemplate(formationSlug),
      ]);

      if (!formation) {
        return res.status(404).json({ error: "Formation introuvable." });
      }

      // Premiere session a venir, pour que l'apercu montre de vraies dates.
      const aujourdhui = new Date().toISOString().slice(0, 10);
      const session =
        sessions
          .filter((item) => item.formationSlug === formationSlug && item.endDate >= aujourdhui)
          .sort((left, right) => left.startDate.localeCompare(right.startDate))[0] || null;

      const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get("host")}`;

      const dates = session
        ? `${formatDateFr(session.startDate)} au ${formatDateFr(session.endDate)}`
        : "dates à définir";

      const remplace = (texte) =>
        texte
          .replace(/\{\{formation\}\}/g, formation.title.trim())
          .replace(/\{\{ville\}\}/g, session ? session.city : "ville à définir")
          .replace(/\{\{dates\}\}/g, dates)
          .replace(/\{\{contact\}\}/g, "Sophie Martin")
          .replace(/\{\{societe\}\}/g, "ENTREPRISE EXEMPLE")
          .replace(/\{\{lien_dossier\}\}/g, `${siteUrl}/dossier/apercu`);

      res.json({
        data: {
          formation: { slug: formation.slug, title: formation.title.trim() },
          session,
          documents,
          subject: remplace(modele.subject),
          body: remplace(modele.body),
          templateIsCustom: Boolean(modele.custom && modele.formationSlug === formationSlug),
        },
      });
    })
  );

  router.post(
    "/admin/inscription-documents",
    handleDocumentUpload,
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "Aucun fichier reçu." });
      }

      const document = await createDocument({
        label: (req.body.label || req.file.originalname).trim(),
        description: (req.body.description || "").trim(),
        formationSlug: (req.body.formationSlug || "").trim(),
        fileUrl: `/uploads/documents/${req.file.filename}`,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        position: Number.parseInt(req.body.position, 10) || 0,
      });

      res.status(201).json({ data: document, message: "Document ajouté" });
    })
  );

  // handleDocumentUpload passe la main quand la requete n'est pas multipart :
  // la meme route sert donc aux modifications simples et au remplacement du
  // fichier.
  router.patch(
    "/admin/inscription-documents/:id",
    handleDocumentUpload,
    asyncHandler(async (req, res) => {
      const payload = z
        .object({
          label: z.string().min(1).max(160).optional(),
          description: z.string().max(400).optional(),
          formationSlug: z.string().max(160).optional(),
          position: z.coerce.number().int().optional(),
          published: z.coerce.boolean().optional(),
        })
        .parse(req.body || {});

      if (req.file) {
        payload.fileUrl = `/uploads/documents/${req.file.filename}`;
        payload.fileName = req.file.originalname;
        payload.fileSize = req.file.size;
      }

      const document = await updateDocument(req.params.id, payload);

      res.json({
        data: document,
        message: req.file ? "Document et fichier mis à jour" : "Document mis à jour",
      });
    })
  );

  router.delete(
    "/admin/inscription-documents/:id",
    asyncHandler(async (req, res) => {
      await deleteDocument(req.params.id);
      res.json({ message: "Document supprimé" });
    })
  );

  router.get(
    "/admin/inscription-templates",
    asyncHandler(async (req, res) => {
      const [modeles, parDefaut] = await Promise.all([listTemplates(), getTemplate(req.query.formationSlug || "")]);
      res.json({ data: { templates: modeles, effective: parDefaut } });
    })
  );

  router.put(
    "/admin/inscription-templates",
    asyncHandler(async (req, res) => {
      const payload = z
        .object({
          formationSlug: z.string().max(160).optional().default(""),
          subject: z.string().min(1).max(200),
          body: z.string().min(1).max(8000),
        })
        .parse(req.body);

      const modele = await saveTemplate(payload);

      res.json({ data: modele, message: "Modèle enregistré" });
    })
  );

  // Prepare l'envoi : cree le dossier si besoin et renvoie le message pret.
  router.post(
    "/admin/inscriptions/:id/dossier",
    asyncHandler(async (req, res) => {
      const payload = z
        .object({
          formationSlug: z.string().min(1),
          companyName: z.string().max(160).optional().default(""),
          contactName: z.string().max(160).optional().default(""),
          contactEmail: z.string().max(200).optional().default(""),
          contactPhone: z.string().max(60).optional().default(""),
          sessionId: z.string().max(120).optional().default(""),
        })
        .parse(req.body);

      const dossier = await getOrCreateFolder({ registrationId: req.params.id, ...payload });

      const [formation, sessions, modele] = await Promise.all([
        getFormationBySlug(payload.formationSlug),
        listSessions(),
        getTemplate(payload.formationSlug),
      ]);

      const session = dossier.sessionId ? sessions.find((item) => item.id === dossier.sessionId) || null : null;
      const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get("host")}`;
      const lien = `${siteUrl}/dossier/${dossier.token}`;

      const dates = session
        ? `${formatDateFr(session.startDate)} au ${formatDateFr(session.endDate)}`
        : "dates à définir";

      const remplace = (texte) =>
        texte
          .replace(/\{\{formation\}\}/g, formation ? formation.title.trim() : payload.formationSlug)
          .replace(/\{\{ville\}\}/g, session ? session.city : "ville à définir")
          .replace(/\{\{dates\}\}/g, dates)
          .replace(/\{\{contact\}\}/g, payload.contactName || "")
          .replace(/\{\{societe\}\}/g, payload.companyName || "")
          .replace(/\{\{lien_dossier\}\}/g, lien);

      res.json({
        data: {
          url: lien,
          token: dossier.token,
          subject: remplace(modele.subject),
          body: remplace(modele.body),
          email: payload.contactEmail,
        },
      });
    })
  );

  router.get("/retours/options", (_req, res) => {
    res.json({ data: { pages: FEEDBACK_PAGES, kinds: FEEDBACK_KINDS } });
  });

  // Lecture publique : pendant la recette, les testeuses voient ce qui a deja
  // ete signale, ce qui evite les doublons. En lecture seule : changer un
  // statut ou supprimer reste reserve a l'admin.
  router.get(
    "/retours",
    asyncHandler(async (_req, res) => {
      const feedbacks = await listFeedbacks();
      res.json({ data: feedbacks });
    })
  );

  router.post(
    "/retours/image",
    formLimiter,
    handleFeedbackImageUpload,
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "Aucun fichier reçu." });
      }

      return res.status(201).json({ data: { url: `/uploads/retours/${req.file.filename}` } });
    })
  );

  router.post(
    "/retours",
    formLimiter,
    honeypotGuard,
    asyncHandler(async (req, res) => {
      const payload = feedbackSchema.parse(req.body);

      if (!FEEDBACK_PAGES.includes(payload.page)) {
        return res.status(400).json({ error: "Page inconnue." });
      }

      const feedback = await createFeedback(payload);

      res.status(201).json({ data: feedback, message: "Merci, votre retour a bien été envoyé." });
    })
  );

  router.get(
    "/admin/retours",
    asyncHandler(async (_req, res) => {
      const feedbacks = await listFeedbacks();
      res.json({ data: feedbacks });
    })
  );

  router.patch(
    "/admin/retours/:id",
    asyncHandler(async (req, res) => {
      const { status } = z.object({ status: z.string().min(1).max(40) }).parse(req.body);
      const feedback = await updateFeedbackStatus(req.params.id, status);

      res.json({ data: feedback, message: "Statut mis à jour" });
    })
  );

  router.delete(
    "/admin/retours/:id",
    asyncHandler(async (req, res) => {
      await deleteFeedback(req.params.id);
      res.json({ message: "Retour supprimé" });
    })
  );

  router.post(
    "/admin/uploads/article-image",
    handleArticleImageUpload,
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "Aucun fichier reçu." });
      }

      return res.status(201).json({ data: { url: `/uploads/articles/${req.file.filename}` } });
    })
  );

  router.post(
    "/admin/uploads/formation-image",
    handleFormationImageUpload,
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "Aucun fichier reçu." });
      }

      return res.status(201).json({ data: { url: `/uploads/formations/${req.file.filename}` } });
    })
  );

  router.get(
    "/admin/reviews",
    asyncHandler(async (_req, res) => {
      const reviews = await listReviews();
      res.json({ data: reviews });
    })
  );

  router.post(
    "/admin/reviews",
    asyncHandler(async (req, res) => {
      const payload = reviewSchema.parse(req.body);
      const review = await createReview(payload);
      res.status(201).json({ data: review, message: "Avis ajouté" });
    })
  );

  router.patch(
    "/admin/reviews/:id",
    asyncHandler(async (req, res) => {
      const payload = reviewSchema.parse(req.body);
      const review = await updateReview(req.params.id, payload);
      res.json({ data: review, message: "Avis mis à jour" });
    })
  );

  router.delete(
    "/admin/reviews/:id",
    asyncHandler(async (req, res) => {
      const review = await deleteReview(req.params.id);
      res.json({ data: review, message: "Avis supprimé" });
    })
  );

  router.get(
    "/admin/category-visuals",
    asyncHandler(async (_req, res) => {
      const visuals = await listCategoryVisuals();
      res.json({ data: visuals });
    })
  );

  router.put(
    "/admin/category-visuals",
    asyncHandler(async (req, res) => {
      const payload = categoryVisualSchema.parse(req.body);
      const visual = await saveCategoryVisual(payload);
      res.json({ data: visual, message: "Visuel enregistré" });
    })
  );

  router.post(
    "/admin/articles",
    asyncHandler(async (req, res) => {
      const payload = articleSchema.parse(req.body);
      const article = await createArticle(payload);
      res.status(201).json({ data: article, message: "Article créé" });
    })
  );

  router.patch(
    "/admin/articles/:slug",
    asyncHandler(async (req, res) => {
      const payload = articleSchema.omit({ slug: true }).parse(req.body);
      const article = await updateArticle(req.params.slug, payload);
      res.json({ data: article, message: "Article mis à jour" });
    })
  );

  router.delete(
    "/admin/articles/:slug",
    asyncHandler(async (req, res) => {
      const article = await deleteArticle(req.params.slug);
      res.json({ data: article, message: "Article supprimé" });
    })
  );

  router.post(
    "/admin/login",
    loginLimiter,
    asyncHandler(async (req, res) => {
      const payload = adminLoginSchema.parse(req.body);
      const existingAccounts = await countAdminUsers();

      if (existingAccounts === 0) {
        const bootstrapUser = process.env.ADMIN_USERNAME;
        const bootstrapPassword = process.env.ADMIN_PASSWORD;
        const bootstrapEmail = (bootstrapUser || "").includes("@") ? bootstrapUser : `${bootstrapUser}@oxideve.com`;

        if (
          bootstrapUser &&
          bootstrapPassword &&
          payload.password === bootstrapPassword &&
          payload.email.toLowerCase() === (bootstrapEmail || "").toLowerCase()
        ) {
          const created = await createAdminUser({
            email: bootstrapEmail,
            password: bootstrapPassword,
            name: "Administrateur",
          });
          setSessionCookie(res, created.id);
          return res.json({ data: created, message: "Connexion réussie" });
        }
      }

      const user = await verifyAdminCredentials(payload.email, payload.password);
      if (!user) {
        return res.status(401).json({ error: "Identifiants incorrects." });
      }

      setSessionCookie(res, user.id);
      return res.json({ data: user, message: "Connexion réussie" });
    })
  );

  router.post("/admin/logout", (_req, res) => {
    clearSessionCookie(res);
    res.json({ message: "Déconnexion réussie" });
  });

  router.get(
    "/admin/users",
    asyncHandler(async (_req, res) => {
      const users = await listAdminUsers();
      res.json({ data: users });
    })
  );

  router.post(
    "/admin/users",
    asyncHandler(async (req, res) => {
      const payload = adminUserCreateSchema.parse(req.body);
      const user = await createAdminUser(payload);
      res.status(201).json({ data: user, message: "Compte créé" });
    })
  );

  router.delete(
    "/admin/users/:id",
    asyncHandler(async (req, res) => {
      if (req.adminUserId === req.params.id) {
        return res.status(400).json({ error: "Impossible de supprimer votre propre compte pendant que vous êtes connecté." });
      }
      await deleteAdminUser(req.params.id);
      res.json({ message: "Compte supprimé" });
    })
  );

  return router;
}

module.exports = {
  createApiRouter,
};
