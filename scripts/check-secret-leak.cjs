/* Fails when secrets or encrypted-post metadata leak into the static build.
 *
 * Astro inlines every prop of a `client:*` component into the generated HTML, so anything secret passed to such a component ends up publicly readable.
 * Encrypted posts must also never expose their frontmatter `description` (which may contain a password or a private summary) in generated output.
 */

const { existsSync, readdirSync, readFileSync } = require('fs');
const { join } = require('path');
const yaml = require('js-yaml');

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

function loadEncryptedPosts(dir) {
    const posts = [];

    for (const file of walkFiles(dir, new Set(['.md', '.mdx']))) {
        const source = readFileSync(file, 'utf8');
        const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!match) continue;

        let data;
        try {
            data = yaml.load(match[1]);
        } catch {
            continue;
        }
        if (!data || data.encrypted !== true) continue;

        posts.push({
            file,
            password: typeof data.password === 'string' ? data.password : '',
            description: typeof data.description === 'string' ? data.description.trim() : '',
        });
    }

    return posts;
}

/**
 * @param {string} dir Build output directory to scan.
 * @param {string} [root] Project root used to find encrypted post sources.
 * @returns {string[]} One human-readable line per detected leak.
 */
function findSerializedSecrets(dir, root = process.cwd()) {
    const leaks = [];
    const encryptedPosts = loadEncryptedPosts(join(root, 'src', 'content', 'posts'));
    const descriptions = encryptedPosts
        .map((post) => post.description)
        // Short strings are too likely to appear naturally in unrelated pages.
        .filter((description) => description.length >= 8);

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

        const decoded = decodeHtmlEntities(content);
        for (const description of descriptions) {
            if (decoded.includes(description)) {
                leaks.push(`${file}: encrypted post description leaked ("${description.slice(0, 60)}")`);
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
        console.error('   Keep secrets out of client props, and keep encrypted post metadata redacted.');
        process.exit(1);
    }

    console.log(`🔒 No leaked secrets found in ${dir}`);
}