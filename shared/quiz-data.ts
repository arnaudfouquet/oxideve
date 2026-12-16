import quizData from "./quiz-data.json";
import type { QuizDefinition } from "./types";

/**
 * Contenu repris mot pour mot des questionnaires de positionnement PDF fournis
 * par OXIDEVE (versions 2026, voir le champ `source`). Les PDF sont des
 * formulaires vierges : les bonnes réponses ont été déterminées à partir de la
 * réglementation (NF C 15-100, F-Gaz, etc.) et sont à faire valider par un
 * formateur (écran Questionnaires de l'admin).
 *
 * Les données vivent dans quiz-data.json (même pattern que shared/catalog-data.json)
 * afin que le backend (CommonJS/.js) puisse les charger avec un simple `require`,
 * tout en gardant ce module .ts comme point d'entrée typé côté frontend.
 */
export const quizzes: QuizDefinition[] = quizData as QuizDefinition[];

export function getQuizBySlug(slug: string): QuizDefinition | undefined {
  return quizzes.find((quiz) => quiz.slug === slug);
}

export function getQuizByFormationSlug(formationSlug: string): QuizDefinition | undefined {
  return quizzes.find((quiz) => (quiz.formationSlugs || [quiz.formationSlug]).includes(formationSlug));
}
