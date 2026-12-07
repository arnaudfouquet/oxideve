"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** Hauteur affichée avant dépliage, en pixels. */
  collapsedHeight?: number;
  expandLabel: string;
  collapseLabel?: string;
};

/**
 * Replie un contenu long (programme de formation repris mot pour mot des
 * programmes officiels, jusqu'à 1 400 mots) derrière un bouton. Le texte reste
 * dans le HTML : rien n'est perdu pour les moteurs de recherche. Un contenu
 * court s'affiche entier, sans bouton.
 */
export function CollapsibleContent({ children, collapsedHeight = 650, expandLabel, collapseLabel = "Réduire" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Marge de 120 px : inutile de replier pour ne cacher que quelques lignes.
    const measure = () => setOverflowing(node.scrollHeight > collapsedHeight + 120);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [collapsedHeight]);

  const collapsed = overflowing && !open;

  return (
    <div className={`collapsible${collapsed ? " is-collapsed" : ""}`}>
      <div ref={ref} className="collapsible-body" style={collapsed ? { maxHeight: collapsedHeight } : undefined}>
        {children}
      </div>
      {overflowing ? (
        <button
          type="button"
          className="collapsible-toggle"
          aria-expanded={open}
          onClick={() => {
            if (open) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
            setOpen(!open);
          }}
        >
          {open ? collapseLabel : expandLabel}
        </button>
      ) : null}
    </div>
  );
}
