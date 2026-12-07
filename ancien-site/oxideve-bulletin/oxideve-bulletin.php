<?php
/**
 * Plugin Name: OXIDEVE - Bulletin d'inscription
 * Description: Formulaire de bulletin d'inscription : envoi par email, PDF du bulletin et suivi dans l'admin (menu « Bulletins »). Shortcode : [oxideve_bulletin] (option : formation="slug-de-la-formation" pour la présélectionner).
 * Version: 1.2.0
 * Author: OXIDEVE
 * Requires at least: 5.0
 * Requires PHP: 7.2
 * Text Domain: oxideve-bulletin
 */

if (!defined('ABSPATH')) {
    exit;
}

/* Destinataire par défaut, tant qu'aucun n'est saisi dans Bulletins > Réglages. */
if (!defined('OXIDEVE_BULLETIN_TO')) {
    define('OXIDEVE_BULLETIN_TO', 'contact@oxideve.com');
}

define('OXIDEVE_BULLETIN_FILE', __FILE__);
define('OXIDEVE_BULLETIN_VERSION', '1.2.0');
define('OXIDEVE_BULLETIN_MAX_LEARNERS', 5);
/* Un humain met plus de quelques secondes à remplir le bulletin. */
define('OXIDEVE_BULLETIN_MIN_SECONDS', 4);
/* Valeur du choix « aucune de ces dates » dans la liste des sessions. */
define('OXIDEVE_BULLETIN_OTHER_DATE', 'autre');

require_once __DIR__ . '/includes/pdf.php';
require_once __DIR__ . '/includes/storage.php';
require_once __DIR__ . '/includes/admin.php';

add_action('wp_enqueue_scripts', function () {
    wp_register_style('oxideve-bulletin', plugins_url('assets/bulletin.css', __FILE__), array(), OXIDEVE_BULLETIN_VERSION);
    wp_register_script('oxideve-bulletin', plugins_url('assets/bulletin.js', __FILE__), array(), OXIDEVE_BULLETIN_VERSION, true);
});

add_shortcode('oxideve_bulletin', 'oxideve_bulletin_render');

add_action('admin_post_nopriv_oxideve_bulletin', 'oxideve_bulletin_handle');
add_action('admin_post_oxideve_bulletin', 'oxideve_bulletin_handle');

/**
 * Formations et sessions, générées depuis le catalogue du nouveau site par
 * ancien-site/build-plugin.js. Les sessions déjà terminées sont écartées.
 */
function oxideve_bulletin_catalogue()
{
    static $catalogue = null;
    if ($catalogue !== null) {
        return $catalogue;
    }

    $raw = @file_get_contents(__DIR__ . '/data/catalogue.json');
    $data = $raw ? json_decode($raw, true) : null;
    $today = wp_date('Y-m-d');

    $catalogue = array('formations' => array(), 'sessions' => array(), 'generatedAt' => '');
    if (!is_array($data)) {
        return $catalogue;
    }
    $catalogue['generatedAt'] = isset($data['generatedAt']) ? $data['generatedAt'] : '';
    foreach ((array) $data['formations'] as $formation) {
        $catalogue['formations'][$formation['slug']] = $formation;
    }
    foreach ((array) $data['sessions'] as $session) {
        if ($session['endDate'] >= $today && isset($catalogue['formations'][$session['formationSlug']])) {
            $session['label'] = oxideve_bulletin_date_range($session['startDate'], $session['endDate']);
            $catalogue['sessions'][$session['id']] = $session;
        }
    }
    return $catalogue;
}

