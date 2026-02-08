import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { PrintButton } from '@/components/PrintButton'

export default async function DechargePage({ params }: { params: Promise<{ id: string }> }) {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    const { id } = await params

    const request = await prisma.request.findUnique({
        where: { id },
        include: {
            requester: {
                select: { name: true, email: true, role: true }
            }
        }
    })

    if (!request) {
        redirect('/requests')
    }

    // Only requester, accounting, or superadmin can view decharge
    const allowed =
        session.user.id === request.requesterId ||
        session.user.role === 'ACCOUNTING' ||
        session.user.role === 'SUPERADMIN'

    if (!allowed) {
        redirect('/requests')
    }

    // Decharge only makes sense for approved/completed requests
    if (request.status !== 'APPROVED' && request.status !== 'COMPLETED') {
        redirect(`/requests/${id}`)
    }

    return (
        <div className="min-h-screen bg-slate-100 py-10 px-4">
            <div className="max-w-3xl mx-auto bg-white shadow-lg border border-slate-200 rounded-xl p-10">
                <div className="flex items-start justify-between mb-8">
                    <div>
                        <p className="text-sm text-slate-500">Décharge de paiement</p>
                        <h1 className="text-2xl font-bold text-slate-900 mt-1">{request.title}</h1>
                        <p className="text-slate-600 mt-2">{request.description}</p>
                    </div>
                    <PrintButton label="Imprimer la décharge" />
                </div>

                <div className="grid grid-cols-2 gap-6 mb-8">
                    <div>
                        <p className="text-sm text-slate-500">Demandeur</p>
                        <p className="font-semibold text-slate-900">{request.requester.name}</p>
                        <p className="text-sm text-slate-600">{request.requester.email}</p>
                        <p className="text-sm text-slate-600">{request.requester.role}</p>
                    </div>
                    <div>
                        <p className="text-sm text-slate-500">Montant</p>
                        <p className="text-xl font-bold text-blue-600">{request.amount.toFixed(2)} DA</p>
                        <p className="text-sm text-slate-600 mt-1">Catégorie: {request.category}</p>
                        <p className="text-sm text-slate-600">Date: {new Date(request.createdAt).toLocaleDateString('fr-FR')}</p>
                    </div>
                </div>

                <div className="space-y-4 mb-8">
                    <p className="text-slate-800">
                        Je soussigné(e), <span className="font-semibold">{request.requester.name}</span>, atteste avoir reçu l'autorisation
                        d'achat pour la demande ci-dessus et m'engage à fournir la preuve d'achat et les justificatifs nécessaires.
                    </p>
                    <p className="text-slate-800">
                        Cette décharge confirme la prise en charge du montant indiqué pour la catégorie précisée. Toute dépense doit
                        être conforme aux procédures internes.
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200">
                    <div>
                        <p className="text-sm text-slate-500 mb-8">Signature du demandeur</p>
                        <div className="h-16 border-b border-slate-300" />
                    </div>
                    <div>
                        <p className="text-sm text-slate-500 mb-8">Signature (Comptabilité / Direction)</p>
                        <div className="h-16 border-b border-slate-300" />
                    </div>
                </div>
            </div>
        </div>
    )
}
