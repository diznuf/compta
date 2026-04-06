import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/authz'
import { transactionUpdateSchema } from '@/lib/validators'
import { getMonthYear, recalcClosingBalance } from '@/lib/balance'
import { notify } from '@/lib/notify'
import { resolvePaymentModeSnapshot } from '@/lib/payment-mode-store'
import { parseBusinessDateInput } from '@/lib/caisse'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { id } = await params

        // Only Accounting or Superadmin can edit transactions
        if (!isAdmin(session.user.role) && session.user.role !== 'ACCOUNTING') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const body = await req.json()
        const parsed = transactionUpdateSchema.safeParse(body)
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const tx = await prisma.transaction.findUnique({
            where: { id },
            include: { balancePeriod: true }
        })
        if (!tx) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })

        // Block edits on closed months unless superadmin
        if (tx.balancePeriod?.status === 'CLOSED' && session.user.role !== 'SUPERADMIN') {
            return NextResponse.json({ error: 'Period closed; only superadmin can edit' }, { status: 403 })
        }

        // Block edits on carry-over transactions unless superadmin
        if (tx.category === 'SOLD OVERTURE' && session.user.role !== 'SUPERADMIN') {
            return NextResponse.json({ error: 'Transaction verrouillée' }, { status: 403 })
        }

        const updates = parsed.data

        // Prevent moving to another month
        if (updates.date) {
            const newDate = parseBusinessDateInput(updates.date)
            const { month, year } = getMonthYear(newDate)
            const { month: oldM, year: oldY } = getMonthYear(new Date(tx.date))
            if (month !== oldM || year !== oldY) {
                return NextResponse.json({ error: 'Changing to another month is not allowed' }, { status: 400 })
            }
            updates.date = newDate
        }

        const paymentModeSelection = updates.paymentMode !== undefined
            ? await resolvePaymentModeSnapshot(updates.paymentMode)
            : null

        const updated = await prisma.transaction.update({
            where: { id },
            data: {
                ...updates,
                paymentMode: paymentModeSelection?.paymentMode ?? updates.paymentMode,
                paymentModeId: paymentModeSelection ? paymentModeSelection.paymentModeId : undefined
            }
        })

        if (tx.balancePeriodId) {
            await recalcClosingBalance(tx.balancePeriodId)
        }

        const actor = await prisma.user.findUnique({ where: { id: session.user.id } })
        if (actor) {
            await prisma.activityLog.create({
                data: {
                    userId: actor.id,
                    action: 'TRANSACTION_UPDATED',
                    entityType: 'TRANSACTION',
                    entityId: id,
                    details: JSON.stringify({ updates })
                }
            })
            // Notify superadmin + accounting roles
            const targets = await prisma.user.findMany({ where: { role: { in: ['SUPERADMIN', 'ACCOUNTING'] } }, select: { id: true } })
            await notify(
                targets.map((t) => t.id),
                `Transaction modifiée: ${tx.description || tx.id}`,
                { type: 'TRANSACTION', link: '/recap' }
            )
        }

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error updating transaction:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
