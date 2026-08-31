'use client';

// IndexedDB helpers for storing private keys
const DB_NAME = 'famconnect-e2e';
const DB_VERSION = 1;
const KEY_STORE = 'keypairs';

function openKeyDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storePrivateKey(userId: string, privateKey: CryptoKey): Promise<void> {
  const db = await openKeyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    tx.objectStore(KEY_STORE).put(privateKey, userId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadPrivateKey(userId: string): Promise<CryptoKey | null> {
  const db = await openKeyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readonly');
    const request = tx.objectStore(KEY_STORE).get(userId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

// Export public key to JWK format for storage/transmission
async function exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
  return await crypto.subtle.exportKey('jwk', key);
}

// Import public key from JWK format
async function importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['encrypt']
  );
}

/**
 * Generate a new RSA-OAEP key pair for E2E encryption.
 * Returns { publicKey, privateKey, publicKeyJwk }
 */
export async function generateKeyPair(userId: string): Promise<{
  publicKeyJwk: JsonWebKey;
  hasPrivateKey: boolean;
}> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true, // extractable for export
    ['encrypt', 'decrypt']
  );

  // Store private key in IndexedDB
  await storePrivateKey(userId, keyPair.privateKey);

  // Export public key for server storage
  const publicKeyJwk = await exportPublicKey(keyPair.publicKey);

  return { publicKeyJwk, hasPrivateKey: true };
}

/**
 * Encrypt a message with the recipient's public key.
 * Uses hybrid encryption: generates random AES key, encrypts data with AES-GCM,
 * then encrypts the AES key with recipient's RSA public key.
 */
export async function encryptMessage(
  plaintext: string,
  recipientPublicKeyJwk: JsonWebKey
): Promise<{ encryptedContent: string; encryptedKey: string }> {
  // Import recipient's public key
  const publicKey = await importPublicKey(recipientPublicKeyJwk);

  // Generate random AES-GCM key for this message
  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  // Encrypt the plaintext with AES-GCM
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedData = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );

  // Export the AES key, then encrypt it with recipient's RSA public key
  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);
  const encryptedAesKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    rawAesKey
  );

  return {
    // Store iv + ciphertext together as base64
    encryptedContent: arrayBufferToBase64(iv) + '.' + arrayBufferToBase64(encryptedData),
    // Encrypted AES key as base64
    encryptedKey: arrayBufferToBase64(encryptedAesKey),
  };
}

/**
 * Decrypt a message with the user's private key.
 */
export async function decryptMessage(
  encryptedContent: string,
  encryptedKey: string,
  userId: string
): Promise<string> {
  // Load private key from IndexedDB
  const privateKey = await loadPrivateKey(userId);
  if (!privateKey) {
    throw new Error('Private key not found. E2E keys may not be initialized.');
  }

  // Decrypt the AES key with our RSA private key
  const encryptedKeyBytes = base64ToArrayBuffer(encryptedKey);
  const rawAesKey = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    encryptedKeyBytes
  );

  // Import the decrypted AES key
  const aesKey = await crypto.subtle.importKey(
    'raw',
    rawAesKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  // Split iv and ciphertext
  const [ivBase64, ciphertextBase64] = encryptedContent.split('.');
  const iv = base64ToArrayBuffer(ivBase64);
  const ciphertext = base64ToArrayBuffer(ciphertextBase64);

  // Decrypt the message
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    ciphertext
  );

  return new TextDecoder().decode(decrypted);
}

/**
 * Generate a key fingerprint for verification (first 8 bytes of SHA-256 of public key JWK).
 */
export async function getKeyFingerprint(publicKeyJwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify(publicKeyJwk, Object.keys(publicKeyJwk).sort());
  const encoded = new TextEncoder().encode(canonical);
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(hash).slice(0, 8);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join(' ');
}

// Utility: ArrayBuffer <-> Base64
function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Check if E2E keys exist for a user (private key in IndexedDB).
 */
export async function hasE2EKeys(userId: string): Promise<boolean> {
  const key = await loadPrivateKey(userId);
  return key !== null;
}

/**
 * Generate a verification code from two users' public keys.
 * Both users should see the same code to verify their E2E connection.
 */
export async function generateVerificationCode(
  key1: JsonWebKey,
  key2: JsonWebKey
): Promise<string> {
  const combined = JSON.stringify([key1, key2].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
  const encoded = new TextEncoder().encode(combined);
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(hash).slice(0, 6);
  // Generate a 6-digit code
  const num = (bytes[0] << 16) | (bytes[1] << 8) | bytes[2];
  return (num % 1000000).toString().padStart(6, '0');
}
