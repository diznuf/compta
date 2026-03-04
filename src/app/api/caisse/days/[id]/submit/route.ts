import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse } from '@/lib/caisse'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({
            where: { id },
            include: { movements: { select: { amount: true, type: true } } }
        })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })
        if (day.status === 'VALIDATED') return NextResponse.json({ error: 'Day already validated' }, { status: 400 })
        if (session.user.role === 'CASHDESK' && !day.printedAt) {
            return NextResponse.json({ error: 'Cashdesk must print before end-of-day submission' }, { status: 400 })
        }

        const totalIn = day.movements.filter((m) => m.type === 'IN').reduce((s, m) => s + m.amount, 0)
        const totalOut = day.movements.filter((m) => m.type === 'OUT').reduce((s, m) => s + m.amount, 0)
        const closingBalance = day.openingBalance + totalIn - totalOut

        const updated = await prisma.caisseDay.update({
            where: { id },
            data: {
                status: 'SUBMITTED',
                submittedAt: new Date(),
                submittedById: session.user.id,
                closingBalance,
                correctionReason: null
            }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_SUBMITTED',
                entityType: 'CAISSE_DAY',
                entityId: id,
                details: JSON.stringify({ day: updated.day, totalIn, totalOut, closingBalance })
            }
        })

        const targets = await prisma.user.findMany({
            where: { role: { in: ['ACCOUNTING', 'SUPERADMIN', 'CEO'] } },
            select: { id: true }
        })
        await notify(
            targets.map((u) => u.id),
            `Journee caisse soumise: ${updated.day} - ${session.user.name} / ${getDepartmentLabel(session.user.role)}`,
            { type: 'CAISSE', link: `/caisse?day=${updated.day}` }
        )

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error submitting caisse day:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
