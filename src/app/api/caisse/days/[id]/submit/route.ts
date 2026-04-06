import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse } from '@/lib/caisse'
import { computeCaisseTotals } from '@/lib/caisse-balance'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'
import { normalizePaymentModeName } from '@/lib/payment-modes'

function formatMoney(amount: number) {
    return `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DA`
}

function buildPaymentModeCountSummary(movements: Array<{ paymentMode: string | null }>) {
    const counts = new Map<string, { label: string; count: number }>()

    for (const movement of movements) {
        const label = movement.paymentMode?.trim() || 'Non defini'
        const key = normalizePaymentModeName(label)
        const current = counts.get(key)
        if (current) {
            current.count += 1
        } else {
            counts.set(key, { label, count: 1 })
        }
    }

    return Array.from(counts.values())
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'fr'))
        .map((item) => `${item.label}: ${item.count}`)
        .join(' | ')
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { id } = await params
        const day = await prisma.caisseDay.findUnique({
            where: { id },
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
        if (!day) return NextResponse.json({ error: 'Caisse day not found' }, { status: 404 })
        if (day.status === 'VALIDATED') return NextResponse.json({ error: 'Day already validated' }, { status: 400 })
        if (session.user.role === 'CASHDESK' && !day.printedAt) {
            return NextResponse.json({ error: 'Cashdesk must print before end-of-day submission' }, { status: 400 })
        }

        const { totalIn, totalOut, closing } = computeCaisseTotals(day.movements, day.openingBalance)
        const closingBalance = closing

        const updated = await prisma.caisseDay.update({
            where: { id },
            data: {
                status: 'SUBMITTED',
                submittedAt: new Date(),
                submittedById: session.user.id,
                closingBalance,
                correctionReason: null
            }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_SUBMITTED',
                entityType: 'CAISSE_DAY',
                entityId: id,
                details: JSON.stringify({ day: updated.day, totalIn, totalOut, closingBalance })
            }
        })

        const [adminTargets, ceoTargets] = await Promise.all([
            prisma.user.findMany({
                where: { role: { in: ['ACCOUNTING', 'SUPERADMIN'] } },
                select: { id: true }
            }),
            prisma.user.findMany({
                where: { role: 'CEO' },
                select: { id: true }
            })
        ])

        if (adminTargets.length > 0) {
            await notify(
                adminTargets.map((u) => u.id),
                `Journee caisse soumise: ${updated.day} - ${session.user.name} / ${getDepartmentLabel(session.user.role)}`,
                { type: 'CAISSE', link: `/caisse?day=${updated.day}` }
            )
        }

        if (ceoTargets.length > 0) {
            const movementCount = day.movements.length
            const modeCounts = buildPaymentModeCountSummary(day.movements)
            const chequeCount = day.movements.filter((movement) => normalizePaymentModeName(movement.paymentMode) === 'CHEQUE').length
            const cessionCount = day.movements.filter((movement) => normalizePaymentModeName(movement.paymentMode) === 'CESSION').length
            const deferredCount = day.movements.filter((movement) => normalizePaymentModeName(movement.paymentMode) === 'ATERME').length
            const ceoMessage = [
                `Journee caisse soumise: ${updated.day}`,
                `Par: ${session.user.name} / ${getDepartmentLabel(session.user.role)}`,
                `Operations: ${movementCount}`,
                `Cheque: ${chequeCount} | Cession: ${cessionCount} | A terme: ${deferredCount}`,
                `Modes: ${modeCounts || 'Aucun'}`,
                `Solde initial: ${formatMoney(day.openingBalance)}`,
                `Encaissement: ${formatMoney(totalIn)}`,
                `Decaissement: ${formatMoney(totalOut)}`,
                `Solde final: ${formatMoney(closingBalance)}`
            ].join('\n')

            await notify(
                ceoTargets.map((u) => u.id),
                ceoMessage,
                { type: 'CAISSE' }
            )
        }

        return NextResponse.json(updated)
    } catch (error) {
        console.error('Error submitting caisse day:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
