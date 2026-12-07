<?php
/**
 * Enregistrement des bulletins reçus et de leur PDF.
 *
 * Chaque bulletin est un contenu privé « oxbi_bulletin » : il reste
 * consultable dans l'admin même si l'email n'est pas parti. Les PDF
 * contiennent des données personnelles : ils sont rangés dans un dossier
 * fermé au public et ne sont servis qu'aux utilisateurs connectés autorisés.
 */

if (!defined('ABSPATH')) {
    exit;
}

define('OXIDEVE_BULLETIN_POST_TYPE', 'oxbi_bulletin');
/* Qui peut consulter les bulletins : éditeurs et administrateurs. */
define('OXIDEVE_BULLETIN_CAP_VIEW', 'edit_others_posts');

add_action('init', function () {
    register_post_type(OXIDEVE_BULLETIN_POST_TYPE, array(
        'label'               => "Bulletins d'inscription",
        'public'              => false,
        'show_ui'             => false,
        'exclude_from_search' => true,
        'publicly_queryable'  => false,
        'query_var'           => false,
        'rewrite'             => false,
        'supports'            => array('title'),
    ));
});

/** Dossier des PDF, protégé contre l'accès direct. */
function oxideve_bulletin_storage_dir()
{
    $uploads = wp_upload_dir();
    $dir = trailingslashit($uploads['basedir']) . 'oxideve-bulletins';
    if (!is_dir($dir)) {
        wp_mkdir_p($dir);
    }
    if (!file_exists($dir . '/.htaccess')) {
        // Apache 2.2 et 2.4. Sous Nginx ce fichier est ignoré : les noms de
        // fichiers aléatoires restent alors la seule protection.
        @file_put_contents($dir . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
    }
    if (!file_exists($dir . '/index.php')) {
        @file_put_contents($dir . '/index.php', "<?php\n// Silence.\n");
    }
    return $dir;
}

/**
 * Sections du bulletin (titre => libellé => valeur), partagées par l'email,
 * le PDF et l'écran de détail de l'admin.
 */
function oxideve_bulletin_sections(array $b)
{
    $sections = array(
        'Formation' => array(
            'Formation'       => $b['formation'],
            'Catégorie'       => $b['category'],
            'Session'         => $b['session'],
            'Souhait de date' => $b['session_wish'],
            'Connu par'       => $b['source'],
            'Distributeur'    => $b['distributor'],
        ),
        'Commanditaire de la formation' => $b['company'],
    );
    $count = count($b['learners']);
    foreach ($b['learners'] as $index => $learner) {
        $sections[$count > 1 ? 'Apprenant ' . ($index + 1) : 'Apprenant'] = $learner;
    }
    if ($b['message'] !== '') {
        $sections['Message'] = array('Message' => $b['message']);
    }
    return $sections;
}

function oxideve_bulletin_save(array $b)
{
    $id = wp_insert_post(array(
        'post_type'   => OXIDEVE_BULLETIN_POST_TYPE,
        'post_status' => 'publish',
        'post_title'  => $b['formation'] . ' - ' . $b['company']['Raison sociale'],
    ), true);
    if (is_wp_error($id)) {
        return 0;
    }
    update_post_meta($id, '_oxbi_data', $b);
    update_post_meta($id, '_oxbi_mail', 'pending');
    return $id;
}

function oxideve_bulletin_get($id)
{
    $post = get_post($id);
    if (!$post || $post->post_type !== OXIDEVE_BULLETIN_POST_TYPE) {
        return null;
    }
    $data = get_post_meta($id, '_oxbi_data', true);
    return is_array($data) ? $data : null;
}

/** Numéro lisible du bulletin : BI-2027-0042. */
function oxideve_bulletin_number($id)
{
    return sprintf('BI-%s-%04d', get_the_date('Y', $id), $id);
}

/** Écrit le PDF du bulletin et renvoie son chemin, ou '' en cas d'échec. */
function oxideve_bulletin_make_pdf($id, array $b)
{
    $pdf = new Oxideve_Bulletin_Pdf('OXIDEVE - contact@oxideve.com - ' . oxideve_bulletin_number($id));
    $pdf->header(
        "Bulletin d'inscription",
        sprintf('N° %s - reçu le %s', oxideve_bulletin_number($id), get_the_date('d/m/Y à H:i', $id))
    );
    foreach (oxideve_bulletin_sections($b) as $title => $rows) {
        $pdf->section($title, $rows);
    }
    $pdf->paragraph("Le commanditaire a accepté que les informations saisies soient utilisées par OXIDEVE pour traiter cette inscription. Bulletin transmis depuis le formulaire en ligne : " . $b['page']);

    $existing = get_post_meta($id, '_oxbi_pdf', true);
    $name = $existing ? $existing : sprintf('bulletin-%d-%s.pdf', $id, wp_generate_password(16, false, false));
    $path = oxideve_bulletin_storage_dir() . '/' . $name;
    if (@file_put_contents($path, $pdf->output()) === false) {
        return '';
    }
    update_post_meta($id, '_oxbi_pdf', $name);
    return $path;
}

/** Chemin du PDF ; le régénère s'il a disparu du disque. */
function oxideve_bulletin_pdf_path($id)
{
    $name = get_post_meta($id, '_oxbi_pdf', true);
    $path = $name ? oxideve_bulletin_storage_dir() . '/' . basename($name) : '';
    if ($path && file_exists($path)) {
        return $path;
    }
    $b = oxideve_bulletin_get($id);
    return $b ? oxideve_bulletin_make_pdf($id, $b) : '';
}

function oxideve_bulletin_pdf_url($id, $download = false)
{
    return wp_nonce_url(
        add_query_arg(array('action' => 'oxbi_pdf', 'id' => $id, 'dl' => $download ? 1 : 0), admin_url('admin-post.php')),
        'oxbi_pdf_' . $id
    );
}

add_action('admin_post_oxbi_pdf', function () {
    $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
    if (!current_user_can(OXIDEVE_BULLETIN_CAP_VIEW) || !check_admin_referer('oxbi_pdf_' . $id)) {
        wp_die('Accès refusé.', 403);
    }
    $path = oxideve_bulletin_pdf_path($id);
    if (!$path) {
        wp_die('PDF introuvable.', 404);
    }
    $filename = oxideve_bulletin_number($id) . '.pdf';
    nocache_headers();
    header('Content-Type: application/pdf');
    header(sprintf('Content-Disposition: %s; filename="%s"', empty($_GET['dl']) ? 'inline' : 'attachment', $filename));
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
});

add_action('admin_post_oxbi_delete', function () {
    $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
    if (!current_user_can(OXIDEVE_BULLETIN_CAP_VIEW) || !check_admin_referer('oxbi_delete_' . $id)) {
        wp_die('Accès refusé.', 403);
    }
    if (oxideve_bulletin_get($id) !== null) {
        $name = get_post_meta($id, '_oxbi_pdf', true);
        if ($name) {
            @unlink(oxideve_bulletin_storage_dir() . '/' . basename($name));
        }
        wp_delete_post($id, true);
    }
    wp_safe_redirect(admin_url('admin.php?page=oxbi-bulletins&deleted=1'));
    exit;
});
