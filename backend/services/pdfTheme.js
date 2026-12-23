const fs = require("fs");
const path = require("path");

const BANNER_PATH = path.join(__dirname, "..", "assets", "banniere-programme.jpg");
const hasBanner = fs.existsSync(BANNER_PATH);

const NAVY = "#004d6d";
const BLUE = "#009cdc";
const GREEN = "#09cf65";
const MUTED = "#4d6a78";

/** Hauteur de la bannière rapportée à sa largeur (2480 x 620). */
const BANNER_RATIO = 620 / 2480;
const A4_WIDTH = 595.28;
const BANNER_HEIGHT = Math.round(A4_WIDTH * BANNER_RATIO);

const FOOTER_LINES = [
  "OXIDEVE – 39 av Jean François Champollion – 31100 TOULOUSE – contact@oxideve.com",
  "OXIDEVE : contact@oxideve.com – 06 36 44 55 93.",
  "Organisme de formation déclaré auprès du préfet de l'Occitanie n° 76 66 022 09 66.",
  "SIRET : 840 764 310 000 24 – APE : 8559A",
];

/** Marges réservant la place du masque (bannière en haut, mentions en bas). */
const PAGE_MARGINS = {
  top: (hasBanner ? BANNER_HEIGHT : 40) + 26,
  bottom: 96,
  left: 48,
  right: 48,
};

/**
 * Masque répété sur chaque page : bannière Oxideve en haut, filet bleu et
 * mentions légales en bas. Dessine hors flux et restaure le curseur.
 */
function drawPageFrame(doc) {
  // Le pied de page écrit du texte, ce qui peut déclencher un saut de page et
  // donc un nouvel appel : ce verrou empêche la récursion infinie.
  if (doc._frameLock) return;
  doc._frameLock = true;

  const pageWidth = doc.page.width;
  const cursorX = doc.x;
  const cursorY = doc.y;

  if (hasBanner) {
    try {
      doc.image(BANNER_PATH, 0, 0, { width: pageWidth });
    } catch (error) {
      console.error("[pdfTheme] Bannière illisible, PDF généré sans bannière", error);
    }
  }

  const footerTop = doc.page.height - 74;
  doc
    .strokeColor(BLUE)
    .lineWidth(1)
    .moveTo(40, footerTop - 10)
    .lineTo(pageWidth - 40, footerTop - 10)
    .stroke();

  doc.fontSize(7).font("Helvetica").fillColor(MUTED);
  FOOTER_LINES.forEach((line, index) => {
    doc.text(line, 40, footerTop + index * 10, {
      width: pageWidth - 80,
      align: "center",
      lineBreak: false,
      height: 10,
    });
  });

  // Le pied de page laisse la taille a 7 pt. Le masque etant dessine AVANT le
  // contenu d'une nouvelle page, on remet ici le corps de texte courant :
  // sinon le premier element de la page s'affichait en 7 pt.
  doc.fontSize(10).font("Helvetica").fillColor(MUTED);

  doc.x = cursorX;
  doc.y = cursorY;
  doc._frameLock = false;
}

/** Applique le masque à la première page puis à chaque page ajoutée. */
const FONT_DIR = path.join(__dirname, "..", "assets", "fonts");
const FONT_REGULAR = path.join(FONT_DIR, "Nunito-Regular.ttf");
const FONT_BOLD = path.join(FONT_DIR, "Nunito-Bold.ttf");
const hasFonts = fs.existsSync(FONT_REGULAR) && fs.existsSync(FONT_BOLD);

/**
 * Embarque Nunito, la police du site, sous les noms "Helvetica" et
 * "Helvetica-Bold" : tous les appels existants la reprennent sans avoir a
 * etre modifies. Sans les fichiers, PDFKit garde sa Helvetica d'origine.
 */
function registerFonts(doc) {
  if (!hasFonts) return;

  try {
    doc.registerFont("Helvetica", FONT_REGULAR);
    doc.registerFont("Helvetica-Bold", FONT_BOLD);
    doc.font("Helvetica");
  } catch (error) {
    console.error("[pdfTheme] Police Nunito illisible, Helvetica conservée", error);
  }
}

function applyPageFrame(doc) {
  registerFonts(doc);
  drawPageFrame(doc);
  doc.on("pageAdded", () => drawPageFrame(doc));
  doc.x = doc.page.margins.left;
  doc.y = contentTop(doc);
}

/** Ordonnée de départ du contenu, sous la bannière. */
function contentTop(doc) {
  return hasBanner ? doc.page.width * BANNER_RATIO + 26 : 56;
}

