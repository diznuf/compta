import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, Settings } from 'lucide-react'
import { fr } from '@/lib/translations'
import { RecapDashboard } from '@/components/RecapDashboard'
import { isAdmin } from '@/lib/authz'
import { toDayKey } from '@/lib/caisse'
import { getRecapCardSettings } from '@/lib/recap-card-settings'

export default async function RecapPage({ searchParams }: { searchParams: Promise<{ month?: string; year?: string }> }) {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }
    if (!isAdmin(session.user.role)) {
        redirect('/dashboard')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]

    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }
    if (isAdmin(session.user.role)) {
        navigation.push({ name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> })
    }

    // Fetch transactions
    // Month filter defaults to current month
    const sp = await searchParams
    const now = new Date()
    const monthParam = sp?.month ? parseInt(sp.month, 10) : now.getMonth()
    const yearParam = sp?.year ? parseInt(sp.year, 10) : now.getFullYear()
    const startOfMonth = new Date(yearParam, monthParam, 1)
    const endOfMonth = new Date(yearParam, monthParam + 1, 0, 23, 59, 59, 999)

    const [transactions, pendingTx, period, recapCards] = await Promise.all([
        prisma.transaction.findMany({
            where: {
                status: { in: ['FINALIZED', 'RECORDED', 'PENDING_PROOF', ''] },
                date: {
                    gte: startOfMonth,
                    lte: endOfMonth
                }
            },
            include: {
                createdBy: {
                    select: {
                        name: true
                    }
                }
            },
            orderBy: {
                date: 'desc'
            },
            take: 5000
        }),
        prisma.transaction.findMany({
            where: { status: { in: ['PENDING_PROOF'] } },
            select: { status: true }
        }),
        prisma.balancePeriod.findUnique({
            where: { month_year: { month: monthParam, year: yearParam } }
        }),
        getRecapCardSettings()
    ])

    const pendingCounts = {
        pendingProof: pendingTx.filter((t) => t.status === 'PENDING_PROOF').length,
        awaitingValidation: 0
    }

    const serialized = transactions.map((t) => ({
        ...t,
        date: toDayKey(t.date),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        createdBy: { name: t.createdBy.name }
    }))

    const txForBalance = transactions.filter((t) => t.category !== 'SOLD OVERTURE')
    const totalsForMonth = {
        totalIn: txForBalance.filter((t) => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0),
        totalOut: txForBalance.filter((t) => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)
    }
    const openingBalance = period?.openingBalance ?? 0
    const currentBalance = openingBalance + totalsForMonth.totalIn - totalsForMonth.totalOut

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <RecapDashboard
                userRole={session.user.role}
                transactions={serialized}
                pendingCounts={pendingCounts}
                month={monthParam}
                year={yearParam}
                openingBalance={openingBalance}
                closingBalance={period?.closingBalance ?? null}
                periodStatus={period?.status ?? 'UNSET'}
                currentBalance={currentBalance}
                recapCards={recapCards}
            />
        </DashboardLayout>
    )
}
