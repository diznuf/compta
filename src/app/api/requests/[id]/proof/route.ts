import { readFile, stat } from 'fs/promises'
import { join } from 'path'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/authz'
import { prisma } from '@/lib/prisma'
import { filenameFromProofPublicPath, getProofUploadsDir } from '@/lib/proof-storage'

export const runtime = 'nodejs'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { id } = await params
        const request = await prisma.request.findUnique({
            where: { id },
            select: {
                id: true,
                requesterId: true,
                proofOfPurchase: true,
                proofMime: true
            }
        })

        if (!request?.proofOfPurchase) {
            return NextResponse.json({ error: 'Proof not found' }, { status: 404 })
        }

        const canView = request.requesterId === session.user.id || isAdmin(session.user.role) || session.user.role === 'CEO'
        if (!canView) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const filename = filenameFromProofPublicPath(request.proofOfPurchase)
        if (!filename) {
            return NextResponse.json({ error: 'Invalid proof path' }, { status: 404 })
        }

        const filepath = join(getProofUploadsDir(), filename)
        const [fileBuffer, fileStat] = await Promise.all([readFile(filepath), stat(filepath)])
        if (!fileStat.size) {
            return NextResponse.json({ error: 'Empty proof file' }, { status: 404 })
        }

        const isDownload = req.nextUrl.searchParams.get('download') === '1'
        const mime = request.proofMime || 'application/octet-stream'

        const headers = new Headers()
        headers.set('Content-Type', mime)
        headers.set('Content-Length', String(fileBuffer.length))
        headers.set('Cache-Control', 'private, no-store')
        if (isDownload) {
            headers.set('Content-Disposition', `attachment; filename="${filename}"`)
        } else {
            headers.set('Content-Disposition', 'inline')
        }

        return new NextResponse(fileBuffer, {
            status: 200,
            headers
        })
    } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
            return NextResponse.json({ error: 'Proof file missing on server' }, { status: 404 })
        }
        console.error('Error serving proof:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
