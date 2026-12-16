"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { getCategoryTheme, hasBuiltInSubCategoryPhoto, hasOwnFormationPhoto, type CategoryVisual } from "@/lib/formation-theme";
import type { FormationDraft } from "@/components/admin/types";
import type { Formation } from "../../../shared/types";
/** "50% 30%" -> [50, 30], avec repli sur le centre si la valeur est vide. */
function parsePosition(value: string | undefined): [number, number] {
  const parts = (value || "50% 50%").split(/\s+/);
  const x = Number.parseInt(parts[0], 10);
  const y = Number.parseInt(parts[1] ?? parts[0], 10);

  return [Number.isFinite(x) ? x : 50, Number.isFinite(y) ? y : 50];
}

/** Photo et cadrages d'une formation, tels qu'enregistrés ou en cours de réglage. */
type FormationPhotoDraft = { bannerImage: string; bannerPosition: string; tilePosition: string };

function photoOf(formation: Formation): FormationPhotoDraft {
  return {
    bannerImage: formation.bannerImage || "",
    bannerPosition: formation.bannerPosition || "",
    tilePosition: formation.tilePosition || "",
  };
}

/**
 * Aperçu d'un format (bannière ou tuile) avec ses deux curseurs de cadrage.
 * `shape` ne change que les proportions de l'aperçu, pour coller au rendu réel.
 */
