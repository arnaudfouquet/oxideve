const { randomUUID } = require("crypto");
const quizzes = require("../../shared/quiz-data.json");
const { getPrismaClient } = require("./prismaClient");
const { getBulletinInscriptionById } = require("./bulletinInscriptionService");
const catalogFormations = require("../../shared/catalog-data.json").formations || [];

function exposedError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.expose = true;
  return error;
}

const inMemoryQuizAttempts = [];

function getQuizBySlug(slug) {
  return quizzes.find((quiz) => quiz.slug === slug);
}

/** Un questionnaire peut servir à plusieurs formations (ex. toutes les habilitations). */
function getQuizByFormationSlug(formationSlug) {
  return quizzes.find((quiz) => (quiz.formationSlugs || [quiz.formationSlug]).includes(formationSlug));
}

/** Réponse soumise ramenée à une liste de libellés (radio = 1, cases = n). */
function toAnswerList(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string" && item);
  return typeof value === "string" && value ? [value] : [];
}

function normalizeLearnerEmail(email) {
  return String(email || "").trim().toLowerCase();
}

/**
 * Un apprenant est identifié par son nom ET son email : le commanditaire peut
 * faire passer plusieurs salariés sur son poste avec sa propre adresse, donc
 * l'email seul ne distingue plus deux apprenants.
 */
function learnerKey(fullName, email) {
  const name = String(fullName || "").trim().toLowerCase().replace(/\s+/g, " ");
  return `${name}|${normalizeLearnerEmail(email)}`;
}

function normalizeQuizAttempt(attempt) {
  const rawAnswers = attempt.answers || {};

  return {
    id: attempt.id,
    bulletinInscriptionId: attempt.bulletinInscriptionId,
    quizSlug: attempt.quizSlug,
    learnerFullName: attempt.learnerFullName,
    learnerEmail: attempt.learnerEmail,
    companyName: attempt.companyName || "",
    formationSlug: attempt.formationSlug || "",
    formationTitle: catalogFormations.find((item) => item.slug === attempt.formationSlug)?.title || "",
    sessionLabel: attempt.sessionLabel || "",
    answers: rawAnswers.answers || rawAnswers,
    selfRatings: rawAnswers.selfRatings || {},
    scoreOn20: attempt.scoreOn20,
    createdAt:
      typeof attempt.createdAt === "string" ? attempt.createdAt : new Date(attempt.createdAt).toISOString(),
  };
}

/**
 * Calcule le score sur 20 et le détail par question.
 * payload.answers : { [questionId]: libellé | libellés[] | texte libre }.
 * Seules les questions ayant au moins une bonne réponse comptent dans le score :
 * les questions de profil (oui/non, parcours) et les réponses libres sont
 * conservées pour le formateur mais jamais notées.
 */
function scoreQuizAnswers(quiz, answers) {
  const details = quiz.questions.map((question) => {
    const type = question.type || "single";
    const raw = answers ? answers[question.id] : undefined;
    const base = { questionId: question.id, domain: question.domain, question: question.question, type };

    if (type === "text") {
      const value = typeof raw === "string" ? raw.trim() : "";
      return { ...base, scored: false, submittedLabel: value || null, correctLabel: null, isCorrect: false };
    }

    const submitted = toAnswerList(raw);
    const correct = (question.options || []).filter((option) => option.isCorrect).map((option) => option.label);
    const scored = correct.length > 0;
    const isCorrect =
      scored && submitted.length === correct.length && correct.every((label) => submitted.includes(label));

    return {
      ...base,
      scored,
      submittedLabel: submitted.length ? submitted.join(" ; ") : null,
      correctLabel: scored ? correct.join(" ; ") : null,
      isCorrect,
    };
  });

  const scoredDetails = details.filter((detail) => detail.scored);
  const correctCount = scoredDetails.filter((detail) => detail.isCorrect).length;
  const totalQuestions = scoredDetails.length;
  const scoreOn20 = totalQuestions > 0 ? Math.round(((correctCount / totalQuestions) * 20) * 100) / 100 : 0;

  return { details, scoreOn20, correctCount, totalQuestions };
}

