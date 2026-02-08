import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { RequestForm } from '@/components/RequestForm'
import { LayoutDashboard, FileText, DollarSign, Users } from 'lucide-react'
import { fr } from '@/lib/translations'

export default async function NewRequestPage() {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    // Only Magasin and General Resources can create requests
    if (session.user.role !== 'MAGASIN' && session.user.role !== 'GENERAL_RESOURCES') {
        redirect('/dashboard')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="max-w-3xl">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-slate-900">{fr.requests.createRequest}</h1>
                    <p className="text-slate-600 mt-1">Remplissez le formulaire ci-dessous pour soumettre une nouvelle demande d'achat</p>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8">
                    <RequestForm userId={session.user.id} userName={session.user.name} />
                </div>
            </div>
        </DashboardLayout>
    )
}
