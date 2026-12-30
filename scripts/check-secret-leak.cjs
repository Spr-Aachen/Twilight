/* Fails when secrets leak into the static build.
 *
 * Astro inlines every prop of a `client:*` component into the generated HTML, so anything secret passed to such a component ends up publicly readable.
 * Encrypted posts must never expose their frontmatter `password` in generated output.
 */

const { existsSync, readdirSync, readFileSync } = require('fs');
const { join } = require('path');

// Frontmatter fields that must never reach the client (see src/content.config.ts)
const SECRET_KEYS = ['password'];
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.mjs', '.json', '.xml']);

function walkFiles(dir, extensions, files = []) {
    if (!existsSync(dir)) return files;

    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(fullPath, extensions, files);
        } else if ([...extensions].some((ext) => entry.name.endsWith(ext))) {
            files.push(fullPath);
        }
    }
    return files;
}

// Astro escapes some characters in HTML attributes, so unescape before matching.
function decodeHtmlEntities(raw) {
    return raw
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&#x27;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}

/**
 * @param {string} dir Build output directory to scan.
 * @returns {string[]} One human-readable line per detected leak.
 */
function findSerializedSecrets(dir) {
    const leaks = [];

    for (const file of walkFiles(dir, TEXT_EXTENSIONS)) {
        const content = readFileSync(file, 'utf8');

        if (file.endsWith('.html')) {
            for (const match of content.matchAll(/<astro-island\b[^>]*\bprops="([^"]*)"/g)) {
                const props = decodeHtmlEntities(match[1]);

                for (const key of SECRET_KEYS) {
                    const leaked = new RegExp(`"${key}":\\[0,"([^"]+)"`).exec(props);
                    if (leaked) {
                        leaks.push(`${file}: ${key} "${leaked[1]}"`);
                    }
                }
            }

            if (/data-encrypted="U2FsdGVkX1[^"]*"/.test(content)) {
                leaks.push(`${file}: legacy CryptoJS payload found`);
            }
        }
    }

    return leaks;
}

module.exports = { findSerializedSecrets };

if (require.main === module) {
    const dir = process.argv[2] || 'dist';
    const leaks = findSerializedSecrets(dir);

    if (leaks.length > 0) {
        console.error(`❌ Found ${leaks.length} secret(s) leaked into build output:`);
        leaks.forEach((leak) => console.error(`   ${leak}`));
        console.error('   Keep secrets out of client props; encrypted post passwords must never be serialized.');
        process.exit(1);
    }

    console.log(`🔒 No leaked secrets found in ${dir}`);
}