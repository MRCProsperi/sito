<?php
// Gate for password-protected galleries (Aruba shared hosting, PHP 5.3 compatible).
// .htaccess sends every request for a private album (pages and photos) here as ?p=<path>.
// Not logged in -> login page (pages) or 403 (photos). Logged in -> the real file is served.
$cfg = require dirname(__FILE__) . '/_config.php';
$root = realpath(dirname(__FILE__) . '/..');

function vv_eq($a, $b) {
    if (strlen($a) !== strlen($b)) return false;
    $r = 0;
    for ($i = 0; $i < strlen($a); $i++) $r |= ord($a[$i]) ^ ord($b[$i]);
    return $r === 0;
}
function vv_path($p) {
    $p = trim((string)$p, '/');
    if ($p === '' || !preg_match('#^[A-Za-z0-9_\-/.]+$#', $p) || strpos($p, '..') !== false) return '';
    if (strpos($p, 'gallery/') !== 0 && strpos($p, 'galleria-privata/') !== 0) return '';
    return $p;
}
// "stagione/album" a cui appartiene il percorso (gallery/<stagione>/<album>/... oppure galleria-privata/<stagione>/<album>/...)
function vv_album($p) {
    $parts = explode('/', $p);
    if (count($parts) < 3) return '';
    return $parts[1] . '/' . $parts[2];
}
function vv_login($next, $error) {
    header('HTTP/1.1 401 Unauthorized');
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    $n = htmlspecialchars('/' . $next, ENT_QUOTES, 'UTF-8');
    $e = $error ? '<p class="err">Password non corretta. Riprova.</p>' : '';
    echo <<<HTML
<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Galleria riservata - Virtus Velletri</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#1f325a;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f325a}
.card{width:100%;max-width:400px;background:#fff;border-radius:20px;padding:36px 28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.3);border-top:6px solid #f7a211}
img{width:84px;height:84px;object-fit:contain;margin-bottom:8px}h1{margin:0 0 8px;font-size:22px;text-transform:uppercase;letter-spacing:.02em}
p{margin:0 0 20px;color:#555;font-size:15px;line-height:1.45}.err{color:#b91c1c;font-weight:700;margin-bottom:14px}
input[type=password]{width:100%;padding:14px 16px;font-size:16px;border:2px solid #d8dde8;border-radius:12px;margin-bottom:14px}
input[type=password]:focus{outline:none;border-color:#f7a211}
button{width:100%;padding:14px;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#fff;background:#1f325a;border:0;border-radius:12px;cursor:pointer}
button:hover{background:#f7a211;color:#1f325a}a{display:inline-block;margin-top:18px;font-size:13px;font-weight:700;color:#1f325a}
</style></head><body><main class="card">
<img src="/images/logo.png" alt="Virtus Velletri">
<h1>Galleria riservata</h1>
<p>Questo album &egrave; riservato ai tesserati e alle famiglie. Inserisci la password che ti ha dato la societ&agrave;.</p>
$e
<form method="post" action="/riservata/gate.php">
<input type="hidden" name="next" value="$n">
<input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required>
<button type="submit">Entra</button>
</form>
<a href="/gallery/">&larr; Torna alle gallerie</a>
</main></body></html>
HTML;
    exit;
}

function vv_token($cfg, $album) { return hash_hmac('sha256', $album, $cfg['secret']); }
function vv_cookie($album) { return 'vv_r_' . substr(sha1($album), 0, 10); }

// login form submitted
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $next = vv_path(isset($_POST['next']) ? $_POST['next'] : '');
    if ($next === '') { header('HTTP/1.1 400 Bad Request'); exit; }
    $album = vv_album($next);
    $pw = isset($_POST['password']) ? (string)$_POST['password'] : '';
    if (isset($cfg['albums'][$album]) && vv_eq($cfg['albums'][$album], hash('sha256', $cfg['salt'] . $pw))) {
        setcookie(vv_cookie($album), vv_token($cfg, $album), time() + 60 * 60 * 24 * 30, '/', '', true, true);
        header('Location: /' . $next);
        exit;
    }
    sleep(1); // slow down guessing
    vv_login($next, true);
}

$p = vv_path(isset($_GET['p']) ? $_GET['p'] : '');
if ($p === '') { header('HTTP/1.1 404 Not Found'); exit; }

$album = vv_album($p);
if (!isset($cfg['albums'][$album])) { header('HTTP/1.1 404 Not Found'); exit; }
$cname = vv_cookie($album);
$authed = isset($_COOKIE[$cname]) && vv_eq(vv_token($cfg, $album), (string)$_COOKIE[$cname]);
if (!$authed) {
    if (strpos($p, 'galleria-privata/') === 0) { header('HTTP/1.1 403 Forbidden'); exit; }
    vv_login($p, false);
}

$file = realpath($root . '/' . $p);
if ($file !== false && is_dir($file)) $file = realpath($file . '/index.html');
if ($file === false || !is_file($file) || strpos($file, $root) !== 0) { header('HTTP/1.1 404 Not Found'); exit; }

$types = array('html' => 'text/html; charset=utf-8', 'txt' => 'text/plain; charset=utf-8', 'json' => 'application/json', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'js' => 'application/javascript', 'css' => 'text/css');
$ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
header('Content-Type: ' . (isset($types[$ext]) ? $types[$ext] : 'application/octet-stream'));
header('Content-Length: ' . filesize($file));
header('Cache-Control: private, max-age=3600');
header('X-Robots-Tag: noindex, nofollow');
readfile($file);
