const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const { createBrevoTransport } = require("./brevoTransport");

const LOGO_PATH = path.join(__dirname, "..", "assets", "oxideve-logo.png");
const LOGO_CID = "oxideve-logo";
const hasLogo = fs.existsSync(LOGO_PATH);

function logoAttachment() {
  return hasLogo ? [{ filename: "oxideve-logo.png", path: LOGO_PATH, cid: LOGO_CID }] : [];
}

let transporterSingleton = null;
let warnedMissingConfig = false;

function isSmtpConfigured() {
  return Boolean(process.env.BREVO_API_KEY || process.env.SMTP_HOST);
}

function getTransporter() {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (transporterSingleton) {
    return transporterSingleton;
  }

  // L'API HTTPS prime sur le SMTP : les ports SMTP sont bloques sur certains
  // reseaux d'entreprise, le port 443 passe partout.
  if (process.env.BREVO_API_KEY) {
    transporterSingleton = createBrevoTransport(process.env.BREVO_API_KEY);
    return transporterSingleton;
  }

  transporterSingleton = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number.parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
  });

  return transporterSingleton;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

function buildEmailLogoHeader() {
  return `
    <div style="text-align: left; margin-bottom: 16px;">
      <img src="cid:${LOGO_CID}" alt="Oxideve" height="48" style="height: 48px;" />
    </div>
  `;
}

