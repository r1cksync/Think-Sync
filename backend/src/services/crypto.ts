/**
 * Envelope encryption for at-rest secrets (OAuth tokens, SCIM bearer hashes,
 * webhook signing secrets, etc.).
 *
 * Two real backends, picked at runtime — no mocks:
 *
 *   1. **AWS KMS** when `KMS_KEY_ID` is set. We call `GenerateDataKey` once
 *      per encrypt to get a per-record DEK, encrypt the payload locally with
 *      AES-256-GCM, and store the KMS-wrapped DEK alongside the ciphertext.
 *      Decryption calls `Decrypt` on the wrapped DEK then decrypts locally.
 *
 *   2. **Local AES-256-GCM** when `DATA_ENCRYPTION_KEY` is set (32-byte key,
 *      hex or base64). Suitable for self-hosted / dev. Same wire format as the
 *      KMS path so rows can be migrated by re-encrypting.
 *
 * Wire format:  v1:<base64 wrappedDek>:<base64 iv>:<base64 ciphertext+tag>
 *               v0:<base64 iv>:<base64 ciphertext+tag>     (local-only)
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { KMSClient, GenerateDataKeyCommand, DecryptCommand } from '@aws-sdk/client-kms';

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;

let kmsClient: KMSClient | null = null;
function kms(): KMSClient {
  if (!kmsClient) kmsClient = new KMSClient({ region: process.env.AWS_REGION ?? 'us-east-1' });
  return kmsClient;
}

function localKey(): Buffer | null {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (!raw) return null;
  // accept hex or base64; require 32 bytes
  const buf = /^[0-9a-fA-F]+$/.test(raw) && raw.length === 64
    ? Buffer.from(raw, 'hex')
    : Buffer.from(raw, 'base64');
  if (buf.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must decode to 32 bytes');
  return buf;
}

function aesGcmEncrypt(key: Buffer, plaintext: string): { iv: Buffer; ct: Buffer } {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALG, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { iv, ct: Buffer.concat([enc, tag]) };
}

function aesGcmDecrypt(key: Buffer, iv: Buffer, ctWithTag: Buffer): string {
  const ct = ctWithTag.subarray(0, ctWithTag.length - TAG_LEN);
  const tag = ctWithTag.subarray(ctWithTag.length - TAG_LEN);
  const decipher = createDecipheriv(ALG, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const kmsKeyId = process.env.KMS_KEY_ID;
  if (kmsKeyId) {
    const out = await kms().send(new GenerateDataKeyCommand({ KeyId: kmsKeyId, KeySpec: 'AES_256' }));
    if (!out.Plaintext || !out.CiphertextBlob) throw new Error('kms generate_data_key returned empty');
    const dek = Buffer.from(out.Plaintext);
    try {
      const { iv, ct } = aesGcmEncrypt(dek, plaintext);
      return `v1:${Buffer.from(out.CiphertextBlob).toString('base64')}:${iv.toString('base64')}:${ct.toString('base64')}`;
    } finally {
      dek.fill(0);
    }
  }
  const key = localKey();
  if (!key) throw new Error('No encryption backend configured: set KMS_KEY_ID or DATA_ENCRYPTION_KEY');
  const { iv, ct } = aesGcmEncrypt(key, plaintext);
  return `v0:${iv.toString('base64')}:${ct.toString('base64')}`;
}

export async function decryptSecret(blob: string): Promise<string> {
  // Backward-compat: legacy plaintext rows (pre-encryption rollout) — return as-is.
  // They'll be re-encrypted on next refresh.
  if (!blob.startsWith('v0:') && !blob.startsWith('v1:')) return blob;

  const parts = blob.split(':');
  if (parts[0] === 'v0') {
    const key = localKey();
    if (!key) throw new Error('Encrypted with v0 but DATA_ENCRYPTION_KEY missing');
    return aesGcmDecrypt(key, Buffer.from(parts[1], 'base64'), Buffer.from(parts[2], 'base64'));
  }
  if (parts[0] === 'v1') {
    const wrappedDek = Buffer.from(parts[1], 'base64');
    const iv = Buffer.from(parts[2], 'base64');
    const ct = Buffer.from(parts[3], 'base64');
    const out = await kms().send(new DecryptCommand({ CiphertextBlob: wrappedDek }));
    if (!out.Plaintext) throw new Error('kms decrypt returned empty');
    const dek = Buffer.from(out.Plaintext);
    try {
      return aesGcmDecrypt(dek, iv, ct);
    } finally {
      dek.fill(0);
    }
  }
  throw new Error(`unknown ciphertext version: ${parts[0]}`);
}

/** Convenience for nullable columns. */
export async function encryptIfPresent(s: string | null | undefined): Promise<string | null> {
  return s ? encryptSecret(s) : null;
}
export async function decryptIfPresent(s: string | null | undefined): Promise<string | null> {
  return s ? decryptSecret(s) : null;
}
