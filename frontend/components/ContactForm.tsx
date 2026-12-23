"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Formation, Session } from "../../shared/types";
import { FormPrivacyNote } from "@/components/FormPrivacyNote";

type Props = {
  defaultFormationSlug?: string;
  defaultSessionId?: string;
  /** Session imposée depuis l'extérieur (ex: clic sur une carte de session). Prend le pas sur la sélection interne. */
  selectedSessionId?: string;
  formations?: Formation[];
  sessions?: Session[];
  showSelectors?: boolean;
  submitLabel?: string;
  /** Invite a indiquer ses disponibilites quand aucune date n est programmee. */
  askAvailability?: boolean;
};

export function ContactForm({
  defaultFormationSlug = "",
  defaultSessionId = "",
  selectedSessionId: controlledSessionId,
  formations = [],
  sessions = [],
  showSelectors = false,
  submitLabel = "J'envoie mes informations pour me pré-inscrire",
  askAvailability = false,
}: Props) {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [formRenderedAt] = useState(() => Date.now());
  const [selectedFormationSlug, setSelectedFormationSlug] = useState(defaultFormationSlug);
  const [internalSessionId, setInternalSessionId] = useState(defaultSessionId);
  const isControlled = controlledSessionId !== undefined;
  const selectedSessionId = isControlled ? controlledSessionId : internalSessionId;
  const setSelectedSessionId = isControlled ? () => {} : setInternalSessionId;

  const categories = useMemo(
    () => Array.from(new Set(formations.map((formation) => formation.category))),
    [formations]
  );

  const availableSessions = useMemo(
    () => sessions.filter((session) => session.formationSlug === selectedFormationSlug),
    [selectedFormationSlug, sessions]
  );

  useEffect(() => {
    if (!showSelectors || !selectedFormationSlug) {
      return;
    }

    if (availableSessions.some((session) => session.id === selectedSessionId)) {
      return;
    }

    setSelectedSessionId(availableSessions[0]?.id || "");
  }, [availableSessions, selectedFormationSlug, selectedSessionId, showSelectors]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    const response = await fetch("/api/inscription", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setStatus("error");
      setMessage(data?.error || "Impossible d'envoyer la demande pour le moment.");
      return;
    }

    form.reset();
    if (showSelectors) {
      setSelectedFormationSlug(defaultFormationSlug || formations[0]?.slug || "");
      setSelectedSessionId(defaultSessionId || sessions[0]?.id || "");
    }
    setStatus("success");
    setMessage("Votre demande a bien été enregistrée. L'équipe Oxideve vous recontacte rapidement.");
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <input
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="form-honeypot"
      />
      <input name="formRenderedAt" type="hidden" value={formRenderedAt} readOnly />
      <div className="form-grid">
        <label>
          Société
          <input className="ui-field" name="company" type="text" required placeholder="Nom de l'entreprise" />
        </label>
        <label>
          Contact
          <input className="ui-field" name="contactName" type="text" required placeholder="Nom et prénom" />
        </label>
        <label>
          Email
          <input className="ui-field" name="email" type="email" required placeholder="contact@entreprise.fr" />
        </label>
        <label>
          Téléphone
          <input className="ui-field" name="phone" type="tel" required placeholder="06 00 00 00 00" />
        </label>
      </div>
      {showSelectors ? (
        <div className="form-grid">
          <label>
            Formation
            <select
              className="ui-field"
              name="formationSlug"
              value={selectedFormationSlug}
              onChange={(event) => setSelectedFormationSlug(event.target.value)}
              required
            >
              <option disabled value="">
                Choisir une formation
              </option>
              {categories.map((category) => (
                <optgroup key={category} label={category}>
                  {formations
                    .filter((formation) => formation.category === category)
                    .map((formation) => (
                      <option key={formation.slug} value={formation.slug}>
                        {formation.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            Session
            <select
              className="ui-field"
              name="sessionId"
              value={selectedSessionId}
              onChange={(event) => setSelectedSessionId(event.target.value)}
              // Obligatoire seulement s'il existe des dates : sinon le visiteur
              // ne pouvait rien choisir et le navigateur bloquait l'envoi.
              required={availableSessions.length > 0}
              disabled={!selectedFormationSlug}
            >
              <option disabled={availableSessions.length > 0} value="">
                {!selectedFormationSlug
                  ? "Sélectionnez d'abord une formation"
                  : availableSessions.length
                    ? "Choisir une session"
                    : "Pas encore de date : nous vous en proposerons une"}
              </option>
              {availableSessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.city} - {new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(session.startDate))}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <>
          <input name="formationSlug" type="hidden" value={selectedFormationSlug} readOnly />
          <input name="sessionId" type="hidden" value={selectedSessionId} readOnly />
        </>
      )}
      <label>
        {askAvailability ? "Vos disponibilités et votre besoin" : "Besoin"}
        <textarea
          className="ui-field contact-form-textarea"
          name="message"
          rows={3}
          placeholder={
            askAvailability
              ? "Périodes qui vous conviennent, nombre de stagiaires, lieu souhaité, besoin de financement..."
              : "Objectif, nombre de stagiaires, besoin de financement, délais..."
          }
        />
      </label>
      <FormPrivacyNote purpose="traiter votre demande de contact ou d'inscription" />
      <button className="ui-button ui-button-primary home-cta-arrow" type="submit" disabled={status === "loading"}>
        {status === "loading" ? "Envoi..." : submitLabel}
      </button>
      {message ? <p className={`form-status ${status}`}>{message}</p> : null}
    </form>
  );
}
