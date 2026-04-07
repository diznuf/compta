import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { rename, stat, unlink, writeFile } from 'fs/promises'
import { join } from 'path'
import { Upload } from 'lucide-react'
import crypto from 'crypto'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'
import {
    MAX_PROOF_FILE_SIZE,
    buildProofPublicPath,
    ensureProofUploadsDir,
    extensionFromProofMime,
    isAllowedProofMime
} from '@/lib/proof-storage'

async function uploadProof(formData: FormData) {
    'use server'

    const session = await auth()
    if (!session) {
        redirect('/login')
    }

    const requestId = formData.get('requestId') as string
    const file = formData.get('proof') as File

    if (!file || !requestId) {
        redirect(`/requests/${requestId}`)
        return
    }

    // Validation
    if (file.size <= 0 || file.size > MAX_PROOF_FILE_SIZE || !isAllowedProofMime(file.type)) {
        redirect(`/requests/${requestId}`)
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Defensive checks against empty/truncated payloads on unstable clients/networks.
    if (!buffer.length || buffer.length !== file.size) {
        redirect(`/requests/${requestId}`)
    }

    const uploadsDir = await ensureProofUploadsDir()
    const ext = extensionFromProofMime(file.type)
    const filename = `proof_${requestId}_${crypto.randomUUID()}.${ext}`
    const filepath = join(uploadsDir, filename)
    const tmpPath = `${filepath}.tmp-${crypto.randomUUID()}`

    try {
        await writeFile(tmpPath, buffer, { flag: 'wx' })
        await rename(tmpPath, filepath)

        const written = await stat(filepath)
        if (written.size !== buffer.length || written.size <= 0) {
            throw new Error('Saved proof size mismatch')
        }
    } finally {
        await unlink(tmpPath).catch(() => null)
    }

    const proofPublicPath = buildProofPublicPath(filename)

    const reqRecord = await prisma.request.findUnique({
        where: { id: requestId },
        select: { title: true }
    })

    // Update request with proof path and mark as completed
    await prisma.request.update({
        where: { id: requestId },
        data: {
            proofOfPurchase: proofPublicPath,
            proofMime: file.type,
            proofSize: file.size,
            status: 'COMPLETED'
        }
    })

    // Mark linked transaction as awaiting validation
    const tx = await prisma.transaction.findUnique({
        where: { requestId }
    })

    if (tx) {
        await prisma.transaction.update({
            where: { id: tx.id },
            data: { status: 'FINALIZED' }
        })

        // Notify accounting/admin
        const accounting = await prisma.user.findMany({ where: { role: { in: ['ACCOUNTING', 'SUPERADMIN'] } } })
        await notify(
            accounting.map((u) => u.id),
            `Preuve ajoutee pour "${reqRecord?.title || requestId}" - ${session.user.name} / ${getDepartmentLabel(session.user.role)}`,
            { type: 'REQUEST', link: `/requests/${requestId}` }
        )
    }

    await prisma.activityLog.create({
        data: {
            userId: session.user.id,
            action: 'PROOF_UPLOADED',
            entityType: 'REQUEST',
            entityId: requestId,
            details: JSON.stringify({ proof: proofPublicPath, mime: file.type, size: file.size })
        }
    })

    redirect(`/requests/${requestId}`)
}

export default async function UploadProofPage({ params }: { params: Promise<{ id: string }> }) {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    const { id } = await params

    const request = await prisma.request.findUnique({
        where: { id }
    })

    if (!request) {
        redirect('/requests')
    }

    // Only requester can upload proof
    if (request.requesterId !== session.user.id) {
        redirect('/requests')
    }

    // Must be approved to upload proof
    if (request.status !== 'APPROVED') {
        redirect(`/requests/${id}`)
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
            <div className="max-w-2xl mx-auto">
                <div className="mb-6">
                    <a href={`/requests/${id}`} className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                        ? Retour à la demande
                    </a>
                </div>

                <div className="bg-white rounded-xl shadow-lg border border-slate-200 p-8">
                    <h1 className="text-3xl font-bold text-slate-900 mb-2">Téléverser la preuve d'achat</h1>
                    <p className="text-slate-600 mb-6">
                        Veuillez scanner et téléverser votre reçu ou facture pour cette demande
                    </p>

                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                        <h3 className="font-semibold text-blue-900 mb-1">{request.title}</h3>
                        <p className="text-sm text-blue-700">Montant: {request.amount.toFixed(2)} DA</p>
                    </div>

                    <form action={uploadProof} className="space-y-6">
                        <input type="hidden" name="requestId" value={id} />

                        <div>
                            <label htmlFor="proof" className="block text-sm font-semibold text-slate-700 mb-2">
                                Fichier de preuve (PDF, PNG, JPG)
                            </label>
                            <input
                                type="file"
                                id="proof"
                                name="proof"
                                accept=".pdf,.png,.jpg,.jpeg"
                                required
                                className="w-full px-4 py-3 border-2 border-dashed border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                            />
                            <p className="text-sm text-slate-500 mt-2">
                                Formats acceptés: PDF, PNG, JPG (Max 10MB)
                            </p>
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="submit"
                                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                            >
                                <Upload className="h-5 w-5" />
                                Téléverser
                            </button>
                            <a
                                href={`/requests/${id}`}
                                className="px-6 py-3 rounded-lg font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                                Annuler
                            </a>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    )
}





