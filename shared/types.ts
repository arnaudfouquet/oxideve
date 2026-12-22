export type ProgrammeSequence = {
  title: string;
  points: string[];
};

export type ProgrammeDay = {
  title: string;
  sequences: ProgrammeSequence[];
};

export type FaqEntry = {
  question: string;
  answer: string;
};

export type RgeBadge = {
  label: string;
  imageUrl: string;
};

/**
 * Logo d'un organisme associe a la formation (Feebat, etc.). Distinct du badge
 * RGE, qui atteste la qualification : une formation peut porter les deux.
 */
export type PartnerLogo = {
  label: string;
  imageUrl: string;
};

export type FormationStats = {
  participantsLastYear?: number;
  successCount?: number;
};

export type RelatedFormationLink = {
  label: string;
  slug: string;
};

export type Formation = {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  category: string;
  duration: string;
  durationDetails: string;
  location: string;
  audience: string;
  summary: string;
  description: string;
  benefits: string[];
  objectives: string[];
  prerequisites: string[];
  modalities: string[];
  /** Programme structuré (jour → séquences → points). */
  programme: ProgrammeDay[];
  certification: string;
  price: string;
  priceDetails: string;
  successRate: string;
  handicapPolicy: string;
  /** Mention de niveau affichée en italique après le titre (ex. "Niveau 1"). */
  levelLabel?: string | null;
  /** Sous-famille au sein de la catégorie (ex. "Électricité" pour la sécurité). */
  subCategory?: string | null;
  /** Titre et description optimisés pour les moteurs de recherche. */
  seoTitle?: string;
  seoDescription?: string;
  /** Affiche le badge "Finançable CPF" sur les cartes et la page détail. */
  cpfEligible?: boolean;
  /** Photo de bannière propre à la formation, sinon celle de la sous-catégorie. */
  bannerImage?: string | null;
  /** Cadrage de la bannière de la page formation, au format CSS `object-position`. */
  bannerPosition?: string | null;
  /** Cadrage de la photo dans la tuile du catalogue, au format CSS `object-position`. */
  tilePosition?: string | null;
  /** false = brouillon, masqué du site public. Absent = publiée. */
  published?: boolean;
  videoUrl?: string | null;
  rgeBadge?: RgeBadge | null;
  partnerLogos?: PartnerLogo[] | null;
  priceMemberLabel?: string | null;
  priceMember?: string | null;
  memberProgram?: { name: string; description: string; logoUrl?: string } | null;
  faq?: FaqEntry[];
  stats?: FormationStats | null;
  /** Dernière modification en base (absente du fichier catalogue). */
  updatedAt?: string;
  gallery?: string[];
  relatedSlugs?: RelatedFormationLink[];
};

export type Session = {
  id: string;
  formationSlug: string;
  city: string;
  startDate: string;
  endDate: string;
  mode: string;
};

export type Registration = {
  id: string;
  companyId?: string | null;
  company: string;
  contactName: string;
  email: string;
  phone: string;
  formationSlug: string;
  sessionId: string | null;
  message?: string | null;
  status: string;
  origin: string;
  bulletinInscriptionId: string | null;
  createdAt: string;
  source?: string;
};

export type RegistrationNote = {
  id: string;
  registrationId: string;
  authorName: string;
  text: string;
  createdAt: string;
};

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  lastLoginAt: string | null;
};

export type LearnerInput = {
  fullName: string;
  email: string;
  role?: string;
  phone?: string;
  birthDate?: string;
  hasDisability: boolean;
  disabilityDetails?: string;
};

export type BulletinInscriptionInput = {
  formationSlug: string;
  sessionId?: string;
  sessionDates?: string;
  sessionLocation?: string;
  source?: string;
  distributorName?: string;
  companyName: string;
  siret?: string;
  apeCode?: string;
  companyAddress?: string;
  sponsorFullName: string;
  sponsorRole?: string;
  sponsorEmail: string;
  sponsorPhone: string;
  learners: LearnerInput[];
};

export type BulletinInscription = BulletinInscriptionInput & {
  id: string;
  status: string;
  confirmationEmailSentAt?: string | null;
  createdAt: string;
};

export type QuizAnswerOption = {
  label: string;
  isCorrect: boolean;
  /** Schéma affiché à la place (ou en plus) du libellé. */
  image?: string;
};