/** Titre de document : surtitre vert optionnel puis titre navy. */
/**
 * `reserveDroite` laisse une bande libre a droite du titre, ou viennent se
 * placer les logos partenaires : sans elle, le titre passait dessous.
 */
function drawDocumentTitle(doc, title, eyebrow, reserveDroite = 0) {
  const largeur =
    doc.page.width - doc.page.margins.left - doc.page.margins.right - (reserveDroite ? reserveDroite + 16 : 0);

  if (eyebrow) {
    doc.fillColor(GREEN).fontSize(10).font("Helvetica-Bold").text(eyebrow.toUpperCase(), { width: largeur });
    doc.moveDown(0.3);
  }

  doc.fillColor(NAVY).fontSize(20).font("Helvetica-Bold").text(title, { lineGap: 2, width: largeur });

  // Marge calculee en corps de texte, pas en corps 20 : le moveDown suivant
  // du titre de section suffit, sinon un blanc restait sous le titre depuis
  // la suppression du resume.
  doc.fontSize(10);
  // Le titre de section suivant ouvre deja par un moveDown(0.8) : on le
  // neutralise une fois, sinon un blanc restait sous le titre du document
  // depuis la suppression du resume.
  doc._sortDuTitre = true;
}

/** Titre de section navy souligné d'un filet vert. */
/**
 * Un titre de section ne doit pas rester seul en bas de page : on saute a la
 * page suivante s'il ne reste pas la place d'afficher le titre et les
 * premieres lignes qui le suivent.
 */
