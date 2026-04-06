import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse, canEditCaisse, parseBusinessDateInput, toDayKey } from '@/lib/caisse'
import { recalcCaisseDayClosingBalance } from '@/lib/caisse-day-balance'
import { caisseMovementPayloadSchema } from '@/lib/validators'
import { findInvalidCaisseOption, getCaisseFormOptions } from '@/lib/caisse-options'
import { resolvePaymentModeSnapshot } from '@/lib/payment-mode-store'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({
            where: { id },
            include: {
                movements: {
                    include: { createdBy: { select: { id: true, name: true } } },
                    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }]
                }
            }
        })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })

        return NextResponse.json(day.movements)
    } catch (error) {
        console.error('Error fetching caisse movements:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({ where: { id } })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })
        if (!canEditCaisse(session.user.role, day.status)) {
            return NextResponse.json({ error: 'Day is locked for editing' }, { status: 403 })
        }

        const parsed = caisseMovementPayloadSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const movementDate = parseBusinessDateInput(parsed.data.date)
        const movementDayKey = toDayKey(movementDate)
        if (movementDayKey !== day.day) {
            return NextResponse.json({ error: 'Movement date must match the selected caisse day' }, { status: 400 })
        }

        const options = await getCaisseFormOptions()
        const invalidOptionError = await findInvalidCaisseOption(
            {
                category: parsed.data.category,
                paymentMode: parsed.data.paymentMode,
                section: parsed.data.section
            },
            options
        )
        if (invalidOptionError) {
            return NextResponse.json({ error: invalidOptionError }, { status: 400 })
        }

        const paymentModeSelection = await resolvePaymentModeSnapshot(parsed.data.paymentMode)

        const movement = await prisma.caisseMovement.create({
            data: {
                date: movementDate,
                category: parsed.data.category,
                responsable: parsed.data.responsable,
                recuPar: parsed.data.recuPar,
                paymentMode: paymentModeSelection.paymentMode,
                paymentModeId: paymentModeSelection.paymentModeId,
                section: parsed.data.section,
                amount: Number(parsed.data.amount),
                description: parsed.data.description,
                type: parsed.data.type,
                caisseDayId: day.id,
                createdById: session.user.id
            },
            include: { createdBy: { select: { id: true, name: true } } }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_MOVEMENT_CREATED',
                entityType: 'CAISSE_MOVEMENT',
                entityId: movement.id,
                details: JSON.stringify({ day: day.day, amount: movement.amount, type: movement.type })
            }
        })

        await recalcCaisseDayClosingBalance(day.id)

        return NextResponse.json(movement)
    } catch (error) {
        console.error('Error creating caisse movement:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
