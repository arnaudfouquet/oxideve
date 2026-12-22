/** Questions fréquentes : source unique pour les pages, le balisage FAQPage et llms-full.txt. */
export type FaqItem = { question: string; answer: string };

export const homeFaq: FaqItem[] = [
  {
    question: "À qui s'adressent les formations Oxideve ?",
    answer:
      "À tous les professionnels souhaitant développer leurs compétences : salariés, dirigeants, indépendants ou demandeurs d'emploi, quel que soit leur secteur d'activité.",
  },
  {
    question: "Où se déroulent les formations ?",
    answer:
      "Selon la formation choisie, nos sessions peuvent être organisées partout en France, dans les agences de nos partenaires, directement dans votre entreprise ou à distance.",
  },
  {
    question: "Proposez-vous des formations à distance ?",
    answer:
      "Oui, certaines formations sont disponibles en visio. Les modalités disponibles sont précisées sur chaque fiche de formation.",
  },
  {
    question: "Est-il possible de faire financer sa formation ?",
    answer:
      "Oui, nos formations sont éligibles à différents dispositifs : OPCO, employeur, CPF, France Travail ou financement personnel. Notre équipe vous accompagne dans vos démarches.",
  },
  {
    question: "Les formations sont-elles accessibles aux personnes en situation de handicap ?",
    answer:
      "Oui, nous mettons tout en œuvre pour adapter nos formations. Contactez notre référent handicap pour étudier ensemble les aménagements possibles.",
  },
];

export const financementFaq: FaqItem[] = [
  {
    question: "Toutes les formations Oxideve peuvent-elles être financées ?",
    answer:
      "Toutes nos formations font l'objet d'une prise en charge. Les modalités varient selon le dispositif et la formation : contactez-nous pour vérifier votre situation.",
  },
  {
    question: "Quelles formations sont éligibles au CPF ?",
    answer:
      "Actuellement, l'attestation à la manipulation des fluides est éligible au CPF.",
  },
  {
    question: "Combien de temps faut-il prévoir pour obtenir un financement ?",
    answer:
      "La plupart des OPCO apprécient d'avoir un délai d'1 mois pour le dépôt de demande de prise en charge financière.",
  },
  {
    question: "Oxideve peut-il effectuer les démarches à ma place ?",
    answer:
      "Nous vous transmettons tous les documents nécessaires (programme, devis, convention) et vous guidons, mais la demande doit être déposée par vous ou votre employeur.",
  },
  {
    question: "Que se passe-t-il si mon financement est refusé ?",
    answer:
      "Vous pouvez étudier un autre dispositif, un financement complémentaire ou un autofinancement. Notre équipe vous aide à trouver une solution.",
  },
];
