import 'server-only'

import { prisma } from '@/lib/prisma'
import { computeCaisseTotals } from '@/lib/caisse-balance'

async function loadDayForBalance(dayId: string) {
    return prisma.caisseDay.findUnique({
        where: { id: dayId },
        include: {
            movements: {
                select: {
                    amount: true,
                    type: true,
                    paymentMode: true,
                    paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                }
            }
        }
    })
}

export async function recalcCaisseDayClosingBalance(dayId: string) {
    const day = await loadDayForBalance(dayId)
    if (!day) return null
    if (day.status === 'OPEN' && day.closingBalance === null) return day

    const { closing } = computeCaisseTotals(day.movements, day.openingBalance)

    return prisma.caisseDay.update({
        where: { id: dayId },
        data: { closingBalance: closing }
    })
}

export async function recalcAllStoredCaisseDayClosingBalances() {
    const days = await prisma.caisseDay.findMany({
        where: {
            OR: [
                { closingBalance: { not: null } },
                { status: { in: ['SUBMITTED', 'RETURNED_FOR_CORRECTION', 'VALIDATED'] } }
            ]
        },
        include: {
            movements: {
                select: {
                    amount: true,
                    type: true,
                    paymentMode: true,
                    paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                }
            }
        }
    })

    if (!days.length) return []

    return prisma.$transaction(
        days.map((day) => {
            const { closing } = computeCaisseTotals(day.movements, day.openingBalance)

            return prisma.caisseDay.update({
                where: { id: day.id },
                data: { closingBalance: closing }
            })
        })
    )
}
