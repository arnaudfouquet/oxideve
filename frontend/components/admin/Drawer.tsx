"use client";

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Boutons affichés dans l'en-tête, à gauche de la croix (toujours visibles). */
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export function Drawer({ open, onClose, title, actions, children }: DrawerProps) {
  return (
    <div className={`admin-drawer-root${open ? " is-open" : ""}`} aria-hidden={!open}>
      <div className="admin-drawer-overlay" onClick={onClose} />
      <aside className="admin-drawer-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="admin-drawer-header">
          <h2>{title}</h2>
          {actions ? <div className="admin-drawer-actions">{actions}</div> : null}
          <button className="admin-drawer-close" onClick={onClose} type="button" aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="admin-drawer-body">{children}</div>
      </aside>
    </div>
  );
}