function BannerCropPreview({
  image,
  label,
  hint,
  shape,
  value,
  onChange,
  onReset,
}: {
  image: string;
  label: string;
  hint: string;
  shape: "banner" | "tile";
  value: string;
  onChange: (next: string) => void;
  onReset: () => void;
}) {
  const [x, y] = parsePosition(value);

  return (
    <div className="admin-crop">
      <div className="admin-crop-head">
        <strong>{label}</strong>
        {value ? (
          <button className="admin-banner-reset" type="button" onClick={onReset}>
            Cadrage par défaut
          </button>
        ) : null}
      </div>
      <p className="admin-field-hint">{hint}</p>

      <div className={`admin-crop-preview admin-crop-preview-${shape}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt={`Aperçu : ${label}`} src={image} style={{ objectPosition: `${x}% ${y}%` }} />
      </div>

      <div className="admin-banner-sliders">
        <label>
          <span>Horizontal : {x}%</span>
          <input type="range" min={0} max={100} value={x} onChange={(event) => onChange(`${event.target.value}% ${y}%`)} />
        </label>
        <label>
          <span>Vertical : {y}%</span>
          <input type="range" min={0} max={100} value={y} onChange={(event) => onChange(`${x}% ${event.target.value}%`)} />
        </label>
      </div>
    </div>
  );
}

/**
 * Photo de la formation : envoi direct d'un fichier ou saisie d'un chemin, puis
 * réglage séparé du cadrage pour la bannière de la page formation et pour la
 * tuile du catalogue, les deux formats n'ayant pas les mêmes proportions.
 */
export function FormationBannerField({
  draft,
  onChange,
  onError,
  inVisuals = false,
}: {
  draft: FormationDraft;
  onChange: (updater: (current: FormationDraft) => FormationDraft) => void;
  onError: (message: string) => void;
  /** Vrai quand le champ est affiché dans l'écran Visuels (textes adaptés). */
  inVisuals?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [visuals, setVisuals] = useState<Record<string, CategoryVisual>>({});

  // Les visuels de catégorie sont réglés dans l'onglet Visuels : on les relit
  // ici pour que l'aperçu de la fiche montre exactement ce que verra le public.
  useEffect(() => {
    let cancelled = false;

    fetch("/api/admin/category-visuals")
      .then((response) => response.json())
      .then((result) => {
        if (cancelled) return;
        const index: Record<string, CategoryVisual> = {};
        ((result?.data || []) as CategoryVisual[]).forEach((visual) => {
          index[`${visual.scope}:${visual.name}`] = visual;
        });
        setVisuals(index);
      })
      .catch(() => {
        /* on retombe sur les visuels par défaut */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const theme = getCategoryTheme(
    draft.category,
    draft.subCategory,
    {
      slug: draft.slug,
      bannerImage: draft.bannerImage,
      bannerPosition: draft.bannerPosition,
      tilePosition: draft.tilePosition,
    },
    visuals,
  );

  // Vrai tant qu'aucune photo propre n'est définie : on affiche alors celle
  // héritée de la sous-catégorie ou de la catégorie.
  const isInherited = !draft.bannerImage.trim();

  async function handleUpload(file: File | undefined) {
    if (!file) return;

    setUploading(true);

    const formData = new FormData();
    formData.append("image", file);

    const response = await fetch("/api/admin/uploads/formation-image", { method: "POST", body: formData });
    const result = (await response.json().catch(() => null)) as { data?: { url: string }; error?: string } | null;

    setUploading(false);

    if (!response.ok || !result?.data?.url) {
      onError(result?.error || "L'image n'a pas pu être envoyée.");
      return;
    }

    onChange((current) => ({ ...current, bannerImage: result.data!.url }));
  }

  // Par défaut on montre simplement les deux visuels hérités : le réglage par
  // catégorie se fait dans l'onglet Visuels. L'utilisateur n'ouvre les réglages
  // que s'il veut vraiment une photo propre à cette formation.
  if (isInherited) {
    return (
      <div className="admin-banner-field">
        <div className="admin-banner-head">
          <strong>Photo de la formation</strong>
          <span className="admin-banner-tag">Reprise de la catégorie</span>
        </div>

        <div className="admin-crop-grid">
          <BannerCropPreview
            image={theme.banner}
            label="Bannière de la fiche"
            hint="Bandeau large en haut de la page formation."
            shape="banner"
            value={theme.bannerPosition || ""}
            onChange={(next) => onChange((current) => ({ ...current, bannerPosition: next }))}
            onReset={() => onChange((current) => ({ ...current, bannerPosition: "" }))}
          />
          <BannerCropPreview
            image={theme.tileImage || theme.banner}
            label="Tuile du catalogue"
            hint="Vignette à droite de chaque résultat."
            shape="tile"
            value={theme.tilePosition || ""}
            onChange={(next) => onChange((current) => ({ ...current, tilePosition: next }))}
            onReset={() => onChange((current) => ({ ...current, tilePosition: "" }))}
          />
        </div>

        {inVisuals ? null : (
          <p className="admin-field-hint">
            Ces visuels viennent de la catégorie et se modifient dans l&apos;onglet <strong>Visuels</strong>, pour toutes
            les formations concernées à la fois.
          </p>
        )}

        <label className="admin-upload-button">
          <input
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(event) => {
              handleUpload(event.target.files?.[0]);
              event.target.value = "";
            }}
            type="file"
          />
          <span>{uploading ? "Envoi en cours..." : inVisuals ? "Envoyer une photo pour cette formation" : "Vous souhaitez une image spécifique pour cette formation ?"}</span>
        </label>
      </div>
    );
  }

  return (
    <div className="admin-banner-field">
      <div className="admin-banner-head">
        <strong>Photo propre à cette formation</strong>
      </div>

      <div className="admin-banner-actions">
        <label className="admin-upload-button">
          <input
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(event) => {
              handleUpload(event.target.files?.[0]);
              event.target.value = "";
            }}
            type="file"
          />
          <span>{uploading ? "Envoi en cours..." : "Remplacer l'image"}</span>
        </label>

        <button
          className="admin-banner-reset"
          type="button"
          onClick={() =>
            onChange((current) => ({ ...current, bannerImage: "", bannerPosition: "", tilePosition: "" }))
          }
        >
          Revenir à la photo de la catégorie
        </button>
      </div>

      <p className="admin-field-hint">JPG, PNG ou WEBP, 5 Mo maximum. Réglez ensuite le cadrage pour chaque format.</p>

      <div className="admin-crop-grid">
        <BannerCropPreview
          image={theme.banner}
          label="Bannière de la fiche"
          hint="Bandeau large en haut de la page formation."
          shape="banner"
          value={theme.bannerPosition || ""}
          onChange={(next) => onChange((current) => ({ ...current, bannerPosition: next }))}
          onReset={() => onChange((current) => ({ ...current, bannerPosition: "" }))}
        />
        <BannerCropPreview
          image={theme.banner}
          label="Tuile du catalogue"
          hint="Vignette à droite de chaque résultat."
          shape="tile"
          value={theme.tilePosition || ""}
          onChange={(next) => onChange((current) => ({ ...current, tilePosition: next }))}
          onReset={() => onChange((current) => ({ ...current, tilePosition: "" }))}
        />
      </div>
    </div>
  );
}


/**
 * Écran « Visuels » : photo et cadrages par catégorie et par sous-catégorie.
 * Une formation peut toujours surcharger ces valeurs dans sa propre fiche.
 */
export function CategoryVisualsPanel({
  formations,
  onError,
  onFeedback,
  onFormationSaved,
  onDirtyChange,
}: {
  formations: Formation[];
  onError: (message: string) => void;
  onFeedback: (message: string) => void;
  /** Appelée après l'enregistrement de la photo d'une formation. */
  onFormationSaved?: (formation: Formation) => void;
  /** Signale au parent qu'il reste des modifications non enregistrées. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [visuals, setVisuals] = useState<Record<string, CategoryVisual>>({});
  const [photoDrafts, setPhotoDrafts] = useState<Record<string, FormationPhotoDraft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Une formation n'est « modifiée » que si son réglage diffère de l'enregistré.
  const changedPhotos = Object.entries(photoDrafts).filter(([slug, draft]) => {
    const formation = formations.find((item) => item.slug === slug);
    return formation ? JSON.stringify(draft) !== JSON.stringify(photoOf(formation)) : false;
  });
  const dirty = changedPhotos.length > 0;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Empêche de fermer l'onglet ou de recharger la page avec des réglages perdus.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // En quittant l'écran, le parent n'a plus rien à protéger.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/admin/category-visuals")
      .then((response) => response.json())
      .then((result) => {
        if (cancelled) return;
        const list = (result?.data || []) as CategoryVisual[];
        const index: Record<string, CategoryVisual> = {};
        list.forEach((visual) => {
          index[`${visual.scope}:${visual.name}`] = visual;
        });
        setVisuals(index);
      })
      .catch(() => {
        if (!cancelled) onError("Les visuels n'ont pas pu être chargés.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Enregistre d'un coup tout ce qui a été modifié sur l'écran. */
  async function saveAll() {
    setSaving(true);
    onFeedback("");
    let failed = 0;

    const remaining = { ...photoDrafts };

    for (const [slug, draft] of changedPhotos) {
      const response = await fetch(`/api/admin/formations/${slug}/visual`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bannerImage: draft.bannerImage.trim(),
          bannerPosition: draft.bannerPosition.trim(),
          tilePosition: draft.tilePosition.trim(),
        }),
      }).catch(() => null);
      const result = response?.ok ? ((await response.json().catch(() => null)) as { data?: Formation } | null) : null;

      if (result?.data) {
        onFormationSaved?.(result.data);
        delete remaining[slug];
      } else {
        failed += 1;
      }
    }

    // Les brouillons identiques à l'enregistré n'ont plus de raison d'exister.
    Object.keys(remaining).forEach((slug) => {
      const formation = formations.find((item) => item.slug === slug);
      if (formation && JSON.stringify(remaining[slug]) === JSON.stringify(photoOf(formation))) delete remaining[slug];
    });

    setPhotoDrafts(remaining);
    setSaving(false);

    if (failed) onError(`${failed} réglage${failed > 1 ? "s" : ""} n'a pas pu être enregistré. Réessayez.`);
    else onFeedback("Visuels mis à jour : les changements sont visibles tout de suite sur le site.");
  }

  if (loading) {
    return (
      <section className="admin-shell">
        <p>Chargement des visuels...</p>
      </section>
    );
  }

  return (
    <section className="admin-shell">
      <div className="section-heading section-heading-tight">
        <div>
          <h2>Photos des formations</h2>
        </div>
        <div className="admin-heading-actions">
          {dirty ? <span className="admin-unsaved-note">Modifications non enregistrées</span> : null}
          <Button disabled={saving || !dirty} onClick={saveAll} type="button">
            {saving ? "Mise à jour..." : "Mettre à jour"}
          </Button>
        </div>
      </div>
      <p className="admin-field-hint">
        Photo de chaque formation, réglée formation par formation. Rien n&apos;est publié tant que vous n&apos;avez pas
        cliqué sur « Mettre à jour ».
      </p>

      <FormationPhotosList
        formations={formations}
        drafts={photoDrafts}
        onDraftChange={(slug, next) => setPhotoDrafts((current) => ({ ...current, [slug]: next }))}
        onError={onError}
        visuals={visuals}
      />
    </section>
  );
}

/**
 * Photo réellement affichée sur le site pour chaque formation (bannière de la
 * page et vignette du catalogue), avec son origine : photo de la fiche, photo
 * propre par défaut, ou photo héritée de la sous-catégorie / catégorie.
 */
function FormationPhotosList({
  formations,
  visuals,
  drafts,
  onDraftChange,
  onError,
}: {
  formations: Formation[];
  visuals: Record<string, CategoryVisual>;
  /** Réglages en cours, enregistrés par le bouton « Mettre à jour » du haut de page. */
  drafts: Record<string, FormationPhotoDraft>;
  onDraftChange: (slug: string, next: FormationPhotoDraft) => void;
  onError: (message: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [onlyOwn, setOnlyOwn] = useState(false);
  const [editingSlug, setEditingSlug] = useState("");

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();

    return formations
      .map((formation) => {
        const photo = drafts[formation.slug] || photoOf(formation);
        const theme = getCategoryTheme(
          formation.category,
          formation.subCategory,
          {
            slug: formation.slug,
            bannerImage: photo.bannerImage,
            bannerPosition: photo.bannerPosition,
            tilePosition: photo.tilePosition,
          },
          visuals,
        );
        const source = photo.bannerImage
          ? "Photo enregistrée sur la fiche"
          : hasOwnFormationPhoto(formation.slug)
            ? "Photo propre à la formation"
            : formation.subCategory && (visuals[`subCategory:${formation.subCategory}`]?.image || hasBuiltInSubCategoryPhoto(formation.subCategory))
              ? "Photo de la sous-catégorie"
              : "Photo de la catégorie";
        return {
          formation,
          theme,
          source,
          own: source !== "Photo de la catégorie" && source !== "Photo de la sous-catégorie",
          modified: Boolean(drafts[formation.slug]),
        };
      })
      .filter((row) => (!onlyOwn || row.own) && (!term || `${row.formation.title} ${row.formation.category}`.toLowerCase().includes(term)))
      .sort((left, right) => left.formation.category.localeCompare(right.formation.category, "fr") || left.formation.title.localeCompare(right.formation.title, "fr"));
  }, [formations, visuals, drafts, search, onlyOwn]);

  return (
    <div className="admin-formation-photos">
      <div className="admin-formation-photos-head">
        <label className="admin-formation-photos-filter">
          <input checked={onlyOwn} onChange={(event) => setOnlyOwn(event.target.checked)} type="checkbox" />
          Seulement celles qui ont leur propre photo
        </label>
        <input
          className="ui-field"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Rechercher une formation..."
          value={search}
        />
      </div>
      <p className="admin-field-hint">
        Ce que voient les visiteurs : la bannière de la page formation (large) et la vignette du catalogue (haute).
        Cliquez sur « Modifier la photo » pour la changer ou régler son cadrage, puis sur « Mettre à jour » en haut de la page.
      </p>

      <div className="admin-formation-photo-list">
        {rows.map(({ formation, theme, source, own, modified }) => {
          const [bx, by] = parsePosition(theme.bannerPosition);
          const [tx, ty] = parsePosition(theme.tilePosition);
          const photo = drafts[formation.slug] || photoOf(formation);
          return (
            <div className="admin-formation-photo-item" key={formation.slug}>
              <div className="admin-formation-photo-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" className="admin-formation-photo-banner" src={theme.banner} style={{ objectPosition: `${bx}% ${by}%` }} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" className="admin-formation-photo-tile" src={theme.tileImage || theme.banner} style={{ objectPosition: `${tx}% ${ty}%` }} />
                <div className="admin-formation-photo-info">
                  <strong>{formation.title}</strong>
                  <span>{formation.category}</span>
                  <span className={own ? "admin-formation-photo-source is-own" : "admin-formation-photo-source"}>
                    {source}
                    {modified ? " · modifiée, à enregistrer" : ""}
                  </span>
                </div>
                <Button onClick={() => setEditingSlug(editingSlug === formation.slug ? "" : formation.slug)} variant="secondary">
                  {editingSlug === formation.slug ? "Fermer" : "Modifier la photo"}
                </Button>
              </div>
              {editingSlug === formation.slug ? (
                <div className="admin-formation-photo-editor">
                  <FormationBannerField
                    draft={
                      {
                        slug: formation.slug,
                        category: formation.category,
                        subCategory: formation.subCategory || "",
                        ...photo,
                      } as FormationDraft
                    }
                    inVisuals
                    onChange={(updater) => {
                      const next = updater({
                        slug: formation.slug,
                        category: formation.category,
                        subCategory: formation.subCategory || "",
                        ...photo,
                      } as FormationDraft);
                      onDraftChange(formation.slug, {
                        bannerImage: next.bannerImage,
                        bannerPosition: next.bannerPosition,
                        tilePosition: next.tilePosition,
                      });
                    }}
                    onError={onError}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
        {!rows.length ? <p className="admin-empty-state">Aucune formation ne correspond.</p> : null}
      </div>
    </div>
  );
}
