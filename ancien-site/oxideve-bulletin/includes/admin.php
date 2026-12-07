<?php
/**
 * Administration : réglages (destinataires, copie au client...) et
 * consultation des bulletins reçus avec leur PDF.
 */

if (!defined('ABSPATH')) {
    exit;
}

/* ------------------------------------------------------------------ */
/* Réglages                                                            */
/* ------------------------------------------------------------------ */

function oxideve_bulletin_default_settings()
{
    return array(
        'recipients'      => OXIDEVE_BULLETIN_TO,
        'from_name'       => '',
        'from_email'      => '',
        'attach_pdf'      => 1,
        'copy_sponsor'    => 0,
        'success_message' => "Merci, votre bulletin a bien été transmis à l'équipe OXIDEVE. Nous revenons vers vous rapidement pour confirmer l'inscription.",
    );
}

function oxideve_bulletin_settings()
{
    $saved = get_option('oxbi_settings', array());
    return wp_parse_args(is_array($saved) ? $saved : array(), oxideve_bulletin_default_settings());
}

/** Adresses valides des destinataires ; jamais vide. */
function oxideve_bulletin_recipients()
{
    $settings = oxideve_bulletin_settings();
    $emails = array_filter(array_map('trim', preg_split('/[\s,;]+/', (string) $settings['recipients'])), 'is_email');
    return $emails ? array_values(array_unique($emails)) : array(OXIDEVE_BULLETIN_TO);
}

function oxideve_bulletin_sanitize_settings($input)
{
    $input = is_array($input) ? $input : array();
    $defaults = oxideve_bulletin_default_settings();

    $raw = isset($input['recipients']) ? (string) $input['recipients'] : '';
    $valid = array();
    $invalid = array();
    foreach (array_filter(array_map('trim', preg_split('/[\s,;]+/', $raw))) as $email) {
        if (is_email($email)) {
            $valid[] = sanitize_email($email);
        } else {
            $invalid[] = $email;
        }
    }
    if ($invalid) {
        add_settings_error('oxbi_settings', 'oxbi_invalid', 'Adresses ignorées car invalides : ' . esc_html(implode(', ', $invalid)));
    }
    if (!$valid) {
        add_settings_error('oxbi_settings', 'oxbi_empty', 'Aucun destinataire valide : ' . OXIDEVE_BULLETIN_TO . ' est conservé.');
        $valid = array(OXIDEVE_BULLETIN_TO);
    }

    $fromEmail = isset($input['from_email']) ? sanitize_email($input['from_email']) : '';
    $message = isset($input['success_message']) ? sanitize_textarea_field($input['success_message']) : '';

    return array(
        'recipients'      => implode("\n", array_unique($valid)),
        'from_name'       => isset($input['from_name']) ? sanitize_text_field($input['from_name']) : '',
        'from_email'      => is_email($fromEmail) ? $fromEmail : '',
        'attach_pdf'      => empty($input['attach_pdf']) ? 0 : 1,
        'copy_sponsor'    => empty($input['copy_sponsor']) ? 0 : 1,
        'success_message' => $message !== '' ? $message : $defaults['success_message'],
    );
}

add_action('admin_init', function () {
    register_setting('oxbi_settings_group', 'oxbi_settings', array(
        'sanitize_callback' => 'oxideve_bulletin_sanitize_settings',
        'default'           => oxideve_bulletin_default_settings(),
    ));
});

/* ------------------------------------------------------------------ */
/* Menus                                                               */
/* ------------------------------------------------------------------ */

add_action('admin_menu', function () {
    add_menu_page(
        "Bulletins d'inscription",
        'Bulletins',
        OXIDEVE_BULLETIN_CAP_VIEW,
        'oxbi-bulletins',
        'oxideve_bulletin_admin_list',
        'dashicons-clipboard',
        26
    );
    add_submenu_page('oxbi-bulletins', "Bulletins d'inscription", 'Bulletins reçus', OXIDEVE_BULLETIN_CAP_VIEW, 'oxbi-bulletins', 'oxideve_bulletin_admin_list');
    add_submenu_page('oxbi-bulletins', 'Réglages du bulletin', 'Réglages', 'manage_options', 'oxbi-settings', 'oxideve_bulletin_admin_settings');
});

add_action('admin_enqueue_scripts', function ($hook) {
    if (strpos($hook, 'oxbi-') !== false) {
        wp_enqueue_style('oxideve-bulletin-admin', plugins_url('assets/admin.css', OXIDEVE_BULLETIN_FILE), array(), OXIDEVE_BULLETIN_VERSION);
    }
});

