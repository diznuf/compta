import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { TransactionForm } from '@/components/TransactionForm'
import { LayoutDashboard, FileText, DollarSign, Users } from 'lucide-react'
import { fr } from '@/lib/translations'
import { isAdmin } from '@/lib/authz'

export default async function NewTransactionPage() {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    // Recap transactions are managed by accounting/admin (cashdesk uses /caisse)
    if (!isAdmin(session.user.role)) {
        redirect('/dashboard')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]

    const role = session.user.role as string
    if (role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="max-w-4xl">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-slate-900">{fr.recap.addTransaction}</h1>
                    <p className="text-slate-600 mt-1">Ajouter une nouvelle transaction au récapitulatif de trésorerie</p>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8">
                    <TransactionForm userId={session.user.id} />
                </div>
            </div>
        </DashboardLayout>
    )
}
