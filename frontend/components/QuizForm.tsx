"use client";

import { FormEvent, useEffect, useState } from "react";
import { Text } from "@/components/ui";
import { formatDateRange } from "@/lib/dates";
import { FormPrivacyNote } from "@/components/FormPrivacyNote";

type PublicQuizOption = {
  label: string;
  image?: string | null;
};

type PublicQuizQuestion = {
  id: string;
  domain: string;
  question: string;
  type?: "single" | "multiple" | "text";
  optional?: boolean;
  image?: string | null;
  imageAlt?: string | null;
  placeholder?: string | null;
  layout?: "inline" | null;
  options: PublicQuizOption[];
};

type OpenFormation = { slug: string; title: string };
type OpenSession = { id: string; formationSlug: string; city: string; startDate: string; endDate: string };

type PublicQuiz = {
  slug: string;
  formationSlug: string;
  formationSlugs?: string[];
  title: string;
  instructions?: string;
  selfRatingDomains: { id: string; label: string }[];
  questions: PublicQuizQuestion[];
};

type QuizAttemptDetail = {
  questionId: string;
  domain: string;
  question: string;
  scored?: boolean;
  submittedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
};

type QuizAttemptResult = {
  scoreOn20: number;
  correctCount: number;
  totalQuestions: number;
  details: QuizAttemptDetail[];
};

const SELF_RATING_LEVELS = ["Jamais vu", "Vu les bases", "Utilisé parfois", "Maîtrisé"];

type Props = {
  quizSlug: string;
  bulletinInscriptionId?: string;
  defaultLearnerFullName?: string;
  defaultLearnerEmail?: string;
  defaultCompanyName?: string;
};

