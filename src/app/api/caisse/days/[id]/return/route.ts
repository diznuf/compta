import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { isAdmin } from '@/lib/authz'
import { caisseDayActionReasonSchema } from '@/lib/validators'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isAdmin(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const parsed = caisseDayActionReasonSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({ where: { id } })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })
        if (day.status === 'VALIDATED') {
            return NextResponse.json({ error: 'Validated day cannot be returned for correction' }, { status: 400 })
        }

        const updated = await prisma.caisseDay.update({
            where: { id },
            data: {
                status: 'RETURNED_FOR_CORRECTION',
                correctionReason: parsed.data.reason
            }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_RETURNED',
                entityType: 'CAISSE_DAY',
                entityId: id,
                details: JSON.stringify({ reason: parsed.data.reason })
            }
        })

        await notify(
            updated.createdById,
            `Journee caisse retournee pour correction (${updated.day}) par ${session.user.name} / ${getDepartmentLabel(session.user.role)}.`,
            { type: 'CAISSE', link: `/caisse?day=${updated.day}` }
        )

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error returning caisse day for correction:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