/**
 * single : une seule réponse (boutons radio) ;
 * multiple : plusieurs réponses (cases à cocher), juste si toutes les bonnes et seulement elles ;
 * text : réponse libre, jamais notée (lue par le formateur).
 * Une question sans bonne réponse (profil, oui/non) n'entre pas dans le score.
 */
export type QuizQuestionType = "single" | "multiple" | "text";

export type QuizQuestion = {
  id: string;
  domain: string;
  question: string;
  type?: QuizQuestionType;
  options?: QuizAnswerOption[];
  optional?: boolean;
  image?: string;
  imageAlt?: string;
  placeholder?: string;
  /** Oui / Non sur une ligne. */
  layout?: "inline";
  /** Réponse attendue d'une question libre : visible des seuls formateurs. */
  expected?: string;
  note?: string;
};

export type QuizSelfRatingDomain = {
  id: string;
  label: string;
};

export type QuizDefinition = {
  slug: string;
  /** Première formation concernée (compatibilité). */
  formationSlug: string;
  /** Toutes les formations qui utilisent ce questionnaire. */
  formationSlugs?: string[];
  title: string;
  /** Logos à afficher sur le questionnaire et son PDF (Qualit'EnR + qualification 2027). */
  logos?: { label: string; imageUrl: string }[];
  /** Document source fourni par OXIDEVE. */
  source?: string;
  instructions?: string;
  selfRatingDomains: QuizSelfRatingDomain[];
  questions: QuizQuestion[];
};

export type QuizAttemptInput = {
  bulletinInscriptionId: string;
  quizSlug: string;
  learnerFullName: string;
  learnerEmail: string;
  companyName?: string;
  answers: Record<string, string | string[]>;
};

export type QuizAttemptDetail = {
  questionId: string;
  domain: string;
  question: string;
  type?: QuizQuestionType;
  /** false pour les questions de profil et les réponses libres. */
  scored?: boolean;
  submittedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
};

export type QuizAttempt = QuizAttemptInput & {
  id: string;
  scoreOn20: number;
  createdAt: string;
  /** Détail correct/incorrect par question, recalculé côté serveur. `null` si le quiz n'existe plus. */
  details?: QuizAttemptDetail[] | null;
  correctCount?: number | null;
  totalQuestions?: number | null;
};

export type BulletinInscriptionWithAttempts = BulletinInscription & {
  quizAttempts: QuizAttempt[];
};

export type Company = {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  status: string;
  source: string;
  priority: string;
  owner?: string;
  notes: string;
  nextFollowUpAt?: string;
  lastContactAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type CrmTask = {
  id: string;
  companyId: string;
  title: string;
  description?: string;
  status: string;
  dueDate?: string;
  owner?: string;
  createdAt: string;
  updatedAt: string;
};

export type CrmInteraction = {
  id: string;
  companyId: string;
  type: string;
  channel?: string;
  summary: string;
  owner?: string;
  occurredAt: string;
  createdAt: string;
};

export type Article = {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  /** Paragraphes bruts : conservés pour les articles créés avant l'éditeur. */
  body: string[];
  /** Contenu riche filtré, prioritaire sur `body` quand il est renseigné. */
  bodyHtml?: string;
  readingTime: string;
  publishedAt: string;
  featuredFormationSlug?: string;
  coverImageUrl?: string;
  /** Faux = brouillon, invisible des visiteurs. */
  published?: boolean;
  /** Faux = noindex et exclusion du sitemap. */
  indexable?: boolean;
  /** Vides : le titre et l'accroche de l'article sont utilisés. */
  seoTitle?: string;
  seoDescription?: string;
};

export type ParticipantQuizSummary = {
  id: string;
  scoreOn20: number;
  createdAt: string;
};

export type Participant = {
  id: string;
  fullName: string;
  email: string;
  company: string;
  companyId: string | null;
  phone: string;
  formationSlug: string;
  sessionId: string | null;
  firstContactAt: string;
  status: string;
  origin: string;
  registrationId: string | null;
  bulletinInscriptionId: string | null;
  message: string | null;
  hasQuiz: boolean;
  quizAttempt: ParticipantQuizSummary | null;
};

export type CatalogData = {
  formations: Formation[];
  sessions: Session[];
  articles?: Article[];
};

/** Avis client affiche sur la page d accueil. */
export type Review = {
  id: string;
  author: string;
  rating: number;
  quote: string;
  source: string;
  city?: string;
  period?: string;
  published?: boolean;
  position?: number;
};
