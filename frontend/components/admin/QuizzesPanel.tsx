"use client";

import { useEffect, useMemo, useState } from "react";
import { DataTable } from "@/components/admin/DataTable";
import { formatShortDateTimeFr } from "@/components/admin/formatters";
import type { Formation, QuizDefinition, QuizQuestion } from "../../../shared/types";

type QuizAttemptSummary = {
  id: string;
  quizSlug: string;
  bulletinInscriptionId: string | null;
  formationSlug?: string;
  sessionLabel?: string;
  learnerFullName: string;
  learnerEmail: string;
  companyName?: string;
  scoreOn20: number;
  correctCount: number | null;
  totalQuestions: number | null;
  createdAt: string;
};

const TYPE_LABELS: Record<string, string> = {
  single: "Choix unique",
  multiple: "Plusieurs réponses",
  text: "Réponse libre",
};

function isScored(question: QuizQuestion) {
  return question.type !== "text" && (question.options || []).some((option) => option.isCorrect);
}

/**
 * Ecran « Questionnaires » : les questionnaires de positionnement envoyés
 * automatiquement à chaque apprenant après son bulletin d'inscription, les
 * formations qui les utilisent, les réponses attendues (à faire valider par un
 * formateur) et les résultats reçus.
 */
export function QuizzesPanel({
  formations,
  onError,
}: {
  formations: Formation[];
  onError: (message: string) => void;
}) {
  const [quizzes, setQuizzes] = useState<QuizDefinition[]>([]);
  const [attempts, setAttempts] = useState<QuizAttemptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [attemptFilter, setAttemptFilter] = useState("");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const response = await fetch("/api/admin/quizzes");

      if (cancelled) return;

      if (!response.ok) {
        onError("Les questionnaires n'ont pas pu être chargés.");
        setLoading(false);
        return;
      }

      const payload = (await response.json()) as { data: QuizDefinition[]; attempts?: QuizAttemptSummary[] };
      setQuizzes(payload.data);
      setAttempts(payload.attempts || []);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formationTitles = useMemo(
    () => new Map(formations.map((formation) => [formation.slug, formation.title])),
    [formations],
  );

  const quizTitles = useMemo(() => new Map(quizzes.map((quiz) => [quiz.slug, quiz.title])), [quizzes]);

  const filteredAttempts = useMemo(
    () => (attemptFilter ? attempts.filter((attempt) => attempt.quizSlug === attemptFilter) : attempts),
    [attempts, attemptFilter],
  );

  if (loading) {
    return <p className="admin-empty-state">Chargement des questionnaires…</p>;
  }

  return (
    <div className="admin-editorial admin-quizzes">
      <div className="admin-editorial-head">
        <div>
          <h2>Questionnaires de positionnement</h2>
          <span>
            {quizzes.length} questionnaires · envoyés automatiquement à chaque apprenant après son bulletin d&apos;inscription
          </span>
        </div>
      </div>

      <div className="admin-quiz-list">
        {quizzes.map((quiz) => {
          const slugs = quiz.formationSlugs || [quiz.formationSlug];
          const scoredCount = quiz.questions.filter(isScored).length;
          const isOpen = openSlug === quiz.slug;
          const quizAttempts = attempts.filter((attempt) => attempt.quizSlug === quiz.slug).length;

          return (
            <article className="admin-quiz-card" key={quiz.slug}>
              <header className="admin-quiz-card-head">
                <div>
                  <h3>{quiz.title.replace(/^Questionnaire de positionnement\s*-\s*/i, "")}</h3>
                  <p className="admin-quiz-meta">
                    {quiz.questions.length} questions dont {scoredCount} notées
                    {quiz.selfRatingDomains.length ? ` · auto-positionnement sur ${quiz.selfRatingDomains.length} thèmes` : ""}
                    {` · ${quizAttempts} résultat${quizAttempts > 1 ? "s" : ""} reçu${quizAttempts > 1 ? "s" : ""}`}
                    {quiz.source ? ` · source : ${quiz.source}` : ""}
                  </p>
                </div>
                <div className="admin-quiz-actions">
                  <a className="admin-copy-button" href={`/auto-evaluation/${quiz.slug}`} rel="noreferrer" target="_blank">
                    Ouvrir le questionnaire
                  </a>
                  <button className="admin-copy-button" onClick={() => setOpenSlug(isOpen ? null : quiz.slug)} type="button">
                    {isOpen ? "Masquer les réponses" : "Réponses attendues"}
                  </button>
                </div>
              </header>

              <ul className="admin-quiz-formations">
                {slugs.map((slug) => (
                  <li key={slug}>{formationTitles.get(slug) || slug}</li>
                ))}
              </ul>

              {isOpen ? (
                <ol className="admin-quiz-questions">
                  {quiz.questions.map((question, index) => {
                    const type = question.type || "single";
                    const scored = isScored(question);
                    const previous = quiz.questions[index - 1];

                    return (
                      <li key={question.id}>
                        {!previous || previous.domain !== question.domain ? (
                          <p className="admin-quiz-domain">{question.domain}</p>
                        ) : null}
                        <div className="admin-quiz-question">
                          <p>
                            <strong>
                              {index + 1}. {question.question}
                            </strong>{" "}
                            <span className="admin-quiz-tag">{TYPE_LABELS[type]}</span>
                            {!scored ? <span className="admin-quiz-tag is-muted">Non notée</span> : null}
                          </p>
                          {question.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img alt={question.imageAlt || ""} className="admin-quiz-image" src={question.image} />
                          ) : null}
                          {type === "text" ? (
                            <p className="admin-quiz-expected">
                              {question.expected ? <>Réponse attendue : {question.expected}</> : "Réponse libre, lue par le formateur."}
                            </p>
                          ) : (
                            <ul className="admin-quiz-options">
                              {(question.options || []).map((option) => (
                                <li className={option.isCorrect ? "is-correct" : undefined} key={option.label}>
                                  {option.isCorrect ? "✓ " : ""}
                                  {option.label}
                                  {option.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img alt="" className="admin-quiz-option-image" src={option.image} />
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          )}
                          {question.note ? <p className="admin-quiz-expected">{question.note}</p> : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </article>
          );
        })}
      </div>

      <section className="admin-quiz-results">
        <div className="admin-quiz-results-head">
          <h3>Résultats reçus</h3>
          <select
            aria-label="Filtrer par questionnaire"
            className="ui-field"
            onChange={(event) => setAttemptFilter(event.target.value)}
            value={attemptFilter}
          >
            <option value="">Tous les questionnaires</option>
            {quizzes.map((quiz) => (
              <option key={quiz.slug} value={quiz.slug}>
                {quiz.title.replace(/^Questionnaire de positionnement\s*-\s*/i, "")}
              </option>
            ))}
          </select>
        </div>
        <DataTable
          columns={[
            {
              key: "createdAt",
              label: "Date",
              sortable: true,
              sortValue: (row) => row.createdAt,
              render: (row) => formatShortDateTimeFr(row.createdAt),
              width: "150px",
            },
            {
              key: "learner",
              label: "Apprenant",
              sortable: true,
              sortValue: (row) => row.learnerFullName,
              render: (row) => (
                <span className="admin-quiz-learner">
                  <strong>{row.learnerFullName}</strong>
                  <span>{row.companyName || row.learnerEmail}</span>
                </span>
              ),
            },
            {
              key: "session",
              label: "Formation / session",
              render: (row) =>
                row.sessionLabel ? (
                  <span className="admin-quiz-learner">
                    <strong>{formations.find((item) => item.slug === row.formationSlug)?.title || row.formationSlug}</strong>
                    <span>{row.sessionLabel}</span>
                  </span>
                ) : (
                  "Via le bulletin"
                ),
            },
            {
              key: "quiz",
              label: "Questionnaire",
              render: (row) => (quizTitles.get(row.quizSlug) || row.quizSlug).replace(/^Questionnaire de positionnement\s*-\s*/i, ""),
            },
            {
              key: "score",
              label: "Score",
              sortable: true,
              sortValue: (row) => row.scoreOn20,
              render: (row) => `${row.scoreOn20} / 20`,
              width: "100px",
            },
            {
              key: "pdf",
              label: "Détail",
              render: (row) => (
                <a className="admin-copy-button" href={`/api/admin/quiz-attempts/${row.id}/pdf`} rel="noreferrer" target="_blank">
                  PDF
                </a>
              ),
              width: "90px",
            },
          ]}
          emptyLabel="Aucun résultat pour le moment."
          getRowKey={(row) => row.id}
          pageSize={20}
          rows={filteredAttempts}
        />
      </section>
    </div>
  );
}
