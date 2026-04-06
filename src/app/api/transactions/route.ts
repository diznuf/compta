import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'
import { transactionPayloadSchema } from '@/lib/validators'
import { findPeriod, getMonthYear, recalcClosingBalance } from '@/lib/balance'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'
import { isAdmin } from '@/lib/authz'
import { resolvePaymentModeSnapshot } from '@/lib/payment-mode-store'
import { parseBusinessDateInput } from '@/lib/caisse'

export async function POST(req: NextRequest) {
    try {
        const session = await auth()

        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        if (!isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const parsed = transactionPayloadSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const { date, category, responsable, recuPar, paymentMode, section, amount, description, type } = parsed.data
        const numericAmount = Number(amount)
        const txDate = parseBusinessDateInput(date)
        const { month, year } = getMonthYear(txDate)
        const paymentModeSelection = await resolvePaymentModeSnapshot(paymentMode)

        const period = await findPeriod(month, year)
        if (!period) {
            return NextResponse.json(
                { error: 'Aucun solde initial pour ce mois. Créez d’abord la période avec son solde.' },
                { status: 400 }
            )
        }

        const transaction = await prisma.transaction.create({
            data: {
                date: txDate,
                category,
                responsable,
                recuPar,
                paymentMode: paymentModeSelection.paymentMode,
                paymentModeId: paymentModeSelection.paymentModeId,
                section,
                amount: numericAmount,
                description,
                type,
                createdById: session.user.id,
                balancePeriodId: period.id
            }
        })

        // Keep closing balance in sync (especially if a closed period receives new data)
        await recalcClosingBalance(period.id)

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'TRANSACTION_CREATED',
                entityType: 'TRANSACTION',
                entityId: transaction.id,
                details: JSON.stringify({ amount: transaction.amount, type: transaction.type, category: transaction.category })
            }
        })

        // Notify creator + accounting/admin team
        const targets = await prisma.user.findMany({
            where: { role: { in: ['ACCOUNTING', 'SUPERADMIN'] } },
            select: { id: true }
        })
        await notify(
            [session.user.id, ...targets.map((u) => u.id)],
            `Transaction cree: ${description} (${numericAmount} DA) - ${session.user.name} / ${getDepartmentLabel(session.user.role)}`,
            { type: 'TRANSACTION', link: '/recap' }
        )

        return NextResponse.json(transaction)
    } catch (error) {
        console.error('Error creating transaction:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function GET() {
    try {
        const session = await auth()

        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const transactions = await prisma.transaction.findMany({
            include: {
                createdBy: {
                    select: {
                        name: true
                    }
                }
            },
            orderBy: {
                date: 'desc'
            }
        })

        return NextResponse.json(transactions)
    } catch (error) {
        console.error('Error fetching transactions:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
