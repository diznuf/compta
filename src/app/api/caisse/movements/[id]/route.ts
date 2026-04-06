import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canEditCaisse, parseBusinessDateInput, toDayKey } from '@/lib/caisse'
import { recalcCaisseDayClosingBalance } from '@/lib/caisse-day-balance'
import { caisseMovementUpdateSchema } from '@/lib/validators'
import { findInvalidCaisseOption, getCaisseFormOptions } from '@/lib/caisse-options'
import { resolvePaymentModeSnapshot } from '@/lib/payment-mode-store'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { id } = await params
        const movement = await prisma.caisseMovement.findUnique({
            where: { id },
            include: { caisseDay: true, recapTransaction: true }
        })
        if (!movement) return NextResponse.json({ error: 'Movement not found' }, { status: 404 })
        if (!canEditCaisse(session.user.role, movement.caisseDay.status)) {
            return NextResponse.json({ error: 'Day is locked for editing' }, { status: 403 })
        }

        const parsed = caisseMovementUpdateSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const updates = parsed.data

        if (updates.date) {
            const newDate = parseBusinessDateInput(updates.date)
            if (toDayKey(newDate) !== movement.caisseDay.day) {
                return NextResponse.json({ error: 'Movement date must match the selected caisse day' }, { status: 400 })
            }
            updates.date = newDate
        }

        if (updates.category !== undefined || updates.paymentMode !== undefined || updates.section !== undefined) {
            const options = await getCaisseFormOptions()
            const invalidOptionError = await findInvalidCaisseOption(
                {
                    category: updates.category,
                    paymentMode: updates.paymentMode,
                    section: updates.section
                },
                options
            )
            if (invalidOptionError) {
                return NextResponse.json({ error: invalidOptionError }, { status: 400 })
            }
        }

        if (movement.recapTransaction) {
            return NextResponse.json({ error: 'Movement already synced to recap and cannot be changed' }, { status: 400 })
        }

        const paymentModeSelection = updates.paymentMode !== undefined
            ? await resolvePaymentModeSnapshot(updates.paymentMode)
            : null

        const updated = await prisma.caisseMovement.update({
            where: { id },
            data: {
                ...updates,
                paymentMode: paymentModeSelection?.paymentMode ?? updates.paymentMode,
                paymentModeId: paymentModeSelection ? paymentModeSelection.paymentModeId : undefined,
                amount: updates.amount !== undefined ? Number(updates.amount) : undefined
            }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_MOVEMENT_UPDATED',
                entityType: 'CAISSE_MOVEMENT',
                entityId: id,
                details: JSON.stringify({ updates })
            }
        })

        await recalcCaisseDayClosingBalance(movement.caisseDayId)

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error updating caisse movement:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { id } = await params
        const movement = await prisma.caisseMovement.findUnique({
            where: { id },
            include: { caisseDay: true, recapTransaction: true }
        })
        if (!movement) return NextResponse.json({ error: 'Movement not found' }, { status: 404 })
        if (!canEditCaisse(session.user.role, movement.caisseDay.status)) {
            return NextResponse.json({ error: 'Day is locked for editing' }, { status: 403 })
        }
        if (movement.recapTransaction) {
            return NextResponse.json({ error: 'Movement already synced to recap and cannot be deleted' }, { status: 400 })
        }

        await prisma.caisseMovement.delete({ where: { id } })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_MOVEMENT_DELETED',
                entityType: 'CAISSE_MOVEMENT',
                entityId: id,
                details: JSON.stringify({ amount: movement.amount, type: movement.type, day: movement.caisseDay.day })
            }
        })

        await recalcCaisseDayClosingBalance(movement.caisseDayId)

        return NextResponse.json({ ok: true, id })
    } catch (error) {
        console.error('Error deleting caisse movement:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