async function submitQuizAttempt(payload) {
  const quiz = getQuizBySlug(payload.quizSlug);

  if (!quiz) {
    const error = new Error("Quiz not found");
    error.statusCode = 404;
    error.expose = true;
    throw error;
  }

  const { details, scoreOn20, correctCount, totalQuestions } = scoreQuizAnswers(quiz, payload.answers);
  const storedAnswers = { answers: payload.answers, selfRatings: payload.selfRatings || {} };

  const prisma = getPrismaClient();

  // Lien général du questionnaire (apprenant ajouté après le bulletin) : pas de
  // bulletin à rattacher, donc société, formation et session sont exigées.
  if (!payload.bulletinInscriptionId) {
    const formationSlugs = quiz.formationSlugs || [quiz.formationSlug];

    if (!payload.companyName?.trim() || !payload.sessionLabel?.trim() || !formationSlugs.includes(payload.formationSlug)) {
      throw exposedError("Merci d'indiquer votre entreprise, la formation et la session concernées.", 400);
    }

    const email = normalizeLearnerEmail(payload.learnerEmail);
    const key = learnerKey(payload.learnerFullName, email);
    const duplicate = prisma
      ? (await prisma.quizAttempt.findMany({ where: { quizSlug: payload.quizSlug, bulletinInscriptionId: null } })).some(
          (attempt) => learnerKey(attempt.learnerFullName, attempt.learnerEmail) === key,
        )
      : inMemoryQuizAttempts.some(
          (attempt) =>
            !attempt.bulletinInscriptionId &&
            attempt.quizSlug === payload.quizSlug &&
            learnerKey(attempt.learnerFullName, attempt.learnerEmail) === key,
        );

    if (duplicate) throw exposedError("Cette auto-évaluation a déjà été complétée.", 409);

    const data = {
      quizSlug: payload.quizSlug,
      learnerFullName: payload.learnerFullName,
      learnerEmail: payload.learnerEmail,
      companyName: payload.companyName.trim(),
      formationSlug: payload.formationSlug,
      sessionLabel: payload.sessionLabel.trim(),
      answers: storedAnswers,
      scoreOn20,
    };
    const created = prisma
      ? await prisma.quizAttempt.create({ data })
      : (() => {
          const attempt = { id: randomUUID(), ...data, bulletinInscriptionId: null, createdAt: new Date().toISOString() };
          inMemoryQuizAttempts.push(attempt);
          return attempt;
        })();

    return { attempt: normalizeQuizAttempt(created), details, correctCount, totalQuestions };
  }

  if (prisma) {
    // On vérifie que le bulletin existe pour éviter une violation de contrainte de clé étrangère silencieuse.
    const bulletin = await getBulletinInscriptionById(payload.bulletinInscriptionId);

    if (!bulletin) {
      const error = new Error("Bulletin d'inscription introuvable");
      error.statusCode = 404;
      error.expose = true;
      throw error;
    }

    const normalizedEmail = normalizeLearnerEmail(payload.learnerEmail);

    // Le résultat part par email : seule une adresse du bulletin est acceptée
    // (apprenants ou commanditaire, dont le salarié peut utiliser le poste),
    // sinon le formulaire servirait à écrire à n'importe qui.
    const learners = Array.isArray(bulletin.learners) ? bulletin.learners : [];
    const allowedEmails = [...learners.map((learner) => learner.email), bulletin.sponsorEmail].map(normalizeLearnerEmail);
    if (!allowedEmails.includes(normalizedEmail)) {
      const error = new Error("Cet email ne correspond à aucun apprenant de l'inscription.");
      error.statusCode = 403;
      error.expose = true;
      throw error;
    }

    const existingAttempts = await prisma.quizAttempt.findMany({
      where: { bulletinInscriptionId: payload.bulletinInscriptionId },
    });
    const alreadySubmitted = existingAttempts.some(
      (attempt) =>
        attempt.quizSlug === payload.quizSlug &&
        learnerKey(attempt.learnerFullName, attempt.learnerEmail) === learnerKey(payload.learnerFullName, payload.learnerEmail),
    );

    if (alreadySubmitted) {
      const error = new Error("Cette auto-évaluation a déjà été complétée.");
      error.statusCode = 409;
      error.expose = true;
      throw error;
    }

    const created = await prisma.quizAttempt.create({
      data: {
        bulletinInscriptionId: payload.bulletinInscriptionId,
        quizSlug: payload.quizSlug,
        learnerFullName: payload.learnerFullName,
        learnerEmail: payload.learnerEmail,
        companyName: payload.companyName || null,
        answers: storedAnswers,
        scoreOn20,
      },
    });

    return {
      attempt: normalizeQuizAttempt(created),
      details,
      correctCount,
      totalQuestions,
    };
  }

  const alreadySubmittedFallback = inMemoryQuizAttempts.some(
    (attempt) =>
      attempt.bulletinInscriptionId === payload.bulletinInscriptionId &&
      attempt.quizSlug === payload.quizSlug &&
      learnerKey(attempt.learnerFullName, attempt.learnerEmail) === learnerKey(payload.learnerFullName, payload.learnerEmail),
  );

  if (alreadySubmittedFallback) {
    const error = new Error("Cette auto-évaluation a déjà été complétée.");
    error.statusCode = 409;
    error.expose = true;
    throw error;
  }

  const fallbackAttempt = {
    id: randomUUID(),
    ...payload,
    answers: storedAnswers,
    scoreOn20,
    createdAt: new Date().toISOString(),
  };

  inMemoryQuizAttempts.push(fallbackAttempt);

  return {
    attempt: normalizeQuizAttempt(fallbackAttempt),
    details,
    correctCount,
    totalQuestions,
  };
}