/** « 19 au 21 janvier 2027 », « 22 janvier 2027 », « 30 janvier au 2 février 2027 ». */
function oxideve_bulletin_date_range($start, $end)
{
    $months = array('', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre');
    list($sy, $sm, $sd) = array_map('intval', explode('-', $start));
    list($ey, $em, $ed) = array_map('intval', explode('-', $end));
    $day = function ($d) {
        return $d === 1 ? '1er' : (string) $d;
    };

    if ($start === $end) {
        return sprintf('%s %s %d', $day($sd), $months[$sm], $sy);
    }
    if ($sy === $ey && $sm === $em) {
        return sprintf('Du %s au %s %s %d', $day($sd), $day($ed), $months[$em], $ey);
    }
    if ($sy === $ey) {
        return sprintf('Du %s %s au %s %s %d', $day($sd), $months[$sm], $day($ed), $months[$em], $ey);
    }
    return sprintf('Du %s %s %d au %s %s %d', $day($sd), $months[$sm], $sy, $day($ed), $months[$em], $ey);
}

/**
 * Champs du bloc commanditaire : nom => [libellé, type, obligatoire, placeholder, autocomplete].
 */
function oxideve_bulletin_company_fields()
{
    return array(
        'company_name'    => array('Raison sociale', 'text', true, "Nom de l'entreprise", 'organization'),
        'siret'           => array('SIRET', 'text', false, '14 chiffres', 'off'),
        'ape'             => array('Code APE', 'text', false, 'Ex : 4321A', 'off'),
        'company_address' => array("Adresse de l'entreprise", 'text', true, 'Adresse complète', 'street-address'),
        'sponsor_name'    => array('Prénom et nom du commanditaire', 'text', true, 'Prénom Nom', 'name'),
        'sponsor_role'    => array('Fonction', 'text', false, "Fonction dans l'entreprise", 'organization-title'),
        'sponsor_email'   => array('Email', 'email', true, 'contact@entreprise.fr', 'email'),
        'sponsor_phone'   => array('Téléphone', 'tel', true, '06 00 00 00 00', 'tel'),
    );
}

function oxideve_bulletin_learner_fields()
{
    return array(
        'name'       => array('Prénom et nom', 'text', true, 'Prénom Nom', 'off'),
        'email'      => array('Email', 'email', false, 'apprenant@entreprise.fr', 'off'),
        'role'       => array('Fonction', 'text', false, "Fonction dans l'entreprise", 'off'),
        'phone'      => array('Téléphone', 'tel', false, '06 00 00 00 00', 'off'),
        'birth_date' => array('Date de naissance', 'date', false, '', 'off'),
    );
}

/** Libellé de champ : le texte et l'astérisque restent sur la même ligne. */
function oxideve_bulletin_label($text, $required)
{
    return '<span class="oxbi-label">' . esc_html($text) . ($required ? ' <abbr title="obligatoire">*</abbr>' : '') . '</span>';
}

function oxideve_bulletin_input($name, $field)
{
    printf(
        '<label class="oxbi-field">%s<input class="oxbi-control" type="%s" name="%s"%s placeholder="%s" autocomplete="%s"></label>',
        oxideve_bulletin_label($field[0], $field[2]),
        esc_attr($field[1]),
        esc_attr($name),
        $field[2] ? ' required' : '',
        esc_attr($field[3]),
        esc_attr($field[4])
    );
}

function oxideve_bulletin_render($atts)
{
    $atts = shortcode_atts(array('formation' => ''), $atts, 'oxideve_bulletin');
    $catalogue = oxideve_bulletin_catalogue();

    // Présélection : slug, ou titre exact de la formation.
    $preselected = '';
    $wanted = sanitize_text_field($atts['formation']);
    foreach ($catalogue['formations'] as $slug => $formation) {
        if ($wanted !== '' && ($slug === $wanted || strcasecmp($formation['title'], $wanted) === 0)) {
            $preselected = $slug;
        }
    }

    wp_enqueue_style('oxideve-bulletin');
    wp_enqueue_script('oxideve-bulletin');
    wp_add_inline_script(
        'oxideve-bulletin',
        'window.OXBI_SESSIONS = ' . wp_json_encode(array_values($catalogue['sessions'])) . ';',
        'before'
    );

    $status = isset($_GET['bi']) ? sanitize_key(wp_unslash($_GET['bi'])) : '';

    ob_start();

    if ($status === 'ok') {
        ?>
        <div class="oxbi oxbi-success" id="oxideve-bulletin" role="status">
            <span class="oxbi-success-icon" aria-hidden="true">&#10003;</span>
            <h3>Bulletin d'inscription envoyé</h3>
            <p><?php echo nl2br(esc_html(oxideve_bulletin_settings()['success_message'])); ?></p>
        </div>
        <?php
        return ob_get_clean();
    }

    $categories = array();
    foreach ($catalogue['formations'] as $slug => $formation) {
        $categories[$formation['category']][$slug] = $formation['title'];
    }

    $action = esc_url(admin_url('admin-post.php'));
    $return = esc_url(remove_query_arg('bi', (is_ssl() ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'] . $_SERVER['REQUEST_URI']));
    ?>
    <form class="oxbi" id="oxideve-bulletin" method="post" action="<?php echo $action; ?>" novalidate>
        <?php if ($status === 'error') : ?>
            <?php $contact = oxideve_bulletin_recipients()[0]; ?>
            <p class="oxbi-alert" role="alert">L'envoi n'a pas abouti. Vérifiez les champs obligatoires puis réessayez, ou écrivez-nous à <a href="mailto:<?php echo esc_attr($contact); ?>"><?php echo esc_html($contact); ?></a>.</p>
        <?php endif; ?>

        <input type="hidden" name="action" value="oxideve_bulletin">
        <input type="hidden" name="return_url" value="<?php echo $return; ?>">
        <input type="hidden" name="rendered_at" value="<?php echo esc_attr(time()); ?>">
        <div class="oxbi-hp" aria-hidden="true">
            <label>Ne pas remplir <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
        </div>

        <fieldset class="oxbi-block">
            <legend class="oxbi-legend"><span class="oxbi-step">1</span> Formation</legend>
            <div class="oxbi-grid">
                <label class="oxbi-field oxbi-wide"><?php echo oxideve_bulletin_label('Formation choisie', true); ?>
                    <select class="oxbi-control oxbi-formation" name="formation" required>
                        <option value="" disabled<?php selected($preselected, ''); ?>>Choisir une formation</option>
                        <?php foreach ($categories as $category => $items) : ?>
                            <optgroup label="<?php echo esc_attr($category); ?>">
                                <?php foreach ($items as $slug => $title) : ?>
                                    <option value="<?php echo esc_attr($slug); ?>"<?php selected($preselected, $slug); ?>><?php echo esc_html($title); ?></option>
                                <?php endforeach; ?>
                            </optgroup>
                        <?php endforeach; ?>
                    </select>
                </label>

                <div class="oxbi-field oxbi-wide oxbi-sessions" role="radiogroup" aria-label="Session">
                    <?php echo oxideve_bulletin_label('Session', true); ?>
                    <p class="oxbi-sessions-hint">Choisissez d'abord une formation pour voir les dates disponibles.</p>
                    <div class="oxbi-session-list"></div>
                    <label class="oxbi-session oxbi-session-other" hidden>
                        <input type="radio" name="session" value="<?php echo esc_attr(OXIDEVE_BULLETIN_OTHER_DATE); ?>" required>
                        <span class="oxbi-session-card">
                            <strong>Aucune de ces dates</strong>
                            <small>Nous vous proposerons une autre session</small>
                        </span>
                    </label>
                </div>

                <label class="oxbi-field oxbi-wide oxbi-wish" hidden><?php echo oxideve_bulletin_label('Période ou lieu souhaités (optionnel)', false); ?>
                    <input class="oxbi-control" type="text" name="session_wish" placeholder="Ex : Toulouse, de préférence en mars">
                </label>

                <label class="oxbi-field"><?php echo oxideve_bulletin_label('Comment avez-vous connu la formation ?', false); ?>
                    <select class="oxbi-control" name="source">
                        <option value="">Sélectionner</option>
                        <option>Distributeur</option>
                        <option>Recherche internet</option>
                        <option>Réseaux sociaux</option>
                        <option>Bouche-à-oreille</option>
                        <option>Déjà client</option>
                        <option>Autre</option>
                    </select>
                </label>
                <label class="oxbi-field"><?php echo oxideve_bulletin_label('Nom du distributeur (optionnel)', false); ?>
                    <input class="oxbi-control" type="text" name="distributor" placeholder="Si vous venez de la part d'un distributeur">
                </label>
            </div>
        </fieldset>

        <fieldset class="oxbi-block">
            <legend class="oxbi-legend"><span class="oxbi-step">2</span> Commanditaire de la formation</legend>
            <div class="oxbi-grid">
                <?php foreach (oxideve_bulletin_company_fields() as $name => $field) {
                    oxideve_bulletin_input($name, $field);
                } ?>
            </div>
        </fieldset>

        <div class="oxbi-learners" data-max="<?php echo esc_attr(OXIDEVE_BULLETIN_MAX_LEARNERS); ?>">
            <fieldset class="oxbi-block oxbi-learner">
                <legend class="oxbi-legend"><span class="oxbi-step">3</span> <span class="oxbi-learner-title">Apprenant</span></legend>
                <div class="oxbi-grid">
                    <?php foreach (oxideve_bulletin_learner_fields() as $name => $field) {
                        oxideve_bulletin_input('learners[0][' . $name . ']', $field);
                    } ?>
                    <label class="oxbi-field oxbi-wide"><?php echo oxideve_bulletin_label("Situation de handicap ou besoin d'adaptation (optionnel)", false); ?>
                        <textarea class="oxbi-control" name="learners[0][disability]" rows="2" placeholder="Précisez les adaptations éventuelles"></textarea>
                    </label>
                </div>
                <button type="button" class="oxbi-btn oxbi-btn-ghost oxbi-remove" hidden>Retirer cet apprenant</button>
            </fieldset>
        </div>
        <button type="button" class="oxbi-btn oxbi-btn-outline oxbi-add">+ Ajouter un apprenant</button>

        <fieldset class="oxbi-block">
            <legend class="oxbi-legend"><span class="oxbi-step">4</span> Message (optionnel)</legend>
            <label class="oxbi-field oxbi-wide">
                <textarea class="oxbi-control" name="message" rows="3" placeholder="Prise en charge OPCO, question particulière..."></textarea>
            </label>
        </fieldset>

        <label class="oxbi-consent">
            <input type="checkbox" name="consent" value="1" required>
            <span>J'accepte que les informations saisies soient utilisées par OXIDEVE pour traiter cette inscription. <abbr title="obligatoire">*</abbr></span>
        </label>

        <p class="oxbi-error" role="alert" hidden></p>
        <div class="oxbi-actions">
            <button type="submit" class="oxbi-btn oxbi-btn-primary oxbi-submit">Envoyer le bulletin d'inscription</button>
            <p class="oxbi-note"><abbr title="obligatoire">*</abbr> champs obligatoires</p>
        </div>
    </form>
    <?php
    return ob_get_clean();
}

function oxideve_bulletin_text($source, $key, $multiline = false)
{
    if (!isset($source[$key]) || !is_string($source[$key])) {
        return '';
    }
    $value = wp_unslash($source[$key]);
    return $multiline ? sanitize_textarea_field($value) : sanitize_text_field($value);
}

function oxideve_bulletin_redirect($url, $status)
{
    wp_safe_redirect(add_query_arg('bi', $status, $url) . '#oxideve-bulletin');
    exit;
}

function oxideve_bulletin_handle()
{
    $return = isset($_POST['return_url']) ? esc_url_raw(wp_unslash($_POST['return_url'])) : '';
    $return = wp_validate_redirect($return, home_url('/'));

    // Robots : champ piège rempli ou formulaire envoyé trop vite -> on fait mine d'avoir réussi.
    $rendered = isset($_POST['rendered_at']) ? (int) $_POST['rendered_at'] : 0;
    if (!empty($_POST['website']) || ($rendered && time() - $rendered < OXIDEVE_BULLETIN_MIN_SECONDS)) {
        oxideve_bulletin_redirect($return, 'ok');
    }

    /*
     * Pas de contrôle de nonce bloquant : avec un cache de page (fréquent
     * sous Elementor), le nonce servi peut être périmé et l'inscription
     * serait perdue. Le champ piège et le délai minimal filtrent les robots.
     */

    $catalogue = oxideve_bulletin_catalogue();

    // Formation et session sont relues dans le catalogue : on n'envoie
    // jamais par mail un intitulé saisi côté navigateur.
    $slug = oxideve_bulletin_text($_POST, 'formation');
    $formation = isset($catalogue['formations'][$slug]) ? $catalogue['formations'][$slug] : null;
    $sessionId = oxideve_bulletin_text($_POST, 'session');
    $session = isset($catalogue['sessions'][$sessionId]) && $formation && $catalogue['sessions'][$sessionId]['formationSlug'] === $slug
        ? $catalogue['sessions'][$sessionId]
        : null;
    $hasSessions = false;
    foreach ($catalogue['sessions'] as $item) {
        $hasSessions = $hasSessions || $item['formationSlug'] === $slug;
    }

    $data = array(
        'session_wish' => oxideve_bulletin_text($_POST, 'session_wish'),
        'source'       => oxideve_bulletin_text($_POST, 'source'),
        'distributor'  => oxideve_bulletin_text($_POST, 'distributor'),
        'message'      => oxideve_bulletin_text($_POST, 'message', true),
    );
    foreach (oxideve_bulletin_company_fields() as $name => $field) {
        $data[$name] = oxideve_bulletin_text($_POST, $name);
    }

    $learners = array();
    $raw = isset($_POST['learners']) && is_array($_POST['learners']) ? $_POST['learners'] : array();
    foreach (array_slice($raw, 0, OXIDEVE_BULLETIN_MAX_LEARNERS) as $item) {
        if (!is_array($item)) {
            continue;
        }
        $learner = array();
        foreach (oxideve_bulletin_learner_fields() as $name => $field) {
            $learner[$name] = oxideve_bulletin_text($item, $name);
        }
        $learner['disability'] = oxideve_bulletin_text($item, 'disability', true);
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $learner['birth_date'], $m)) {
            $learner['birth_date'] = $m[3] . '/' . $m[2] . '/' . $m[1];
        }
        if ($learner['name'] !== '') {
            $learners[] = $learner;
        }
    }

    // Une session est exigée seulement si la formation en propose.
    $sessionOk = $session || $sessionId === OXIDEVE_BULLETIN_OTHER_DATE || !$hasSessions;
    $valid = $formation && $sessionOk && $data['company_name'] !== '' && $data['company_address'] !== ''
        && $data['sponsor_name'] !== '' && is_email($data['sponsor_email']) && $data['sponsor_phone'] !== ''
        && !empty($_POST['consent']) && count($learners) > 0;
    if (!$valid) {
        oxideve_bulletin_redirect($return, 'error');
    }

    $company = array();
    foreach (oxideve_bulletin_company_fields() as $name => $field) {
        $company[$field[0]] = $data[$name];
    }
    $learnerRows = array();
    foreach ($learners as $learner) {
        $row = array();
        foreach (oxideve_bulletin_learner_fields() as $name => $field) {
            $row[$field[0]] = $learner[$name];
        }
        $row['Handicap / adaptation'] = $learner['disability'];
        $learnerRows[] = $row;
    }

    $bulletin = array(
        'formation'    => $formation['title'],
        'category'     => $formation['category'],
        'session'      => $session
            ? sprintf('%s - %s (%s)', $session['city'], $session['label'], $session['mode'])
            : ($hasSessions ? 'Aucune date proposée ne convient - à recontacter' : 'Pas de session programmée - à recontacter'),
        'session_wish' => $data['session_wish'],
        'source'       => $data['source'],
        'distributor'  => $data['distributor'],
        'company'      => $company,
        'learners'     => $learnerRows,
        'message'      => $data['message'],
        'page'         => $return,
    );

    /*
     * On enregistre d'abord : si l'email échoue, le bulletin reste
     * consultable dans Bulletins > Bulletins reçus et rien n'est perdu.
     */
    $id = oxideve_bulletin_save($bulletin);
    $pdfPath = $id ? oxideve_bulletin_make_pdf($id, $bulletin) : '';
    $settings = oxideve_bulletin_settings();
    $attachments = ($pdfPath && $settings['attach_pdf']) ? array($pdfPath) : array();

    $baseHeaders = array('Content-Type: text/html; charset=UTF-8');
    if ($settings['from_email']) {
        $fromName = str_replace(array("\r", "\n", '<', '>', ',', '"'), '', $settings['from_name'] ?: 'OXIDEVE');
        $baseHeaders[] = sprintf('From: %s <%s>', $fromName, $settings['from_email']);
    }

    // 1. Email à l'équipe OXIDEVE.
    $sections = '';
    foreach (oxideve_bulletin_sections($bulletin) as $title => $rows) {
        $sections .= oxideve_bulletin_table($title, $rows);
    }
    $number = $id ? oxideve_bulletin_number($id) : '';
    $html = '<h2 style="font-family:Arial,sans-serif;color:#0b2a4a">Nouveau bulletin d\'inscription' . ($number ? ' ' . esc_html($number) : '') . '</h2>';
    $html .= $sections;
    $html .= '<p style="font-family:Arial,sans-serif;color:#667;font-size:12px">Envoyé depuis ' . esc_html($return) . ' le ' . esc_html(wp_date('d/m/Y à H:i')) . '.';
    if ($id) {
        $html .= ' Retrouvez tous les bulletins dans l\'admin WordPress : <a href="' . esc_url(admin_url('admin.php?page=oxbi-bulletins&view=' . $id)) . '">Bulletins</a>.';
    }
    $html .= '</p>';

    $subject = sprintf(
        'Bulletin d\'inscription - %s%s - %s',
        $formation['title'],
        $session ? ' - ' . $session['city'] . ' ' . $session['label'] : '',
        $data['company_name']
    );
    $headers = $baseHeaders;
    $headers[] = sprintf('Reply-To: %s <%s>', str_replace(array("\r", "\n", '<', '>', ',', '"'), '', $data['sponsor_name']), $data['sponsor_email']);

    $sent = wp_mail(oxideve_bulletin_recipients(), wp_specialchars_decode($subject, ENT_QUOTES), $html, $headers, $attachments);
    if ($id) {
        update_post_meta($id, '_oxbi_mail', $sent ? 'sent' : 'failed');
    }

    // 2. Accusé de réception au commanditaire, si activé.
    if ($settings['copy_sponsor']) {
        $copy = '<p style="font-family:Arial,sans-serif;font-size:14px">Bonjour ' . esc_html($data['sponsor_name']) . ',</p>';
        $copy .= '<p style="font-family:Arial,sans-serif;font-size:14px">Nous avons bien reçu votre bulletin d\'inscription. L\'équipe OXIDEVE revient vers vous rapidement pour confirmer l\'inscription. Vous trouverez ci-dessous le récapitulatif de votre demande.</p>';
        $copy .= $sections;
        $copy .= '<p style="font-family:Arial,sans-serif;font-size:14px">L\'équipe OXIDEVE</p>';
        $copyHeaders = $baseHeaders;
        $copyHeaders[] = 'Reply-To: OXIDEVE <' . oxideve_bulletin_recipients()[0] . '>';
        wp_mail($data['sponsor_email'], 'Votre bulletin d\'inscription OXIDEVE - ' . $formation['title'], $copy, $copyHeaders, $attachments);
    }

    // Enregistré mais pas envoyé : l'équipe le verra dans l'admin, inutile d'inquiéter le client.
    oxideve_bulletin_redirect($return, ($sent || $id) ? 'ok' : 'error');
}

function oxideve_bulletin_table($title, $rows)
{
    $out = '<h3 style="font-family:Arial,sans-serif;color:#0b2a4a;margin:20px 0 6px">' . esc_html($title) . '</h3>';
    $out .= '<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;min-width:420px">';
    foreach ($rows as $label => $value) {
        $out .= '<tr><td style="border:1px solid #dde3ea;background:#f4f7fa;font-weight:bold;width:200px;vertical-align:top">' . esc_html($label) . '</td>';
        $out .= '<td style="border:1px solid #dde3ea">' . ($value === '' ? '<span style="color:#999">-</span>' : nl2br(esc_html($value))) . '</td></tr>';
    }
    return $out . '</table>';
}
