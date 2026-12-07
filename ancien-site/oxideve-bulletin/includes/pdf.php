<?php
/**
 * Générateur PDF minimal (A4, polices Helvetica standard) pour le bulletin
 * d'inscription. Aucune dépendance : l'hébergement de l'ancien site n'a
 * pas forcément Composer ni d'extension PHP particulière.
 */

if (!defined('ABSPATH')) {
    exit;
}

class Oxideve_Bulletin_Pdf
{
    const W = 595.28;
    const H = 841.89;
    const MARGIN = 48;

    /* Chasses Helvetica (1/1000 em) pour les caractères 32 à 126. */
    private static $widths = array(
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
        556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
        1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
        667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
        333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
        556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    );

    private $pages = array();
    private $stream = '';
    private $y = 0;
    private $footer = '';

    public function __construct($footer = '')
    {
        $this->footer = $footer;
        $this->addPage();
    }

    /** UTF-8 -> Windows-1252, l'encodage des polices PDF standard. */
    private static function enc($text)
    {
        $text = str_replace(array("\r\n", "\r", "\t"), array("\n", "\n", ' '), (string) $text);
        $converted = function_exists('iconv') ? @iconv('UTF-8', 'Windows-1252//TRANSLIT', $text) : false;
        if ($converted === false && function_exists('mb_convert_encoding')) {
            $converted = mb_convert_encoding($text, 'Windows-1252', 'UTF-8');
        }
        // Dernier recours : on retire ce qui n'est pas ASCII plutôt que de casser le PDF.
        return $converted === false ? preg_replace('/[^\x20-\x7E\n]/', '?', $text) : $converted;
    }

    private static function esc($encoded)
    {
        return str_replace(array('\\', '(', ')'), array('\\\\', '\\(', '\\)'), $encoded);
    }

    /** Largeur en points d'une chaîne déjà encodée en Windows-1252. */
    private static function width($encoded, $size, $bold = false)
    {
        $total = 0;
        $length = strlen($encoded);
        for ($i = 0; $i < $length; $i++) {
            $code = ord($encoded[$i]);
            // Lettres accentuées : même chasse que la lettre de base, à peu près 556.
            $total += ($code >= 32 && $code <= 126) ? self::$widths[$code - 32] : 556;
        }
        return $total * $size / 1000 * ($bold ? 1.07 : 1);
    }

    /** Découpe un texte encodé en lignes tenant dans $maxWidth. */
    private static function wrap($encoded, $size, $maxWidth, $bold = false)
    {
        $lines = array();
        foreach (explode("\n", $encoded) as $paragraph) {
            $line = '';
            foreach (explode(' ', $paragraph) as $word) {
                $candidate = $line === '' ? $word : $line . ' ' . $word;
                if ($line !== '' && self::width($candidate, $size, $bold) > $maxWidth) {
                    $lines[] = $line;
                    $line = $word;
                } else {
                    $line = $candidate;
                }
                // Mot plus long que la ligne (email, URL) : coupure forcée.
                while (self::width($line, $size, $bold) > $maxWidth && strlen($line) > 1) {
                    $cut = strlen($line) - 1;
                    while ($cut > 1 && self::width(substr($line, 0, $cut), $size, $bold) > $maxWidth) {
                        $cut--;
                    }
                    $lines[] = substr($line, 0, $cut);
                    $line = substr($line, $cut);
                }
            }
            $lines[] = $line;
        }
        return $lines;
    }

    private static function color($hex)
    {
        $hex = ltrim($hex, '#');
        return sprintf('%.3F %.3F %.3F', hexdec(substr($hex, 0, 2)) / 255, hexdec(substr($hex, 2, 2)) / 255, hexdec(substr($hex, 4, 2)) / 255);
    }

    private function addPage()
    {
        if ($this->stream !== '') {
            $this->pages[] = $this->stream;
        }
        $this->stream = '';
        $this->y = self::H - self::MARGIN;
        if ($this->footer !== '') {
            $this->text(self::MARGIN, 28, $this->footer, 8, false, '#8a96a3');
        }
    }

    private function ensure($height)
    {
        if ($this->y - $height < self::MARGIN + 10) {
            $this->addPage();
        }
    }

    private function text($x, $y, $text, $size, $bold = false, $color = '#1d2733', $encoded = false)
    {
        $value = $encoded ? $text : self::enc($text);
        $this->stream .= sprintf(
            "BT %s rg /%s %.2F Tf %.2F %.2F Td (%s) Tj ET\n",
            self::color($color),
            $bold ? 'F2' : 'F1',
            $size,
            $x,
            $y,
            self::esc($value)
        );
    }

