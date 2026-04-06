import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { isAdmin } from '@/lib/authz'
import { getMonthYear, findPeriod, recalcClosingBalance } from '@/lib/balance'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'
import { resolvePaymentModeSnapshot } from '@/lib/payment-mode-store'
import { parseBusinessDateInput } from '@/lib/caisse'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session || !isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { id } = await params
        const body = await req.json()
        const { date, amount, category, paymentMode, section, description, recuPar } = body || {}

        if (!date || !amount || !category || !paymentMode || !section || !description) {
            return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
        }

        const request = await prisma.request.findUnique({
            where: { id },
            include: { requester: { select: { name: true } } }
        })
        if (!request) return NextResponse.json({ error: 'Request not found' }, { status: 404 })
        if (request.status !== 'PENDING') {
            return NextResponse.json({ error: 'Only pending requests can be approved' }, { status: 400 })
        }

        const txDate = parseBusinessDateInput(date)
        const { month, year } = getMonthYear(txDate)
        const period = await findPeriod(month, year)
        const paymentModeSelection = await resolvePaymentModeSnapshot(paymentMode)
        if (!period) {
            return NextResponse.json({ error: 'Aucun solde initial pour ce mois. Créez la période d’abord.' }, { status: 400 })
        }
        if (period.status === 'CLOSED' && session.user.role !== 'SUPERADMIN') {
            return NextResponse.json({ error: 'La période est clôturée. Seul le superadmin peut ajouter.' }, { status: 403 })
        }

        const actor = await prisma.user.findUnique({ where: { id: session.user.id } })
        const fallbackActor = actor ?? (await prisma.user.findFirst({ where: { role: { in: ['ACCOUNTING', 'SUPERADMIN'] } } }))
        if (!fallbackActor) {
            return NextResponse.json({ error: 'Aucun utilisateur valide pour créer la transaction' }, { status: 500 })
        }

        const transaction = await prisma.transaction.create({
            data: {
                date: txDate,
                category,
                responsable: fallbackActor.name || 'Admin',
                recuPar: recuPar || request.requester?.name || '',
                paymentMode: paymentModeSelection.paymentMode,
                paymentModeId: paymentModeSelection.paymentModeId,
                section,
                amount: parseFloat(amount),
                description,
                type: 'OUT',
                status: 'PENDING_PROOF',
                createdById: fallbackActor.id,
                requestId: request.id,
                balancePeriodId: period.id
            }
        })

        await prisma.request.update({
            where: { id },
            data: { status: 'APPROVED', transactionId: transaction.id }
        })

        await recalcClosingBalance(period.id)

        await prisma.activityLog.create({
            data: {
                userId: fallbackActor.id,
                action: 'REQUEST_APPROVED',
                entityType: 'REQUEST',
                entityId: id,
                details: JSON.stringify({ transactionId: transaction.id })
            }
        })

        // Notifications
        await notify(
            request.requesterId,
            `Votre demande "${request.title}" est approuvee par ${fallbackActor.name} / ${getDepartmentLabel(fallbackActor.role)}.`, 
            {
                type: 'REQUEST',
                link: `/requests/${request.id}`
            }
        )
        await notify(fallbackActor.id, `Transaction créée pour "${request.title}" (${amount} DA)`, {
            type: 'TRANSACTION',
            link: '/recap'
        })

        return NextResponse.json({ ok: true, transactionId: transaction.id })
    } catch (error) {
        console.error('Error approving request with transaction:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
