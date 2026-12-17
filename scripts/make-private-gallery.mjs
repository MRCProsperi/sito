// Sets up password-protected galleries on the Apache/PHP hosting. Runs before every build (npm "prebuild"), after make-gallery.
// Albums listed in content/config/gallery-private.json ("stagione/album") are served only through public/riservata/gate.php:
//   - writes public/riservata/gate.php (copy of scripts/private-gallery/gate.php) and _config.php (password hash, from GALLERY_PASSWORD in .env.local)
//   - rewrites the block between "# BEGIN private-gallery" and "# END private-gallery" in public/.htaccess
// With no private albums it removes all of it.
import fs from "node:fs";
import crypto from "node:crypto";

const HTACCESS = "public/.htaccess";
const DIR = "public/riservata";
const BEGIN = "# BEGIN private-gallery";
const END = "# END private-gallery";

function loadEnvFile(file) {
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
        if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
}
loadEnvFile(".env.local");

const cfgFile = "content/config/gallery-private.json";
const albums = fs.existsSync(cfgFile) ? (JSON.parse(fs.readFileSync(cfgFile, "utf8")).albums || []) : [];
const bad = albums.filter((a) => !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(a));
if (bad.length) { console.error(`[private-gallery] nome album non valido (usa "stagione/album"): ${bad.join(", ")}`); process.exit(1); }

let rules = [];
if (albums.length) {
    // Password: GALLERY_PASSWORD_<ALBUM> (es. GALLERY_PASSWORD_SCOIATTOLI per "2026-27/scoiattoli") oppure, in mancanza, GALLERY_PASSWORD
    const keyOf = (a) => "GALLERY_PASSWORD_" + a.split("/")[1].toUpperCase().replace(/[^A-Z0-9]/g, "_");
    const passwords = {};
    for (const a of albums) {
        const pw = process.env[keyOf(a)] || process.env.GALLERY_PASSWORD;
        if (!pw) { console.error(`[private-gallery] manca ${keyOf(a)} (o GALLERY_PASSWORD) in .env.local per l'album ${a}`); process.exit(1); }
        passwords[a] = pw;
    }
    const salt = "vv-gallery-v1|";
    const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
    const hashes = albums.map((a) => `'${a}' => '${sha(salt + passwords[a])}'`).join(", ");
    const secret = sha("secret|" + albums.map((a) => a + ":" + passwords[a]).join("|"));
    fs.mkdirSync(DIR, { recursive: true });
    fs.copyFileSync("scripts/private-gallery/gate.php", `${DIR}/gate.php`);
    fs.writeFileSync(`${DIR}/_config.php`, `<?php\nreturn array('salt' => '${salt}', 'albums' => array(${hashes}), 'secret' => '${secret}');\n`);
    fs.writeFileSync(`${DIR}/.htaccess`, "Options -Indexes\n");
    const pages = albums.join("|");
    rules = [
        `RewriteRule ^(gallery/(${pages})(/.*)?)$ riservata/gate.php?p=$1 [L,QSA]`,
        "RewriteRule ^(galleria-privata/.*)$ riservata/gate.php?p=$1 [L,QSA]",
    ];
} else {
    fs.rmSync(DIR, { recursive: true, force: true });
}

const ht = fs.readFileSync(HTACCESS, "utf8");
const nl = ht.includes("\r\n") ? "\r\n" : "\n";
const re = new RegExp(`${BEGIN}[\\s\\S]*?${END}`);
if (!re.test(ht)) { console.error(`[private-gallery] mancano i marcatori ${BEGIN} / ${END} in ${HTACCESS}`); process.exit(1); }
const next = ht.replace(re, () => [BEGIN, ...rules, END].join(nl));
if (next !== ht) fs.writeFileSync(HTACCESS, next);
console.log(`[private-gallery] ${albums.length} album riservati.`);