    private function rect($x, $y, $w, $h, $fill)
    {
        $this->stream .= sprintf("%s rg %.2F %.2F %.2F %.2F re f\n", self::color($fill), $x, $y, $w, $h);
    }

    private function line($x1, $y1, $x2, $y2, $color)
    {
        $this->stream .= sprintf("%s RG 0.6 w %.2F %.2F m %.2F %.2F l S\n", self::color($color), $x1, $y1, $x2, $y2);
    }

    /** Bandeau de titre du document. */
    public function header($title, $subtitle)
    {
        $this->rect(0, self::H - 96, self::W, 96, '#0b2a4a');
        $this->rect(0, self::H - 100, self::W, 4, '#1ba1e2');
        $this->text(self::MARGIN, self::H - 44, 'OXIDEVE', 11, true, '#7fd0f5');
        $this->text(self::MARGIN, self::H - 68, $title, 20, true, '#ffffff');
        $this->text(self::MARGIN, self::H - 86, $subtitle, 9.5, false, '#c9d6e3');
        $this->y = self::H - 130;
    }

    /** Titre de section suivi d'un tableau libellé / valeur. */
    public function section($title, array $rows)
    {
        $this->ensure(60);
        $this->rect(self::MARGIN, $this->y - 6, 4, 18, '#1ba1e2');
        $this->text(self::MARGIN + 12, $this->y, $title, 12.5, true, '#0b2a4a');
        $this->y -= 20;

        $labelWidth = 165;
        $valueX = self::MARGIN + $labelWidth;
        $valueWidth = self::W - self::MARGIN - $valueX;
        $size = 9.5;
        $lead = 13;

        foreach ($rows as $label => $value) {
            $value = trim((string) $value) === '' ? '-' : (string) $value;
            $labelLines = self::wrap(self::enc($label), $size, $labelWidth - 14, true);
            $valueLines = self::wrap(self::enc($value), $size, $valueWidth - 8);
            $height = max(count($labelLines), count($valueLines)) * $lead + 8;

            $this->ensure($height);
            $top = $this->y;
            $this->rect(self::MARGIN, $top - $height + 4, $labelWidth - 6, $height, '#f2f6f9');
            $lineY = $top - 7;
            foreach ($labelLines as $text) {
                $this->text(self::MARGIN + 8, $lineY, $text, $size, true, '#33475b', true);
                $lineY -= $lead;
            }
            $lineY = $top - 7;
            foreach ($valueLines as $text) {
                $this->text($valueX, $lineY, $text, $size, false, $value === '-' ? '#a0aab4' : '#1d2733', true);
                $lineY -= $lead;
            }
            $this->line($valueX, $top - $height + 4, self::W - self::MARGIN, $top - $height + 4, '#e1e8ef');
            $this->y -= $height + 2;
        }
        $this->y -= 16;
    }

    /** Paragraphe libre (mentions, consentement). */
    public function paragraph($text, $size = 8.5, $color = '#5b6b7a')
    {
        foreach (self::wrap(self::enc($text), $size, self::W - 2 * self::MARGIN) as $line) {
            $this->ensure($size + 4);
            $this->text(self::MARGIN, $this->y, $line, $size, false, $color, true);
            $this->y -= $size + 4;
        }
        $this->y -= 6;
    }

    /** Document PDF complet, prêt à écrire sur disque. */
    public function output()
    {
        $pages = $this->pages;
        $pages[] = $this->stream;
        $count = count($pages);

        // Objets : 1 catalogue, 2 arbre des pages, 3-4 polices, puis page + contenu.
        $objects = array();
        $kids = array();
        for ($i = 0; $i < $count; $i++) {
            $kids[] = (5 + 2 * $i) . ' 0 R';
        }
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . $count . ' >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
        foreach ($pages as $i => $content) {
            $pageId = 5 + 2 * $i;
            $objects[$pageId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>',
                self::W,
                self::H,
                $pageId + 1
            );
            $objects[$pageId + 1] = '<< /Length ' . strlen($content) . " >>\nstream\n" . $content . "\nendstream";
        }

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = array();
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
        }
        $xref = strlen($pdf);
        $total = count($objects) + 1;
        $pdf .= "xref\n0 " . $total . "\n0000000000 65535 f \n";
        for ($id = 1; $id < $total; $id++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$id]);
        }
        $pdf .= "trailer\n<< /Size " . $total . " /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF";
        return $pdf;
    }
}
