import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse } from '@/lib/caisse'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({ where: { id } })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })

        const updated = await prisma.caisseDay.update({
            where: { id },
            data: { printedAt: new Date() }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_PRINTED',
                entityType: 'CAISSE_DAY',
                entityId: id,
                details: JSON.stringify({ day: updated.day })
            }
        })

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error marking caisse day as printed:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