/**
 * Enrichit une tentative normalisée avec le détail correct/incorrect par question,
 * recalculé à la volée à partir du quiz correspondant (pas de stockage du détail en base).
 * Si le quiz n'existe plus (quizSlug orphelin), `details` est renvoyé à null sans planter.
 */
function buildQuizAttemptDetail(attempt) {
  const quiz = getQuizBySlug(attempt.quizSlug);

  if (!quiz) {
    return { ...attempt, details: null, correctCount: null, totalQuestions: null };
  }

  const { details, correctCount, totalQuestions } = scoreQuizAnswers(quiz, attempt.answers);

  return { ...attempt, details, correctCount, totalQuestions };
}

async function getQuizAttemptById(id) {
  const prisma = getPrismaClient();

  const attempt = prisma
    ? await prisma.quizAttempt.findUnique({ where: { id } })
    : inMemoryQuizAttempts.find((item) => item.id === id);

  if (!attempt) return null;

  const normalized = normalizeQuizAttempt(attempt);
  const { details, correctCount, totalQuestions } = buildQuizAttemptDetail(normalized);

  return { attempt: normalized, details, correctCount, totalQuestions };
}

async function listQuizAttemptsByBulletinId(bulletinInscriptionId) {
  const prisma = getPrismaClient();

  if (prisma) {
    const attempts = await prisma.quizAttempt.findMany({
      where: { bulletinInscriptionId },
      orderBy: { createdAt: "desc" },
    });

    return attempts.map(normalizeQuizAttempt).map(buildQuizAttemptDetail);
  }

  return inMemoryQuizAttempts
    .filter((attempt) => attempt.bulletinInscriptionId === bulletinInscriptionId)
    .map(normalizeQuizAttempt)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map(buildQuizAttemptDetail);
}

async function listAllQuizAttempts() {
  const prisma = getPrismaClient();

  if (prisma) {
    const attempts = await prisma.quizAttempt.findMany({
      orderBy: { createdAt: "desc" },
    });

    return attempts.map(normalizeQuizAttempt).map(buildQuizAttemptDetail);
  }

  return [...inMemoryQuizAttempts]
    .map(normalizeQuizAttempt)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map(buildQuizAttemptDetail);
}

function toPublicQuiz(quiz) {
  if (!quiz) {
    return null;
  }

  return {
    slug: quiz.slug,
    formationSlug: quiz.formationSlug,
    formationSlugs: quiz.formationSlugs || [quiz.formationSlug],
    title: quiz.title,
    instructions: quiz.instructions || "",
    selfRatingDomains: quiz.selfRatingDomains || [],
    // Ne jamais exposer isCorrect ni la réponse attendue avant la soumission.
    questions: quiz.questions.map((question) => ({
      id: question.id,
      domain: question.domain,
      question: question.question,
      type: question.type || "single",
      optional: Boolean(question.optional),
      image: question.image || null,
      imageAlt: question.imageAlt || null,
      placeholder: question.placeholder || null,
      layout: question.layout || null,
      options: (question.options || []).map((option) => ({ label: option.label, image: option.image || null })),
    })),
  };
}

function getPublicQuizByFormationSlug(formationSlug) {
  return toPublicQuiz(getQuizByFormationSlug(formationSlug));
}

function getPublicQuizBySlug(slug) {
  return toPublicQuiz(getQuizBySlug(slug));
}

/** Version complète (bonnes réponses comprises) pour l'écran Questionnaires de l'admin. */
function listQuizzesForAdmin() {
  return quizzes;
}

module.exports = {
  listQuizzesForAdmin,
  getQuizBySlug,
  getQuizByFormationSlug,
  getPublicQuizByFormationSlug,
  getPublicQuizBySlug,
  submitQuizAttempt,
  listQuizAttemptsByBulletinId,
  listAllQuizAttempts,
  buildQuizAttemptDetail,
  getQuizAttemptById,
};