/* Lien « Réglages » dans la liste des extensions. */
add_filter('plugin_action_links_' . plugin_basename(OXIDEVE_BULLETIN_FILE), function ($links) {
    array_unshift($links, '<a href="' . esc_url(admin_url('admin.php?page=oxbi-settings')) . '">Réglages</a>');
    return $links;
});

/* ------------------------------------------------------------------ */
/* Écran Réglages                                                      */
/* ------------------------------------------------------------------ */

function oxideve_bulletin_admin_settings()
{
    if (!current_user_can('manage_options')) {
        return;
    }
    $s = oxideve_bulletin_settings();
    $catalogue = oxideve_bulletin_catalogue();
    ?>
    <div class="wrap oxbi-admin">
        <h1>Réglages du bulletin d'inscription</h1>
        <?php
        // Sans argument : affiche aussi « Réglages enregistrés », rangé par WordPress sous « general ».
        settings_errors();
        ?>

        <form method="post" action="options.php">
            <?php settings_fields('oxbi_settings_group'); ?>

            <div class="oxbi-card">
                <h2>Réception des bulletins</h2>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="oxbi-recipients">Destinataires</label></th>
                        <td>
                            <textarea id="oxbi-recipients" name="oxbi_settings[recipients]" rows="4" class="large-text code"><?php echo esc_textarea($s['recipients']); ?></textarea>
                            <p class="description">Une adresse par ligne. Chaque bulletin reçu leur est envoyé.</p>
                        </td>
                    </tr>
                    <tr>
                        <th scope="row">Pièce jointe</th>
                        <td>
                            <label><input type="checkbox" name="oxbi_settings[attach_pdf]" value="1"<?php checked($s['attach_pdf'], 1); ?>> Joindre le bulletin en PDF à l'email</label>
                        </td>
                    </tr>
                    <tr>
                        <th scope="row">Copie au client</th>
                        <td>
                            <label><input type="checkbox" name="oxbi_settings[copy_sponsor]" value="1"<?php checked($s['copy_sponsor'], 1); ?>> Envoyer un accusé de réception au commanditaire, avec son bulletin</label>
                        </td>
                    </tr>
                </table>
            </div>

            <div class="oxbi-card">
                <h2>Expéditeur</h2>
                <p class="description">Laisser vide pour garder l'expéditeur par défaut de WordPress. L'adresse doit appartenir au domaine du site, sinon les emails risquent de finir en spam.</p>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="oxbi-from-name">Nom</label></th>
                        <td><input id="oxbi-from-name" type="text" name="oxbi_settings[from_name]" value="<?php echo esc_attr($s['from_name']); ?>" class="regular-text" placeholder="OXIDEVE"></td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="oxbi-from-email">Adresse</label></th>
                        <td><input id="oxbi-from-email" type="email" name="oxbi_settings[from_email]" value="<?php echo esc_attr($s['from_email']); ?>" class="regular-text" placeholder="contact@oxideve.com"></td>
                    </tr>
                </table>
            </div>

            <div class="oxbi-card">
                <h2>Formulaire</h2>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="oxbi-success">Message de confirmation</label></th>
                        <td>
                            <textarea id="oxbi-success" name="oxbi_settings[success_message]" rows="3" class="large-text"><?php echo esc_textarea($s['success_message']); ?></textarea>
                            <p class="description">Affiché au visiteur après l'envoi.</p>
                        </td>
                    </tr>
                </table>
            </div>

            <?php submit_button('Enregistrer les réglages'); ?>
        </form>

        <div class="oxbi-card">
            <h2>Utilisation</h2>
            <p>Insérer le formulaire dans une page (widget « Shortcode » d'Elementor) :</p>
            <p><code>[oxideve_bulletin]</code> &nbsp; ou, pour présélectionner une formation : &nbsp; <code>[oxideve_bulletin formation="qualipv-36-generateur-photovoltaique-electricite"]</code></p>
            <p class="description">
                Catalogue intégré : <?php echo count($catalogue['formations']); ?> formations,
                <?php echo count($catalogue['sessions']); ?> sessions à venir
                (données du <?php echo esc_html($catalogue['generatedAt'] ? date_i18n('d/m/Y', strtotime($catalogue['generatedAt'])) : '?'); ?>).
                Les dates se mettent à jour en réinstallant une nouvelle version de l'extension.
            </p>
        </div>
    </div>
    <?php
}

/* ------------------------------------------------------------------ */
/* Écran Bulletins reçus                                               */
/* ------------------------------------------------------------------ */

function oxideve_bulletin_mail_badge($id)
{
    $status = get_post_meta($id, '_oxbi_mail', true);
    if ($status === 'sent') {
        return '<span class="oxbi-badge oxbi-badge-ok">Email envoyé</span>';
    }
    if ($status === 'failed') {
        return '<span class="oxbi-badge oxbi-badge-ko" title="WordPress n\'a pas pu envoyer l\'email. Le bulletin est bien enregistré ici.">Email non envoyé</span>';
    }
    return '<span class="oxbi-badge">En cours</span>';
}

function oxideve_bulletin_admin_list()
{
    if (!current_user_can(OXIDEVE_BULLETIN_CAP_VIEW)) {
        return;
    }

    $viewId = isset($_GET['view']) ? absint($_GET['view']) : 0;
    if ($viewId) {
        oxideve_bulletin_admin_detail($viewId);
        return;
    }

    $search = isset($_GET['s']) ? sanitize_text_field(wp_unslash($_GET['s'])) : '';
    $paged = max(1, isset($_GET['paged']) ? absint($_GET['paged']) : 1);
    $query = new WP_Query(array(
        'post_type'      => OXIDEVE_BULLETIN_POST_TYPE,
        'post_status'    => 'publish',
        'posts_per_page' => 20,
        'paged'          => $paged,
        's'              => $search,
        'orderby'        => 'date',
        'order'          => 'DESC',
    ));
    ?>
    <div class="wrap oxbi-admin">
        <h1 class="wp-heading-inline">Bulletins d'inscription reçus</h1>
        <?php if (current_user_can('manage_options')) : ?>
            <a href="<?php echo esc_url(admin_url('admin.php?page=oxbi-settings')); ?>" class="page-title-action">Réglages</a>
        <?php endif; ?>
        <hr class="wp-header-end">

        <?php if (!empty($_GET['deleted'])) : ?>
            <div class="notice notice-success is-dismissible"><p>Bulletin supprimé.</p></div>
        <?php endif; ?>

        <form method="get" class="oxbi-search">
            <input type="hidden" name="page" value="oxbi-bulletins">
            <p class="search-box">
                <label class="screen-reader-text" for="oxbi-search">Rechercher</label>
                <input type="search" id="oxbi-search" name="s" value="<?php echo esc_attr($search); ?>" placeholder="Formation ou entreprise">
                <button class="button">Rechercher</button>
            </p>
        </form>

        <p class="oxbi-recipients-hint">
            Les nouveaux bulletins sont envoyés à : <strong><?php echo esc_html(implode(', ', oxideve_bulletin_recipients())); ?></strong>
        </p>

        <table class="wp-list-table widefat fixed striped oxbi-table">
            <thead>
                <tr>
                    <th class="oxbi-col-date">Reçu le</th>
                    <th>Formation</th>
                    <th>Session</th>
                    <th>Entreprise</th>
                    <th class="oxbi-col-num">Apprenants</th>
                    <th class="oxbi-col-status">Email</th>
                    <th class="oxbi-col-actions">PDF</th>
                </tr>
            </thead>
            <tbody>
            <?php if (!$query->have_posts()) : ?>
                <tr><td colspan="7" class="oxbi-empty"><?php echo $search ? 'Aucun bulletin ne correspond à la recherche.' : 'Aucun bulletin reçu pour le moment.'; ?></td></tr>
            <?php endif; ?>
            <?php foreach ($query->posts as $post) :
                $b = oxideve_bulletin_get($post->ID);
                if (!$b) {
                    continue;
                }
                $detail = admin_url('admin.php?page=oxbi-bulletins&view=' . $post->ID);
                $delete = wp_nonce_url(admin_url('admin-post.php?action=oxbi_delete&id=' . $post->ID), 'oxbi_delete_' . $post->ID);
                ?>
                <tr>
                    <td>
                        <strong><?php echo esc_html(get_the_date('d/m/Y', $post)); ?></strong><br>
                        <span class="oxbi-muted"><?php echo esc_html(get_the_date('H:i', $post)); ?> - <?php echo esc_html(oxideve_bulletin_number($post->ID)); ?></span>
                    </td>
                    <td>
                        <a class="row-title" href="<?php echo esc_url($detail); ?>"><?php echo esc_html($b['formation']); ?></a>
                        <div class="row-actions">
                            <span><a href="<?php echo esc_url($detail); ?>">Détail</a> | </span>
                            <span class="trash"><a href="<?php echo esc_url($delete); ?>" onclick="return confirm('Supprimer définitivement ce bulletin et son PDF ?');">Supprimer</a></span>
                        </div>
                    </td>
                    <td><?php echo esc_html($b['session']); ?></td>
                    <td>
                        <?php echo esc_html($b['company']['Raison sociale']); ?><br>
                        <span class="oxbi-muted"><?php echo esc_html($b['company']['Prénom et nom du commanditaire']); ?></span>
                    </td>
                    <td class="oxbi-col-num"><?php echo count($b['learners']); ?></td>
                    <td><?php echo oxideve_bulletin_mail_badge($post->ID); ?></td>
                    <td>
                        <a class="button button-small" href="<?php echo esc_url(oxideve_bulletin_pdf_url($post->ID)); ?>" target="_blank" rel="noopener">Voir</a>
                        <a class="button button-small" href="<?php echo esc_url(oxideve_bulletin_pdf_url($post->ID, true)); ?>" title="Télécharger"><span class="dashicons dashicons-download"></span></a>
                    </td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>

        <?php
        if ($query->max_num_pages > 1) {
            echo '<div class="tablenav"><div class="tablenav-pages">';
            echo paginate_links(array(
                'base'    => add_query_arg('paged', '%#%'),
                'format'  => '',
                'current' => $paged,
                'total'   => $query->max_num_pages,
            ));
            echo '</div></div>';
        }
        ?>
    </div>
    <?php
}

function oxideve_bulletin_admin_detail($id)
{
    $b = oxideve_bulletin_get($id);
    $back = admin_url('admin.php?page=oxbi-bulletins');
    if (!$b) {
        echo '<div class="wrap"><h1>Bulletin introuvable</h1><p><a href="' . esc_url($back) . '">&larr; Retour à la liste</a></p></div>';
        return;
    }
    $delete = wp_nonce_url(admin_url('admin-post.php?action=oxbi_delete&id=' . $id), 'oxbi_delete_' . $id);
    $sponsorEmail = $b['company']['Email'];
    ?>
    <div class="wrap oxbi-admin">
        <p><a href="<?php echo esc_url($back); ?>">&larr; Tous les bulletins</a></p>
        <h1 class="wp-heading-inline"><?php echo esc_html(oxideve_bulletin_number($id)); ?></h1>
        <?php echo oxideve_bulletin_mail_badge($id); ?>
        <hr class="wp-header-end">

        <div class="oxbi-detail-actions">
            <a class="button button-primary" href="<?php echo esc_url(oxideve_bulletin_pdf_url($id)); ?>" target="_blank" rel="noopener">Voir le PDF</a>
            <a class="button" href="<?php echo esc_url(oxideve_bulletin_pdf_url($id, true)); ?>">Télécharger le PDF</a>
            <?php if (is_email($sponsorEmail)) : ?>
                <a class="button" href="mailto:<?php echo esc_attr($sponsorEmail); ?>?subject=<?php echo rawurlencode('Votre inscription - ' . $b['formation']); ?>">Écrire au commanditaire</a>
            <?php endif; ?>
            <a class="button oxbi-button-danger" href="<?php echo esc_url($delete); ?>" onclick="return confirm('Supprimer définitivement ce bulletin et son PDF ?');">Supprimer</a>
        </div>

        <p class="oxbi-muted">Reçu le <?php echo esc_html(get_the_date('d/m/Y à H:i', $id)); ?> depuis <?php echo esc_html($b['page']); ?></p>

        <?php foreach (oxideve_bulletin_sections($b) as $title => $rows) : ?>
            <div class="oxbi-card">
                <h2><?php echo esc_html($title); ?></h2>
                <table class="widefat striped oxbi-detail">
                    <?php foreach ($rows as $label => $value) : ?>
                        <tr>
                            <th scope="row"><?php echo esc_html($label); ?></th>
                            <td><?php echo $value === '' ? '<span class="oxbi-muted">-</span>' : nl2br(esc_html($value)); ?></td>
                        </tr>
                    <?php endforeach; ?>
                </table>
            </div>
        <?php endforeach; ?>
    </div>
    <?php
}
