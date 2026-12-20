/* Fails when a frontmatter secret is serialized into hydrated island props.
 *
 * Astro inlines every prop of a `client:*` component into the generated HTML,
 * so anything secret passed to such a component ends up publicly readable.
 * This guards the build output against regressions of that class of leak.
 */

const { readdirSync, readFileSync } = require('fs');
const { join } = require('path');

// Frontmatter fields that must never reach the client (see src/content.config.ts)
const SECRET_KEYS = ['password'];

function walkHtmlFiles(dir, files = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
            walkHtmlFiles(fullPath, files);
        } else if (entry.name.endsWith('.html')) {
            files.push(fullPath);
        }
    }
    return files;
}

// Astro escapes the JSON props attribute, so unescape before matching.
function decodeProps(raw) {
    return raw
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
}

/**
 * @param {string} dir Build output directory to scan.
 * @returns {string[]} One human-readable line per detected leak.
 */
function findSerializedSecrets(dir) {
    const leaks = [];

    for (const file of walkHtmlFiles(dir)) {
        const html = readFileSync(file, 'utf8');

        for (const match of html.matchAll(/<astro-island\b[^>]*\bprops="([^"]*)"/g)) {
            const props = decodeProps(match[1]);

            for (const key of SECRET_KEYS) {
                const leaked = new RegExp(`"${key}":\\[0,"([^"]+)"`).exec(props);
                if (leaked) {
                    leaks.push(`${file}: ${key} "${leaked[1]}"`);
                }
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
        console.error(`❌ Found ${leaks.length} secret(s) serialized into client props:`);
        leaks.forEach((leak) => console.error(`   ${leak}`));
        console.error('   Only whitelist-safe fields may be passed to hydrated components (see getSortedPostsList).');
        process.exit(1);
    }

    console.log(`🔒 No serialized secrets found in ${dir}`);
}