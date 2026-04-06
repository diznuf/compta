import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { isAdmin } from '@/lib/authz'
import { findPeriod, getMonthYear, recalcClosingBalance } from '@/lib/balance'
import { computeCaisseTotals } from '@/lib/caisse-balance'
import { toDayKey } from '@/lib/caisse'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isAdmin(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({
            where: { id },
            include: {
                createdBy: { select: { id: true, role: true, name: true } },
                movements: {
                    include: {
                        recapTransaction: { select: { id: true } },
                        paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                    }
                }
            }
        })
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })
        if (day.status === 'VALIDATED') {
            return NextResponse.json({ ok: true, alreadyValidated: true, day: day.day })
        }
        if (day.status !== 'SUBMITTED') {
            return NextResponse.json({ error: 'Only submitted days can be validated' }, { status: 400 })
        }
        if (day.createdBy.role === 'CASHDESK' && !day.printedAt) {
            return NextResponse.json({ error: 'Cashdesk print is required before validation' }, { status: 400 })
        }

        const { closing } = computeCaisseTotals(day.movements, day.openingBalance)
        const closingBalance = closing

        const pendingMovements = day.movements.filter((m) => !m.recapTransaction)
        const movementPeriod = new Map<string, string>()
        const periodIds = new Set<string>()

        for (const movement of pendingMovements) {
            const txDate = new Date(movement.date)
            const { month, year } = getMonthYear(txDate)
            const period = await findPeriod(month, year)
            if (!period) {
                return NextResponse.json(
                    { error: `Missing balance period for ${toDayKey(movement.date)}.` },
                    { status: 400 }
                )
            }
            if (period.status === 'CLOSED' && session.user.role !== 'SUPERADMIN') {
                return NextResponse.json(
                    { error: `Balance period for ${toDayKey(movement.date)} is closed.` },
                    { status: 403 }
                )
            }
            movementPeriod.set(movement.id, period.id)
            periodIds.add(period.id)
        }

        await prisma.$transaction(async (tx) => {
            for (const movement of pendingMovements) {
                await tx.transaction.upsert({
                    where: { sourceCaisseMovementId: movement.id },
                    update: {},
                    create: {
                        date: movement.date,
                        category: movement.category,
                        responsable: movement.responsable,
                        recuPar: movement.recuPar,
                        paymentMode: movement.paymentMode,
                        paymentModeId: movement.paymentModeId,
                        section: movement.section,
                        amount: movement.amount,
                        description: movement.description,
                        type: movement.type,
                        status: 'RECORDED',
                        createdById: movement.createdById,
                        balancePeriodId: movementPeriod.get(movement.id),
                        sourceCaisseMovementId: movement.id
                    }
                })
            }

            await tx.caisseDay.update({
                where: { id: day.id },
                data: {
                    status: 'VALIDATED',
                    validatedAt: new Date(),
                    validatedById: session.user.id,
                    closingBalance
                }
            })
        })

        for (const periodId of periodIds) {
            await recalcClosingBalance(periodId)
        }

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_VALIDATED',
                entityType: 'CAISSE_DAY',
                entityId: id,
                details: JSON.stringify({ day: day.day, syncedCount: pendingMovements.length, closingBalance })
            }
        })

        await notify(
            day.createdById,
            `Journee caisse validee (${day.day}) par ${session.user.name} / ${getDepartmentLabel(session.user.role)}.`,
            { type: 'CAISSE', link: `/caisse?day=${day.day}` }
        )

        return NextResponse.json({ ok: true, syncedCount: pendingMovements.length, day: day.day })
    } catch (error) {
        console.error('Error validating caisse day:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