function buildEmailHtml({ bulletin, formation, session, quizLinks = [] }) {
  const formationTitle = formation?.title || bulletin.formationSlug;
  const sessionSummary =
    bulletin.sessionDates || (session ? `${formatDate(session.startDate)} - ${formatDate(session.endDate)}` : null);
  const isPlural = quizLinks.length > 1;

  const quizButtons = quizLinks
    .map(
      (link) => `
            <p>
              <a href="${link.url}" style="display: inline-block; background: #09cf65; color: #ffffff; padding: 12px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">
                Auto-évaluation de ${link.learnerFullName} →
              </a>
            </p>`,
    )
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Confirmation de votre demande d'inscription</h2>
      <p>Bonjour,</p>
      <p>
        Nous avons bien reçu la demande d'inscription à la formation
        <strong>${formationTitle}</strong>${sessionSummary ? ` (session du ${sessionSummary})` : ""}.
      </p>
      <p>Vous trouverez le récapitulatif complet de votre bulletin d'inscription en pièce jointe (PDF).</p>
      <p>Notre équipe vous recontactera prochainement pour finaliser l'organisation de cette formation.</p>
      ${
        quizLinks.length
          ? `<p style="margin-top: 24px;">
              Prochaine étape : ${isPlural ? "chaque apprenant peut dès à présent réaliser son" : "l'apprenant peut dès à présent réaliser son"}
              <strong>auto-évaluation</strong> en amont de la formation.
            </p>
            <p style="color: #09cf65; font-weight: bold;">
              ${
                isPlural
                  ? "Ces auto-évaluations sont obligatoires pour finaliser le dossier d'inscription. Merci de les compléter dans les meilleurs délais."
                  : "Cette auto-évaluation est obligatoire pour finaliser le dossier d'inscription. Merci de la compléter dans les meilleurs délais."
              }
            </p>
            ${quizButtons}`
          : ""
      }
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">Oxideve - Organisme de formation professionnelle</p>
    </div>
  `;
}

/**
 * Envoie l'email de confirmation de bulletin d'inscription au sponsor et à l'apprenant
 * (dédupliqués si même adresse), avec le PDF récapitulatif en pièce jointe.
 * Si SMTP_HOST n'est pas configuré, la fonction logge un avertissement et ne fait rien
 * (mode dégradé) plutôt que de faire planter le flux d'inscription.
 */
async function sendBulletinConfirmationEmail({ bulletin, formation, session, pdfBuffer, quizLinks = [] }) {
  const transporter = getTransporter();

  if (!transporter) {
    if (!warnedMissingConfig) {
      console.warn(
        "[mailService] SMTP_HOST non configuré : envoi d'email désactivé (mode dégradé). Le bulletin reste enregistré en base.",
      );
      warnedMissingConfig = true;
    }

    return { sent: false, reason: "smtp_not_configured" };
  }

  // Le schéma BulletinInscription ne porte qu'un seul email de contact direct (sponsorEmail) ;
  // learnerEmail n'existe que dans un contexte quiz (QuizAttempt). On déduplique tout de même
  // au cas où un learnerEmail serait fourni explicitement (ex: apprenant = commanditaire).
  const uniqueRecipients = Array.from(new Set([bulletin.sponsorEmail, bulletin.learnerEmail].filter(Boolean)));

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const html = buildEmailHtml({ bulletin, formation, session, quizLinks });

  try {
    await transporter.sendMail({
      from,
      to: uniqueRecipients,
      subject: `Confirmation de votre inscription - ${formation?.title || bulletin.formationSlug}`,
      html,
      attachments: [
        ...logoAttachment(),
        {
          filename: "bulletin-inscription.pdf",
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de l'email de confirmation", error);
    return { sent: false, reason: "send_error" };
  }
}

function buildQuizResultHtml({ quizTitle, attempt }) {
  return `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Résultat de votre auto-évaluation</h2>
      <p>Bonjour,</p>
      <p>
        Voici le résultat de votre auto-évaluation <strong>${quizTitle}</strong> :
        <strong>${attempt.scoreOn20} / 20</strong>.
      </p>
      <p>Vous trouverez le détail complet de vos réponses en pièce jointe (PDF).</p>
      <p>Cette auto-évaluation n'est pas notée pour votre dossier : elle sert uniquement à adapter l'accompagnement pédagogique.</p>
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">Oxideve - Organisme de formation professionnelle</p>
    </div>
  `;
}

/**
 * Envoie le résultat d'une auto-évaluation (score + détail) au candidat par email,
 * avec le PDF récapitulatif en pièce jointe. Mode dégradé identique à
 * sendBulletinConfirmationEmail si SMTP_HOST n'est pas configuré.
 */
async function sendQuizResultEmail({ quizTitle, attempt, pdfBuffer }) {
  const transporter = getTransporter();

  if (!transporter) {
    if (!warnedMissingConfig) {
      console.warn(
        "[mailService] SMTP_HOST non configuré : envoi d'email désactivé (mode dégradé). Le résultat reste enregistré en base.",
      );
      warnedMissingConfig = true;
    }

    return { sent: false, reason: "smtp_not_configured" };
  }

  if (!attempt.learnerEmail) {
    return { sent: false, reason: "missing_recipient" };
  }

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const html = buildQuizResultHtml({ quizTitle, attempt });

  try {
    await transporter.sendMail({
      from,
      to: attempt.learnerEmail,
      subject: `Résultat de votre auto-évaluation - ${quizTitle}`,
      html,
      attachments: [
        ...logoAttachment(),
        {
          filename: "auto-evaluation.pdf",
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de l'email de résultat d'auto-évaluation", error);
    return { sent: false, reason: "send_error" };
  }
}

/**
 * Destinataire des notifications internes (NOTIFICATION_EMAIL). Lu à l'envoi et
 * non au chargement du module : sinon une valeur du fichier .env, chargé après
 * coup, était ignorée. Plus de boîte yopmail par défaut (lisible par tous, alors
 * que ces emails contiennent des données personnelles).
 */
function getInternalNotificationEmail() {
  return process.env.NOTIFICATION_EMAIL || "contact@oxideve.com";
}

function buildInternalRegistrationHtml({ registration, formation, session }) {
  const formationTitle = formation?.title || registration.formationSlug;
  const sessionSummary = session
    ? `${formatDate(session.startDate)} - ${formatDate(session.endDate)}${session.city ? ` (${session.city})` : ""}`
    : "-";
  const siteUrl = process.env.SITE_URL || "http://localhost:3000";
  const adminUrl = `${siteUrl}/admin?section=participants&registrationId=${registration.id}`;

  return `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Nouvelle pré-inscription</h2>
      <p><strong>Formation :</strong> ${formationTitle}</p>
      <p><strong>Session :</strong> ${sessionSummary}</p>
      <h3 style="color: #004d6d; margin-top: 24px;">Contact</h3>
      <p><strong>Nom :</strong> ${registration.contactName || "-"}</p>
      <p><strong>Entreprise :</strong> ${registration.company || "-"}</p>
      <p><strong>Email :</strong> ${registration.email || "-"}</p>
      <p><strong>Téléphone :</strong> ${registration.phone || "-"}</p>
      ${registration.message ? `<h3 style="color: #004d6d; margin-top: 24px;">Message</h3><p>${registration.message}</p>` : ""}
      <p style="margin-top: 24px;">
        <a href="${adminUrl}" style="display: inline-block; background: #09cf65; color: #ffffff; padding: 12px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">
          Voir la demande dans l'admin →
        </a>
      </p>
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">Oxideve - Organisme de formation professionnelle</p>
    </div>
  `;
}

/**
 * Envoie une notification interne (équipe Oxideve) à chaque nouvelle pré-inscription rapide.
 * Mode dégradé identique aux autres fonctions d'envoi si SMTP_HOST n'est pas configuré.
 */
async function sendInternalRegistrationNotification({ registration, formation, session }) {
  const transporter = getTransporter();

  if (!transporter) {
    if (!warnedMissingConfig) {
      console.warn(
        "[mailService] SMTP_HOST non configuré : envoi d'email désactivé (mode dégradé). La pré-inscription reste enregistrée en base.",
      );
      warnedMissingConfig = true;
    }

    return { sent: false, reason: "smtp_not_configured" };
  }

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const html = buildInternalRegistrationHtml({ registration, formation, session });

  try {
    await transporter.sendMail({
      from,
      to: getInternalNotificationEmail(),
      subject: `Nouvelle pré-inscription — ${formation?.title || registration.formationSlug}`,
      html,
      attachments: logoAttachment(),
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de la notification interne de pré-inscription", error);
    return { sent: false, reason: "send_error" };
  }
}

function buildInternalBulletinHtml({ bulletin, formation, session }) {
  const formationTitle = formation?.title || bulletin.formationSlug;
  const sessionSummary =
    bulletin.sessionDates ||
    (session ? `${formatDate(session.startDate)} - ${formatDate(session.endDate)}` : null) ||
    "-";
  const sessionLocation = bulletin.sessionLocation || session?.city || "-";
  const learners = Array.isArray(bulletin.learners) ? bulletin.learners : [];
  const multipleLearners = learners.length > 1;

  const learnersHtml = learners
    .map((learner, index) => {
      const title = multipleLearners ? `Apprenant ${index + 1}` : "Apprenant";
      return `
        <div style="margin-top: 12px;">
          <p style="margin: 0;"><strong>${title} :</strong> ${learner.fullName || "-"}</p>
          ${learner.email ? `<p style="margin: 0;">Email : ${learner.email}</p>` : ""}
          ${learner.role ? `<p style="margin: 0;">Fonction : ${learner.role}</p>` : ""}
          ${learner.phone ? `<p style="margin: 0;">Téléphone : ${learner.phone}</p>` : ""}
          ${learner.birthDate ? `<p style="margin: 0;">Date de naissance : ${formatDate(learner.birthDate)}</p>` : ""}
          <p style="margin: 0;">Situation de handicap : ${learner.hasDisability ? "Oui" : "Non"}</p>
          ${learner.hasDisability && learner.disabilityDetails ? `<p style="margin: 0;">Précisions : ${learner.disabilityDetails}</p>` : ""}
        </div>
      `;
    })
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Nouveau bulletin d'inscription</h2>
      <p><strong>Formation :</strong> ${formationTitle}</p>
      <p><strong>Session :</strong> ${sessionSummary}</p>
      <p><strong>Lieu :</strong> ${sessionLocation}</p>
      <h3 style="color: #004d6d; margin-top: 24px;">Commanditaire</h3>
      <p><strong>Société :</strong> ${bulletin.companyName || "-"}</p>
      <p><strong>Contact :</strong> ${bulletin.sponsorFullName || "-"}${bulletin.sponsorRole ? ` (${bulletin.sponsorRole})` : ""}</p>
      <p><strong>Email :</strong> ${bulletin.sponsorEmail || "-"}</p>
      <p><strong>Téléphone :</strong> ${bulletin.sponsorPhone || "-"}</p>
      <h3 style="color: #004d6d; margin-top: 24px;">${multipleLearners ? "Apprenants" : "Apprenant"}</h3>
      ${learnersHtml || "<p>-</p>"}
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">Oxideve - Organisme de formation professionnelle</p>
    </div>
  `;
}

