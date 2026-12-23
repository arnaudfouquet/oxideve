"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "oxideve-consent";
const OPEN_EVENT = "oxideve:open-consent";

type Choice = "granted" | "denied";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function loadAnalytics(measurementId: string) {
  if (document.getElementById("ga-script")) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId, { anonymize_ip: true });
  const script = document.createElement("script");
  script.id = "ga-script";
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
}

function removeAnalyticsCookies() {
  const host = window.location.hostname;
  const domains = [host, `.${host}`, `.${host.split(".").slice(-2).join(".")}`];
  document.cookie.split(";").forEach((cookie) => {
    const name = cookie.split("=")[0].trim();
    if (name === "_ga" || name.startsWith("_ga_") || name === "_gid") {
      domains.forEach((domain) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${domain}`;
      });
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  });
}

/**
 * Bandeau de consentement. Google Analytics n'est chargé qu'après un « Accepter » ;
 * « Refuser » et « Accepter » ont le même poids visuel. Sans identifiant de mesure
 * configuré, aucun cookie n'est déposé et le bandeau n'apparaît pas.
 */
export function ConsentBanner({ measurementId }: { measurementId?: string }) {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!measurementId) return;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "granted") loadAnalytics(measurementId);
    else if (stored !== "denied") setOpen(true);

    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, [measurementId]);

  const choose = useCallback(
    (choice: Choice) => {
      window.localStorage.setItem(STORAGE_KEY, choice);
      setOpen(false);
      if (choice === "granted" && measurementId) {
        loadAnalytics(measurementId);
      } else {
        removeAnalyticsCookies();
        if (measurementId) (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = true;
      }
    },
    [measurementId],
  );

  if (!measurementId || !open || pathname.startsWith("/admin")) return null;

  return (
    <div className="consent-banner" role="dialog" aria-live="polite" aria-label="Gestion des cookies">
      <p>
        Nous utilisons Google Analytics pour mesurer l&apos;audience du site et l&apos;améliorer. Ces cookies ne sont déposés qu&apos;avec
        votre accord. <Link href="/politique-confidentialite#cookies">En savoir plus</Link>
      </p>
      <div className="consent-banner-actions">
        <button type="button" className="ui-button ui-button-secondary" onClick={() => choose("denied")}>
          Refuser
        </button>
        <button type="button" className="ui-button ui-button-secondary" onClick={() => choose("granted")}>
          Accepter
        </button>
      </div>
    </div>
  );
}

/** Lien du pied de page : permet de revenir sur son choix à tout moment. */
export function CookieSettingsButton({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <button type="button" className="footer-link-button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      Gérer les cookies
    </button>
  );
}
