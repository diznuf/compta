import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/authz'
import { computePeriodTotals, findPeriod, getNextMonthYear } from '@/lib/balance'
import { prisma } from '@/lib/prisma'
// simple helpers to avoid external deps
function startOfMonth(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), 1)
}

function addMonths(date: Date, count: number) {
    return new Date(date.getFullYear(), date.getMonth() + count, date.getDate())
}

function isValidMonth(val: number) {
    return Number.isInteger(val) && val >= 0 && val <= 11
}

export async function POST(req: NextRequest) {
    try {
        const session = await auth()
        if (!session || !isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const body = await req.json()
        const { month, year } = body || {}

        if (!isValidMonth(month) || !Number.isInteger(year)) {
            return NextResponse.json({ error: 'Month or year is invalid' }, { status: 400 })
        }

        const period = await findPeriod(month, year)
        if (!period) {
            return NextResponse.json({ error: 'Balance period not found' }, { status: 404 })
        }

        // Ensure the closing user exists in DB (avoid FK errors with stale sessions)
        const closer = await prisma.user.findUnique({ where: { id: session.user.id } })
        const closerId = closer ? closer.id : null

        const { totalIn, totalOut, net } = await computePeriodTotals(period.id)
        const closingBalance = period.openingBalance + net

        const updated = await prisma.balancePeriod.update({
            where: { id: period.id },
            data: {
                status: 'CLOSED',
                closingBalance,
                closedAt: new Date(),
                closedById: closerId,
                autoCreateNext: true
            }
        })

        // Always create or update next month with closing balance as opening balance
        const { month: nextMonth, year: nextYear } = getNextMonthYear(period.month, period.year)
        const existingNext = await findPeriod(nextMonth, nextYear)
        if (existingNext) {
            if (existingNext.status === 'OPEN') {
                await prisma.balancePeriod.update({
                    where: { id: existingNext.id },
                    data: { openingBalance: closingBalance }
                })
            }
        } else {
            await prisma.balancePeriod.create({
                data: {
                    month: nextMonth,
                    year: nextYear,
                    openingBalance: closingBalance,
                    status: 'OPEN',
                    autoCreateNext: true
                }
            })
        }
        const nextPeriod = await findPeriod(nextMonth, nextYear)

        // Create a carry-over transaction (visible in table, ignored in charts)
        // Skip if closing balance is zero
        if (closingBalance !== 0) {
            // choose creator id
            const creatorUser =
                (await prisma.user.findUnique({ where: { id: session.user.id } })) ||
                (await prisma.user.findFirst({ where: { role: { in: ['ACCOUNTING', 'SUPERADMIN'] } } }))
            const creatorId = creatorUser?.id || session.user.id

            const carryDate = startOfMonth(addMonths(new Date(period.year, period.month, 1), 1))
            const carryExisting = await prisma.transaction.findFirst({
                where: {
                    category: 'SOLD OVERTURE',
                    date: { gte: carryDate, lt: addMonths(carryDate, 1) }
                }
            })
            const carryData = {
                date: carryDate,
                category: 'SOLD OVERTURE',
                responsable: 'SYSTEM',
                recuPar: 'SYSTEM',
                paymentMode: 'SYSTEM',
                section: 'COMPTA',
                amount: Math.abs(closingBalance),
                description: `Balance de clôture ${new Date(period.year, period.month, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`,
                type: closingBalance >= 0 ? 'IN' : 'OUT',
                status: 'RECORDED',
                createdById: creatorId,
                balancePeriodId: nextPeriod?.id
            }

            if (carryExisting) {
                await prisma.transaction.update({
                    where: { id: carryExisting.id },
                    data: carryData
                })
            } else {
                await prisma.transaction.create({ data: carryData })
            }
        }

        return NextResponse.json({ ...updated, totals: { totalIn, totalOut, net } })
    } catch (error) {
        console.error('Error closing balance period:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
