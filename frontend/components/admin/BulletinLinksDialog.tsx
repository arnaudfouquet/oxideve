"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDateRange } from "@/lib/dates";
import { isUpcoming } from "@/components/admin/formatters";
import type { Formation, Session } from "../../../shared/types";

/**
 * Fenêtre « Bulletin d'inscription » : un lien à copier par formation (et par
 * session à venir) vers le bulletin en ligne, à coller dans un mail au client.
 * Le lien d'une session présélectionne la date dans le bulletin.
 */
export function BulletinLinksDialog({
  open,
  onClose,
  formations,
  sessions,
}: {
  open: boolean;
  onClose: () => void;
  formations: Formation[];
  sessions: Session[];
}) {
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const groups = useMemo(() => {
    const term = search
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    const byCategory = new Map<string, Formation[]>();

    // Une formation en brouillon n'a pas de bulletin accessible sur le site.
    formations
      .filter((formation) => formation.published !== false)
      .sort((left, right) => left.title.localeCompare(right.title, "fr"))
      .filter((formation) => {
        if (!term) return true;
        const haystack = `${formation.title} ${formation.shortTitle} ${formation.category} ${formation.subCategory || ""}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "");
        return haystack.includes(term);
      })
      .forEach((formation) => {
        const list = byCategory.get(formation.category) || [];
        list.push(formation);
        byCategory.set(formation.category, list);
      });

    return Array.from(byCategory.entries()).sort((left, right) => left[0].localeCompare(right[0], "fr"));
  }, [formations, search]);

  if (!open) return null;

  function linkFor(slug: string, sessionId?: string) {
    const params = new URLSearchParams({ formationSlug: slug });
    if (sessionId) params.set("sessionId", sessionId);
    return `${origin}/bulletin-inscription?${params.toString()}`;
  }

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Repli pour les navigateurs qui refusent l'accès au presse-papiers.
      const field = document.createElement("textarea");
      field.value = value;
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? "" : current)), 2000);
  }

  return (
    <div className="admin-modal-root" role="presentation">
      <div className="admin-modal-overlay" onClick={onClose} />
      <section aria-label="Liens des bulletins d'inscription" aria-modal="true" className="admin-modal" role="dialog">
        <header className="admin-modal-header">
          <div>
            <h2>Bulletins d&apos;inscription</h2>
            <p>
              Copiez le lien de la formation et collez-le dans votre mail. Le lien d&apos;une session présélectionne
              directement la date.
            </p>
          </div>
          <button aria-label="Fermer" className="admin-drawer-close" onClick={onClose} type="button">
            ✕
          </button>
        </header>

        <div className="admin-modal-search">
          <input
            autoFocus
            className="ui-field"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher une formation..."
            value={search}
          />
        </div>

        <div className="admin-modal-body">
          {groups.length === 0 ? <p className="admin-bulletin-empty">Aucune formation ne correspond.</p> : null}

          {groups.map(([category, list]) => (
            <div className="admin-bulletin-group" key={category}>
              <h3>{category}</h3>
              <ul>
                {list.map((formation) => {
                  const upcoming = sessions
                    .filter((session) => session.formationSlug === formation.slug && isUpcoming(session))
                    .sort((left, right) => left.startDate.localeCompare(right.startDate));
                  const link = linkFor(formation.slug);
                  const isOpen = expanded === formation.slug;

                  return (
                    <li className="admin-bulletin-item" key={formation.slug}>
                      <div className="admin-bulletin-row">
                        <div className="admin-bulletin-title">
                          <strong>{formation.title}</strong>
                          {upcoming.length ? (
                            <button
                              className="admin-bulletin-sessions-toggle"
                              onClick={() => setExpanded(isOpen ? null : formation.slug)}
                              type="button"
                            >
                              {isOpen ? "Masquer les sessions" : `${upcoming.length} session${upcoming.length > 1 ? "s" : ""} à venir`}
                            </button>
                          ) : (
                            <span className="admin-bulletin-muted">Aucune session programmée</span>
                          )}
                        </div>
                        <div className="admin-bulletin-actions">
                          <a className="admin-bulletin-open" href={link} rel="noreferrer" target="_blank">
                            Voir
                          </a>
                          <button
                            className={`admin-bulletin-copy${copied === formation.slug ? " is-copied" : ""}`}
                            onClick={() => copy(formation.slug, link)}
                            type="button"
                          >
                            {copied === formation.slug ? "Lien copié ✓" : "Copier le lien"}
                          </button>
                        </div>
                      </div>

                      {isOpen ? (
                        <ul className="admin-bulletin-sessions">
                          {upcoming.map((session) => {
                            const key = `${formation.slug}:${session.id}`;
                            return (
                              <li key={session.id}>
                                <span>
                                  {formatDateRange(session.startDate, session.endDate)} · {session.city}
                                </span>
                                <button
                                  className={`admin-bulletin-copy admin-bulletin-copy-small${copied === key ? " is-copied" : ""}`}
                                  onClick={() => copy(key, linkFor(formation.slug, session.id))}
                                  type="button"
                                >
                                  {copied === key ? "Copié ✓" : "Copier"}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
