const ENCRYPTION_VERSION = "v2";
const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const KEY_BITS = 256;

function getCrypto(): Crypto {
    if (!globalThis.crypto?.subtle) {
        throw new Error("Web Crypto API is not available in this environment");
    }
    return globalThis.crypto;
}

function bytesToBase64(bytes: Uint8Array): string {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function deriveKey(
    password: string,
    salt: Uint8Array<ArrayBuffer>,
    iterations: number,
): Promise<CryptoKey> {
    const crypto = getCrypto();
    const keyMaterial = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
        keyMaterial,
        { name: "AES-GCM", length: KEY_BITS },
        false,
        ["encrypt", "decrypt"],
    );
}

/**
 * Encrypt post HTML with AES-256-GCM, deriving the key with PBKDF2-HMAC-SHA-256.
 * Format: v2.<iterations>.<salt>.<iv>.<ciphertext+tag> (base64 segments).
 */
export async function encryptContent(plaintext: string, password: string): Promise<string> {
    const crypto = getCrypto();
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        new TextEncoder().encode(plaintext),
    );

    return [
        ENCRYPTION_VERSION,
        String(PBKDF2_ITERATIONS),
        bytesToBase64(salt),
        bytesToBase64(iv),
        bytesToBase64(new Uint8Array(ciphertext)),
    ].join(".");
}

export async function decryptContent(payload: string, password: string): Promise<string> {
    const parts = payload.split(".");
    if (parts.length !== 5 || parts[0] !== ENCRYPTION_VERSION) {
        throw new Error("Unsupported encrypted payload format");
    }

    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isSafeInteger(iterations) || iterations <= 0) {
        throw new Error("Invalid PBKDF2 iteration count");
    }

    const salt = base64ToBytes(parts[2]);
    const iv = base64ToBytes(parts[3]);
    const ciphertext = base64ToBytes(parts[4]);
    const key = await deriveKey(password, salt, iterations);
    const plaintext = await getCrypto().subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        ciphertext,
    );

    return new TextDecoder().decode(plaintext);
}