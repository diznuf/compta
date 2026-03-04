import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { CaisseDashboard } from '@/components/CaisseDashboard'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse, toDayKey } from '@/lib/caisse'
import { isAdmin } from '@/lib/authz'
import { getCaisseFormOptions } from '@/lib/caisse-options'
import { LayoutDashboard, FileText, DollarSign, Users, Settings } from 'lucide-react'
import { fr } from '@/lib/translations'

function toDate(day: string) {
    return new Date(`${day}T00:00:00`)
}

export default async function CaissePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
    const session = await auth()
    if (!session) redirect('/login')
    if (!canAccessCaisse(session.user.role)) redirect('/dashboard')

    const sp = await searchParams
    const today = new Date()
    const selectedDayKey = sp?.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : toDayKey(today)
    const selectedDate = toDate(selectedDayKey)

    const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
    const monthEnd = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1)

    const [days, currentDay, formOptions] = await Promise.all([
        prisma.caisseDay.findMany({
            where: {
                date: {
                    gte: monthStart,
                    lt: monthEnd
                }
            },
            include: {
                movements: { select: { amount: true, type: true } }
            },
            orderBy: { date: 'desc' }
        }),
        prisma.caisseDay.findUnique({
            where: { day: selectedDayKey },
            include: {
                createdBy: { select: { id: true, name: true, role: true } },
                submittedBy: { select: { id: true, name: true } },
                validatedBy: { select: { id: true, name: true } },
                movements: {
                    include: {
                        recapTransaction: { select: { id: true } }
                    },
                    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }]
                }
            }
        }),
        getCaisseFormOptions()
    ])

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> }
    ]
    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }
    if (isAdmin(session.user.role)) {
        navigation.push({ name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> })
    }

    const daySummaries = days.map((d) => {
        const totalIn = d.movements.filter((m) => m.type === 'IN').reduce((s, m) => s + m.amount, 0)
        const totalOut = d.movements.filter((m) => m.type === 'OUT').reduce((s, m) => s + m.amount, 0)
        return {
            id: d.id,
            day: d.day,
            status: d.status,
            openingBalance: d.openingBalance,
            closingBalance: d.closingBalance,
            movementCount: d.movements.length,
            totalIn,
            totalOut
        }
    })

    const currentDaySerialized = currentDay
        ? {
            ...currentDay,
            printedAt: currentDay.printedAt?.toISOString() ?? null,
            movements: currentDay.movements.map((m) => ({
                ...m,
                date: m.date.toISOString()
            }))
        }
        : null

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <CaisseDashboard
                key={selectedDayKey}
                userRole={session.user.role}
                selectedDayKey={selectedDayKey}
                days={daySummaries}
                currentDay={currentDaySerialized}
                formOptions={formOptions}
            />
        </DashboardLayout>
    )
}
