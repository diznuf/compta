import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/authz'
import { requestUpdateSchema } from '@/lib/validators'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { id } = await params
        const body = await req.json()
        const parsed = requestUpdateSchema.safeParse(body)
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const reqRecord = await prisma.request.findUnique({ where: { id } })
        if (!reqRecord) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

        const isRequester = reqRecord.requesterId === session.user.id
        const isAccounting = session.user.role === 'ACCOUNTING'
        const isSuperadmin = session.user.role === 'SUPERADMIN'

        // Authorization rules:
        // - Requester can edit own request only if no proof and not COMPLETED
        if (isRequester) {
            if (reqRecord.proofOfPurchase || reqRecord.status === 'COMPLETED') {
                return NextResponse.json({ error: 'Proof uploaded or request completed; editing not allowed.' }, { status: 403 })
            }
        } else if (isAccounting) {
            if (reqRecord.proofOfPurchase || reqRecord.status === 'COMPLETED') {
                return NextResponse.json({ error: 'Accounting cannot edit completed/proofed requests.' }, { status: 403 })
            }
        } else if (!isSuperadmin && !isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const updates = parsed.data

        const updated = await prisma.request.update({
            where: { id },
            data: updates
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'REQUEST_UPDATED',
                entityType: 'REQUEST',
                entityId: id,
                details: JSON.stringify({ updates })
            }
        })

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error updating request:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
