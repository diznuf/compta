import { mkdir } from 'fs/promises'
import { basename, join, resolve } from 'path'

export const MAX_PROOF_FILE_SIZE = 10 * 1024 * 1024 // 10MB
export const PROOF_MIME_TO_EXTENSION = {
    'application/pdf': 'pdf',
    'image/png': 'png',
    'image/jpeg': 'jpg'
} as const

export type AllowedProofMime = keyof typeof PROOF_MIME_TO_EXTENSION

const PROOF_PUBLIC_PREFIX = '/uploads/proofs'
const DEFAULT_PROOF_UPLOADS_DIR = join(process.cwd(), 'public', 'uploads', 'proofs')

function normalizeConfiguredDir(configValue: string) {
    if (!configValue) return DEFAULT_PROOF_UPLOADS_DIR
    if (configValue.startsWith('.') || configValue.startsWith('..')) {
        return resolve(process.cwd(), configValue)
    }
    return resolve(configValue)
}

export function getProofUploadsDir() {
    return normalizeConfiguredDir(process.env.PROOF_UPLOADS_DIR ?? '')
}

export async function ensureProofUploadsDir() {
    const dir = getProofUploadsDir()
    await mkdir(dir, { recursive: true })
    return dir
}

export function isAllowedProofMime(mime: string): mime is AllowedProofMime {
    return Object.prototype.hasOwnProperty.call(PROOF_MIME_TO_EXTENSION, mime)
}

export function extensionFromProofMime(mime: AllowedProofMime) {
    return PROOF_MIME_TO_EXTENSION[mime]
}

export function buildProofPublicPath(filename: string) {
    return `${PROOF_PUBLIC_PREFIX}/${filename}`
}

export function filenameFromProofPublicPath(value: string | null | undefined) {
    if (!value) return null
    const name = basename(value)
    if (!name || name === '.' || name === '..') return null
    return name
}