/**
 * Envoie une notification interne (équipe Oxideve) à chaque nouveau bulletin d'inscription complet.
 * Mode dégradé identique aux autres fonctions d'envoi si SMTP_HOST n'est pas configuré.
 */
async function sendInternalBulletinNotification({ bulletin, formation, session }) {
  const transporter = getTransporter();

  if (!transporter) {
    if (!warnedMissingConfig) {
      console.warn(
        "[mailService] SMTP_HOST non configuré : envoi d'email désactivé (mode dégradé). Le bulletin reste enregistré en base.",
      );
      warnedMissingConfig = true;
    }

    return { sent: false, reason: "smtp_not_configured" };
  }

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const html = buildInternalBulletinHtml({ bulletin, formation, session });

  try {
    await transporter.sendMail({
      from,
      to: getInternalNotificationEmail(),
      subject: `Nouveau bulletin d'inscription — ${formation?.title || bulletin.formationSlug}`,
      html,
      attachments: logoAttachment(),
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de la notification interne de bulletin d'inscription", error);
    return { sent: false, reason: "send_error" };
  }
}

function buildLearnerQuizInviteHtml({ learner, formation, quizUrl }) {
  const formationTitle = formation?.title || "votre formation";

  return `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Votre auto-évaluation avant formation</h2>
      <p>Bonjour ${learner.fullName || ""},</p>
      <p>
        Vous êtes inscrit(e) à la formation <strong>${formationTitle}</strong>. Merci de réaliser votre
        <strong>auto-évaluation</strong> personnelle en amont de la formation.
      </p>
      <p style="color: #09cf65; font-weight: bold;">
        Cette auto-évaluation est obligatoire pour finaliser le dossier d'inscription. Merci de la compléter dans les meilleurs délais.
      </p>
      <p>
        <a href="${quizUrl}" style="display: inline-block; background: #09cf65; color: #ffffff; padding: 12px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">
          Réaliser mon auto-évaluation →
        </a>
      </p>
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">Oxideve - Organisme de formation professionnelle</p>
    </div>
  `;
}

/**
 * Envoie à un apprenant, à sa propre adresse email, le lien vers SA seule auto-évaluation
 * (contrairement à sendBulletinConfirmationEmail qui liste tous les liens au commanditaire).
 * Mode dégradé identique aux autres fonctions d'envoi si SMTP_HOST n'est pas configuré.
 */
async function sendLearnerQuizInviteEmail({ learner, formation, quizUrl }) {
  const transporter = getTransporter();

  if (!transporter) {
    if (!warnedMissingConfig) {
      console.warn(
        "[mailService] SMTP_HOST non configuré : envoi d'email désactivé (mode dégradé). L'invitation à l'auto-évaluation n'a pas été envoyée.",
      );
      warnedMissingConfig = true;
    }

    return { sent: false, reason: "smtp_not_configured" };
  }

  if (!learner?.email) {
    return { sent: false, reason: "missing_recipient" };
  }

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const html = buildLearnerQuizInviteHtml({ learner, formation, quizUrl });

  try {
    await transporter.sendMail({
      from,
      to: learner.email,
      subject: `Votre auto-évaluation - ${formation?.title || "formation Oxideve"}`,
      html,
      attachments: logoAttachment(),
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de l'invitation à l'auto-évaluation à un apprenant", error);
    return { sent: false, reason: "send_error" };
  }
}


/**
 * Accusé de réception envoyé au prospect après une pré-inscription.
 *
 * Jusqu'ici seule l'équipe était prévenue : le visiteur n'avait aucune trace
 * de sa demande, ce qui génère des relances et de l'inquiétude.
 */
async function sendRegistrationAcknowledgement({ registration, formation, session }) {
  const transporter = getTransporter();

  if (!transporter || !registration.email) {
    return { sent: false, reason: transporter ? "no_email" : "smtp_not_configured" };
  }

  const formationTitle = formation?.title || registration.formationSlug;
  const sessionSummary = session ? `${formatDate(session.startDate)} au ${formatDate(session.endDate)}` : null;
  const prenom = (registration.contactName || "").trim().split(/\s+/)[0] || "";

  const html = `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Nous avons bien reçu votre demande</h2>
      <p>Bonjour${prenom ? ` ${prenom}` : ""},</p>
      <p>
        Nous avons bien reçu votre demande d'information concernant la formation
        <strong>${formationTitle}</strong>${sessionSummary ? ` (session du ${sessionSummary})` : ""}.
      </p>
      ${
        sessionSummary
          ? ""
          : `<p>
              Aucune date n'est encore programmée pour cette formation : notre équipe vous proposera
              une session adaptée à vos disponibilités.
            </p>`
      }
      <p><strong>Notre équipe vous recontacte sous 48 heures ouvrées</strong> pour préciser votre besoin
      et vous accompagner dans les démarches de financement (OPCO, CPF, France Travail).</p>
      <p style="margin-top: 24px;">
        Une question d'ici là ? Écrivez-nous à
        <a href="mailto:contact@oxideve.com" style="color: #009cdc;">contact@oxideve.com</a>
        ou appelez le <strong>06.36.44.55.93</strong>.
      </p>
      <p style="margin-top: 32px; color: #4d6a78; font-size: 0.85rem;">
        Oxideve - Organisme de formation professionnelle<br />
        39 av Jean François Champollion, 31100 Toulouse
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || "no-reply@oxideve.com",
      to: registration.email,
      subject: `Votre demande d'information — ${formationTitle}`,
      html,
      attachments: logoAttachment(),
    });

    return { sent: true };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de l'accusé de réception au prospect", error);
    return { sent: false, reason: "send_error" };
  }
}

/**
 * Export hebdomadaire : les agents gardent une copie hors ligne des demandes
 * et des sessions a venir, utilisable si le site est indisponible.
 */
async function sendWeeklyExportEmail({ buffer, fileName, registrationsCount, sessionsCount }) {
  const transporter = getTransporter();

  if (!transporter) {
    console.warn("[mailService] SMTP_HOST non configuré : export hebdomadaire non envoyé.");
    return { sent: false, reason: "smtp_not_configured" };
  }

  const from = process.env.MAIL_FROM || "no-reply@oxideve.com";
  const recipients = (process.env.WEEKLY_EXPORT_EMAIL || getInternalNotificationEmail())
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);

  const today = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

  const html = `
    <div style="font-family: Arial, sans-serif; color: #004d6d; max-width: 560px; margin: 0 auto;">
      ${buildEmailLogoHeader()}
      <h2 style="color: #004d6d;">Export hebdomadaire du ${today}</h2>
      <p>Vous trouverez en pièce jointe la liste à jour des demandes et des sessions à venir.</p>
      <p><strong>Demandes :</strong> ${registrationsCount}</p>
      <p><strong>Sessions à venir :</strong> ${sessionsCount}</p>
      <p style="margin-top: 24px; color: #4d6a78; font-size: 13px;">
        Ce fichier est une copie de sauvegarde : il reste consultable même si le site est indisponible.
        Les informations à jour restent celles de l'espace d'administration.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from,
      to: recipients,
      subject: `Oxideve — inscrits et formations en cours (${today})`,
      html,
      attachments: [
        ...logoAttachment(),
        {
          filename: fileName,
          content: buffer,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      ],
    });

    return { sent: true, recipients };
  } catch (error) {
    console.error("[mailService] Échec de l'envoi de l'export hebdomadaire", error);
    return { sent: false, reason: "send_error" };
  }
}

module.exports = {
  isSmtpConfigured,
  sendWeeklyExportEmail,
  sendBulletinConfirmationEmail,
  sendQuizResultEmail,
  sendInternalRegistrationNotification,
  sendRegistrationAcknowledgement,
  sendInternalBulletinNotification,
  sendLearnerQuizInviteEmail,
};