function drawSectionTitle(doc, title) {
  const basUtile = doc.page.height - doc.page.margins.bottom;
  // Titre (environ 30 pt avec son filet) et trois lignes de contenu.
  const placeNecessaire = 30 + 3 * 14;

  if (doc.y + placeNecessaire > basUtile) {
    doc.addPage();
  }

  // Juste apres le titre du document, un espace reduit : les deux marges
  // cumulees laissaient un blanc trop large, mais sans rien le titre de
  // section venait se coller au titre.
  if (doc._sortDuTitre) {
    doc._sortDuTitre = false;
    doc.moveDown(0.5);
  } else {
    doc.moveDown(0.8);
  }

  doc.fillColor(NAVY).fontSize(13).font("Helvetica-Bold").text(title);
  doc.moveDown(0.25);
  const y = doc.y;
  doc
    .strokeColor(GREEN)
    .lineWidth(1.5)
    .moveTo(doc.page.margins.left, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .stroke();
  doc.moveDown(0.6);
  doc.x = doc.page.margins.left;
}

/** Ligne label (bleu, capitales) / valeur (navy) sur deux colonnes. */
function drawFactRow(doc, label, value) {
  if (!value) return;

  const left = doc.page.margins.left;
  const labelWidth = 130;
  const startY = doc.y;

  doc.fillColor(BLUE).fontSize(9.5).font("Helvetica-Bold").text(label.toUpperCase(), left, startY, { width: labelWidth });
  doc
    .fillColor(NAVY)
    .fontSize(10)
    .font("Helvetica")
    .text(String(value), left + labelWidth + 10, startY, {
      width: doc.page.width - doc.page.margins.right - left - labelWidth - 10,
      lineGap: 2,
    });

  doc.x = left;
  doc.moveDown(0.5);
}

function drawParagraph(doc, text, options = {}) {
  if (!text) return;

  doc
    .fillColor(options.color || MUTED)
    .fontSize(options.size || 10)
    .font(options.font || "Helvetica")
    .text(text, { align: "left", lineGap: 2 });
  doc.moveDown(0.4);
}

function drawBulletList(doc, items) {
  if (!Array.isArray(items) || !items.length) return;

  const basUtile = doc.page.height - doc.page.margins.bottom;

  items.forEach((item) => {
    doc.fillColor(MUTED).fontSize(10).font("Helvetica");

    // Une puce ne doit pas etre coupee en deux par un saut de page : si elle
    // ne tient pas entierement, on la reporte sur la page suivante.
    const hauteur = doc.heightOfString(`•  ${item}`, { indent: 8, lineGap: 2 });

    if (doc.y + hauteur > basUtile) {
      doc.addPage();
      doc.fillColor(MUTED).fontSize(10).font("Helvetica");
    }

    doc.text(`•  ${item}`, { indent: 8, lineGap: 2 });
  });

  doc.moveDown(0.4);
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

/**
 * Retrouve le fichier a passer a PDFKit pour un logo du site.
 *
 * PDFKit ne lit que le JPEG et le PNG, alors que le site sert du WebP : on
 * cherche d'abord une version PNG dans backend/assets, deposee a cote du
 * logo du site. Renvoie null si aucun fichier exploitable n'existe.
 */
function resolveLogoFile(imageUrl) {
  const nom = path.basename(String(imageUrl || ""));
  if (!nom) return null;

  const sansExtension = nom.replace(/\.[^.]+$/, "");

  const candidats = [
    path.join(__dirname, "..", "assets", `${sansExtension}.png`),
    path.join(__dirname, "..", "assets", `${sansExtension}.jpg`),
    path.join(__dirname, "..", "..", "frontend", "public", String(imageUrl).replace(/^\//, "")),
  ];

  return candidats.find((chemin) => /\.(png|jpe?g)$/i.test(chemin) && fs.existsSync(chemin)) || null;
}

/**
 * Logos des organismes associes a la formation (Feebat...). Un logo
 * introuvable ou illisible est ignore : un PDF sans logo vaut mieux qu'une
 * generation en echec.
 */
/**
 * Dessine les logos en haut a droite du bloc de titre, hors du flux : places
 * dans le flux, ils laissaient un bloc flottant a gauche qui empietait sur la
 * section suivante. `hautDepart` est l'ordonnee du haut du titre.
 */
const LOGO_HEIGHT = 46;
const LOGO_GAP = 12;

/**
 * Largeur occupee par les logos, pour reserver la place a droite du titre.
 * Renvoie 0 quand aucun logo n'est exploitable.
 */
function measurePartnerLogos(doc, logos) {
  if (!Array.isArray(logos) || !logos.length) return 0;

  let total = 0;

  for (const logo of logos) {
    const chemin = resolveLogoFile(logo.imageUrl);
    if (!chemin) continue;

    try {
      const image = doc.openImage(chemin);
      total += (image.width / image.height) * LOGO_HEIGHT + LOGO_GAP;
    } catch (error) {
      /* logo illisible : il ne sera pas dessine non plus */
    }
  }

  return total ? total - LOGO_GAP : 0;
}

/**
 * Rangée de logos alignés à gauche, dans le flux : le curseur descend sous eux.
 * Contrairement à drawPartnerLogos, elle ne réserve rien à droite du titre, qui
 * garde toute sa largeur.
 */
function drawLogoRow(doc, logos) {
  if (!Array.isArray(logos) || !logos.length) return;

  const haut = doc.y;
  let x = doc.page.margins.left;

  for (const logo of logos) {
    const chemin = resolveLogoFile(logo.imageUrl);
    if (!chemin) continue;

    try {
      const image = doc.openImage(chemin);
      doc.image(chemin, x, haut, { height: LOGO_HEIGHT });
      x += (image.width / image.height) * LOGO_HEIGHT + LOGO_GAP;
    } catch (error) {
      console.error(`[pdfTheme] Logo illisible, ignoré : ${logo.imageUrl}`, error);
    }
  }

  doc.x = doc.page.margins.left;
  doc.y = haut + LOGO_HEIGHT + 14;
}

function drawPartnerLogos(doc, logos, hautDepart) {
  if (!Array.isArray(logos) || !logos.length) return;

  const hauteur = LOGO_HEIGHT;
  const ecart = LOGO_GAP;
  const droite = doc.page.width - doc.page.margins.right;

  const curseurX = doc.x;
  const curseurY = doc.y;

  const haut = typeof hautDepart === "number" ? hautDepart : curseurY;

  // On dessine de droite a gauche pour rester cale sur la marge droite.
  let x = droite;

  for (const logo of [...logos].reverse()) {
    const chemin = resolveLogoFile(logo.imageUrl);

    if (!chemin) {
      console.warn(`[pdfTheme] Logo introuvable en PNG/JPEG, ignoré : ${logo.imageUrl}`);
      continue;
    }

    try {
      // La largeur reelle depend du ratio : on la calcule pour caler le logo
      // sur sa droite sans deborder de la marge.
      const image = doc.openImage(chemin);
      const largeur = (image.width / image.height) * hauteur;

      x -= largeur;
      doc.image(chemin, x, haut, { height: hauteur });
      x -= ecart;
    } catch (error) {
      console.error(`[pdfTheme] Logo illisible, ignoré : ${logo.imageUrl}`, error);
    }
  }

  // Hors flux : le curseur est restaure, le texte suivant n'est pas decale.
  doc.x = curseurX;
  doc.y = curseurY;
}

module.exports = {
  NAVY,
  BLUE,
  GREEN,
  MUTED,
  PAGE_MARGINS,
  applyPageFrame,
  contentTop,
  drawBulletList,
  drawDocumentTitle,
  drawFactRow,
  drawPageFrame,
  drawParagraph,
  drawPartnerLogos,
  drawLogoRow,
  drawSectionTitle,
  measurePartnerLogos,
  formatDate,
};
