import { prisma } from './prisma'

type MonthYear = { month: number; year: number }

export function getMonthYear(date: Date): MonthYear {
    return { month: date.getMonth(), year: date.getFullYear() }
}

export async function findPeriod(month: number, year: number) {
    return prisma.balancePeriod.findUnique({
        where: { month_year: { month, year } }
    })
}

export async function createPeriod(params: {
    month: number
    year: number
    openingBalance: number
    autoCreateNext?: boolean
}) {
    const { month, year, openingBalance, autoCreateNext = false } = params
    return prisma.balancePeriod.create({
        data: {
            month,
            year,
            openingBalance,
            autoCreateNext,
            status: 'OPEN'
        }
    })
}

export async function computePeriodTotals(balancePeriodId: string) {
    const grouped = await prisma.transaction.groupBy({
        by: ['type'],
        where: {
            balancePeriodId,
            category: { not: 'SOLD OVERTURE' } // exclude carry-over lines from net
        },
        _sum: { amount: true }
    })

    const totalIn = grouped.find((g) => g.type === 'IN')?._sum.amount ?? 0
    const totalOut = grouped.find((g) => g.type === 'OUT')?._sum.amount ?? 0
    const net = totalIn - totalOut

    return { totalIn, totalOut, net }
}

export async function recalcClosingBalance(balancePeriodId: string) {
    const period = await prisma.balancePeriod.findUnique({ where: { id: balancePeriodId } })
    if (!period) return null

    const { net } = await computePeriodTotals(balancePeriodId)
    const closingBalance = period.openingBalance + net

    const updated = await prisma.balancePeriod.update({
        where: { id: balancePeriodId },
        data: { closingBalance }
    })

    return updated
}

export function getNextMonthYear(month: number, year: number): MonthYear {
    if (month === 11) return { month: 0, year: year + 1 }
    return { month: month + 1, year }
}
