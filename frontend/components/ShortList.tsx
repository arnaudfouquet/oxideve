"use client";

import { useState } from "react";

type Props = {
  items: string[];
  /** Nombre d'éléments visibles avant « Voir plus ». */
  visible?: number;
  className?: string;
};

/**
 * Liste repliée : les listes reprises mot pour mot des programmes (prérequis,
 * modalités) dépassent parfois dix lignes. Les premières restent visibles,
 * la suite s'ouvre au clic ; tout reste dans le HTML.
 */
export function ShortList({ items, visible = 3, className }: Props) {
  const [open, setOpen] = useState(false);
  // Replier pour ne cacher qu'un seul élément n'aurait pas de sens.
  const foldable = items.length > visible + 1;
  const shown = foldable && !open ? items.slice(0, visible) : items;

  return (
    <>
      <ul className={className}>
        {shown.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {foldable ? (
        <button type="button" className="short-list-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Voir moins" : `Voir plus (${items.length - visible})`}
        </button>
      ) : null}
    </>
  );
}