export function QuizForm({
  quizSlug,
  bulletinInscriptionId = "",
  defaultLearnerFullName = "",
  defaultLearnerEmail = "",
  defaultCompanyName = "",
}: Props) {
  const [quiz, setQuiz] = useState<PublicQuiz | null>(null);
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [formRenderedAt] = useState(() => Date.now());
  const isLearnerFullNameLocked = Boolean(defaultLearnerFullName);
  const isCompanyNameLocked = Boolean(defaultCompanyName);
  // Lien général (sans bulletin) : l'apprenant précise société, formation et session.
  const isOpenLink = !bulletinInscriptionId;
  const [openFormations, setOpenFormations] = useState<OpenFormation[]>([]);
  const [openSessions, setOpenSessions] = useState<OpenSession[]>([]);
  const [chosenFormation, setChosenFormation] = useState("");

  useEffect(() => {
    if (!isOpenLink) return;
    let cancelled = false;

    Promise.all([
      fetch("/api/formations").then((response) => response.json()),
      fetch("/api/sessions").then((response) => response.json()),
    ])
      .then(([formations, sessions]) => {
        if (cancelled) return;
        setOpenFormations((formations?.data || []) as OpenFormation[]);
        setOpenSessions((sessions?.data || []) as OpenSession[]);
      })
      .catch(() => {
        /* la liste restera vide : l'apprenant ne pourra pas choisir de formation */
      });

    return () => {
      cancelled = true;
    };
  }, [isOpenLink]);

  const quizFormations = openFormations.filter((formation) =>
    (quiz?.formationSlugs || (quiz ? [quiz.formationSlug] : [])).includes(formation.slug),
  );
  const todayIso = new Date().toISOString().slice(0, 10);
  const formationSessions = openSessions
    .filter((session) => session.formationSlug === chosenFormation && session.endDate.slice(0, 10) >= todayIso)
    .sort((left, right) => left.startDate.localeCompare(right.startDate));

  useEffect(() => {
    let cancelled = false;

    async function loadQuiz() {
      const response = await fetch(`/api/quiz-by-slug/${quizSlug}`);

      if (!response.ok) {
        if (!cancelled) {
          setLoadError("Cette auto-évaluation est introuvable.");
        }
        return;
      }

      const data = (await response.json()) as { data: PublicQuiz };

      if (!cancelled) {
        setQuiz(data.data);
      }
    }

    loadQuiz().catch(() => {
      if (!cancelled) {
        setLoadError("Impossible de charger l'auto-évaluation pour le moment.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [quizSlug]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!quiz) {
      return;
    }

    setStatus("loading");
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const learnerFullName = String(formData.get("learnerFullName") || "");
    const learnerEmail = String(formData.get("learnerEmail") || "");
    const companyName = String(formData.get("companyName") || "");
    const website = String(formData.get("website") || "");
    const formationSlug = String(formData.get("formationSlug") || "");
    const sessionLabel = String(formData.get("sessionLabel") || "");

    const answers: Record<string, string | string[]> = {};
    for (const question of quiz.questions) {
      const name = `question-${question.id}`;

      if (question.type === "multiple") {
        const values = formData.getAll(name).filter((value): value is string => typeof value === "string");
        // Les cases à cocher n'ont pas d'attribut required natif pour un groupe.
        if (!values.length && !question.optional) {
          setStatus("error");
          setMessage(`Merci de cocher au moins une réponse à la question « ${question.question} ».`);
          document.getElementById(`quiz-question-${question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
        if (values.length) answers[question.id] = values;
        continue;
      }

      const value = formData.get(name);
      if (typeof value === "string" && value.trim()) {
        answers[question.id] = value.trim();
      }
    }

    const selfRatings: Record<string, string> = {};
    for (const domain of quiz.selfRatingDomains) {
      const value = formData.get(`self-rating-${domain.id}`);
      if (typeof value === "string") {
        selfRatings[domain.id] = value;
      }
    }

    const payload = {
      ...(bulletinInscriptionId ? { bulletinInscriptionId } : { formationSlug, sessionLabel }),
      quizSlug: quiz.slug,
      learnerFullName,
      learnerEmail,
      companyName,
      answers,
      selfRatings,
      website,
      formRenderedAt,
    };

    const response = await fetch("/api/quiz-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setStatus("error");
      if (response.status === 409) {
        setMessage(
          "Vous avez déjà complété cette auto-évaluation. Si vous pensez qu'il s'agit d'une erreur, contactez Oxideve.",
        );
      } else {
        setMessage(data?.error || "Impossible d'envoyer votre auto-évaluation pour le moment.");
      }
      return;
    }

    const data = (await response.json()) as { data: QuizAttemptResult };
    setResult(data.data);
    setStatus("success");
  }

  if (loadError) {
    return <p className="form-status error">{loadError}</p>;
  }

  if (!quiz) {
    return <Text tone="muted">Chargement de l&apos;auto-évaluation...</Text>;
  }

  if (status === "success" && result) {
    const scoreRatio = Math.max(0, Math.min(1, result.scoreOn20 / 20));
    const scoreOnTen = Math.round((result.scoreOn20 / 2) * 10) / 10;

    return (
      <div className="quiz-result">
        <div className="quiz-score-card">
          <div
            className="quiz-score-ring"
            style={{ "--quiz-score-ratio": scoreRatio } as React.CSSProperties}
          >
            <span className="quiz-score-value">{result.scoreOn20}</span>
            <span className="quiz-score-max">/ 20</span>
          </div>
          <div>
            <h2 className="bulletin-form-block-title">
              <span>✓</span> Auto-évaluation complétée
            </h2>
            <p>
              {result.correctCount} bonne(s) réponse(s) sur {result.totalQuestions} question(s) notée(s).
            </p>
          </div>
        </div>
        <div className="quiz-result-list">
          {result.details.filter((detail) => detail.scored !== false).map((detail) => (
            <div key={detail.questionId} className={`quiz-result-item ${detail.isCorrect ? "is-correct" : "is-incorrect"}`}>
              <p className="quiz-result-question">{detail.question}</p>
              <Text size="sm" tone="muted">
                Votre réponse : <strong>{detail.submittedLabel || "Non répondu"}</strong>
              </Text>
              {!detail.isCorrect ? (
                <Text size="sm" tone="muted">
                  Bonne réponse : <strong>{detail.correctLabel}</strong>
                </Text>
              ) : null}
            </div>
          ))}
        </div>

        <div className="quiz-advice">
          <p className="quiz-advice-score">
            Vous avez obtenu le score de <strong>{scoreOnTen} / 10</strong>.
          </p>
          <p className="quiz-advice-intro">Si vous avez obtenu un score :</p>
          <ul className="quiz-advice-list">
            <li className={scoreOnTen < 5 ? "is-active" : ""}>
              <strong>Inférieur à 5/10</strong> : Niveau de connaissance trop juste, nous vous conseillons de demander l&apos;envoi
              du référentiel à <a href="mailto:contact@oxideve.com">contact@oxideve.com</a> afin que vous puissiez débuter les
              révisions
            </li>
            <li className={scoreOnTen >= 5 ? "is-active" : ""}>
              <strong>Supérieur à 5/10</strong> : Niveau de prérequis correct, nous vous souhaitons une bonne formation
            </li>
          </ul>
        </div>
      </div>
    );
  }

  const totalSteps = quiz.questions.length;
  const hasSelfRating = quiz.selfRatingDomains.length > 0;
  const questionsStep = hasSelfRating ? 3 : 2;

  return (
    <form className="contact-form quiz-form" onSubmit={handleSubmit}>
      <input
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="form-honeypot"
      />
      <section className="bulletin-form-block">
        <h2 className="bulletin-form-block-title">
          <span>1</span> Qui êtes-vous ?
        </h2>
        <div className="form-grid">
          <label>
            Prénom et nom
            <input
              className={isLearnerFullNameLocked ? "ui-field ui-field-locked" : "ui-field"}
              name="learnerFullName"
              type="text"
              required
              placeholder="Prénom Nom"
              {...(isLearnerFullNameLocked
                ? { value: defaultLearnerFullName, readOnly: true }
                : { defaultValue: "" })}
            />
          </label>
          <label>
            Email
            <input
              className="ui-field"
              name="learnerEmail"
              type="email"
              required
              placeholder="vous@entreprise.fr"
              defaultValue={defaultLearnerEmail}
            />
            {bulletinInscriptionId ? (
              <span className="quiz-field-hint">
                Le résultat est envoyé à cette adresse. Si vous passez le test sur le poste de la personne qui a inscrit
                le groupe, vous pouvez indiquer son adresse.
              </span>
            ) : null}
          </label>
          <label>
            Entreprise
            <input
              className={isCompanyNameLocked ? "ui-field ui-field-locked" : "ui-field"}
              name="companyName"
              type="text"
              required={isOpenLink}
              placeholder="Nom de l'entreprise"
              {...(isCompanyNameLocked ? { value: defaultCompanyName, readOnly: true } : { defaultValue: "" })}
            />
          </label>
          {isOpenLink ? (
            <>
              <label>
                Formation suivie
                <select
                  className="ui-field"
                  name="formationSlug"
                  onChange={(event) => setChosenFormation(event.target.value)}
                  required
                  value={chosenFormation}
                >
                  <option value="">Choisir la formation</option>
                  {quizFormations.map((formation) => (
                    <option key={formation.slug} value={formation.slug}>
                      {formation.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date de la formation
                <select className="ui-field" disabled={!chosenFormation} name="sessionLabel" required>
                  <option value="">{chosenFormation ? "Choisir la session" : "Choisissez d'abord la formation"}</option>
                  {formationSessions.map((session) => (
                    <option key={session.id} value={`${session.city} - ${formatDateRange(session.startDate, session.endDate)}`}>
                      {session.city} - {formatDateRange(session.startDate, session.endDate)}
                    </option>
                  ))}
                  {chosenFormation ? <option value="Autre date / à confirmer">Autre date / à confirmer</option> : null}
                </select>
              </label>
            </>
          ) : null}
        </div>
      </section>

      {hasSelfRating ? (
        <section className="bulletin-form-block">
          <h2 className="bulletin-form-block-title">
            <span>2</span> Situez vos connaissances
          </h2>
          <div className="quiz-self-rating-grid">
            {quiz.selfRatingDomains.map((domain) => (
              <fieldset className="quiz-self-rating-item" key={domain.id}>
                <legend>{domain.label}</legend>
                <div className="quiz-self-rating-options">
                  {SELF_RATING_LEVELS.map((level) => (
                    <label className="quiz-radio-option" key={level}>
                      <input name={`self-rating-${domain.id}`} type="radio" value={level} />
                      {level}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      ) : null}

      <section className="bulletin-form-block">
        <h2 className="bulletin-form-block-title">
          <span>{questionsStep}</span> Répondez au questionnaire
        </h2>
        {quiz.instructions ? <p className="quiz-instructions">{quiz.instructions}</p> : null}
        <div className="quiz-question-list">
          {quiz.questions.map((question, index) => {
            const type = question.type || "single";
            const name = `question-${question.id}`;
            const previous = quiz.questions[index - 1];
            const showDomain = !previous || previous.domain !== question.domain;
            const hasOptionImages = question.options.some((option) => option.image);
            const manyOptions = type === "multiple" && question.options.length > 8;
            // Réponses longues : une par ligne plutôt qu'en pastilles alignées à droite.
            const longOptions = !hasOptionImages && question.options.some((option) => option.label.length > 60);
            const stacked = Boolean(question.image) || type === "text" || hasOptionImages || manyOptions || longOptions;

            return (
              <div key={question.id}>
                {showDomain ? <h3 className="quiz-domain-title">{question.domain}</h3> : null}
                <fieldset
                  className={`quiz-question${question.layout === "inline" ? " quiz-question-inline" : ""}${stacked ? " quiz-question-stacked" : ""}`}
                  id={`quiz-question-${question.id}`}
                >
                  <legend>
                    <span className="quiz-question-number">
                      {index + 1}/{totalSteps}
                    </span>
                    {question.optional ? <span className="quiz-question-optional">Facultatif</span> : null}
                  </legend>
                  <div className="quiz-question-body">
                    <p className="quiz-question-text">
                      {question.question}
                      {type === "multiple" ? <span className="quiz-question-hint"> Plusieurs réponses possibles.</span> : null}
                    </p>
                    {question.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img alt={question.imageAlt || ""} className="quiz-question-image" src={question.image} />
                    ) : null}

                    {type === "text" ? (
                      <input
                        className="ui-field"
                        maxLength={2000}
                        name={name}
                        placeholder={question.placeholder || "Votre réponse"}
                        required={!question.optional}
                        type="text"
                      />
                    ) : (
                      <div
                        className={`quiz-question-options${hasOptionImages ? " quiz-question-options-images" : ""}${manyOptions ? " quiz-question-options-grid" : ""}${longOptions ? " quiz-question-options-list" : ""}`}
                      >
                        {question.options.map((option) => (
                          <label className={`quiz-radio-option${option.image ? " quiz-image-option" : ""}`} key={option.label}>
                            <input
                              name={name}
                              required={type === "single" && !question.optional}
                              type={type === "multiple" ? "checkbox" : "radio"}
                              value={option.label}
                            />
                            {option.image ? (
                              <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img alt={option.label} src={option.image} />
                                <span>{option.label}</span>
                              </>
                            ) : (
                              option.label
                            )}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </fieldset>
              </div>
            );
          })}
        </div>
      </section>

      <FormPrivacyNote purpose="calculer et vous transmettre votre résultat d'auto-évaluation" />
      <button className="ui-button ui-button-primary" type="submit" disabled={status === "loading"}>
        {status === "loading" ? "Envoi..." : "Valider mon auto-évaluation"}
      </button>
      {message && status === "error" ? <p className="form-status error">{message}</p> : null}
    </form>
  );
}
