import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, TrendingUp, TrendingDown, DollarSign as Money } from 'lucide-react'
import { fr } from '@/lib/translations'

export default async function CashierDashboardPage() {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    // Redirect non-cashdesk users
    if (session.user.role !== 'CASHDESK' && session.user.role !== 'SUPERADMIN') {
        redirect('/dashboard')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]

    // Get today's transactions
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const todayTransactions = await prisma.transaction.findMany({
        where: {
            date: {
                gte: today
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
        }
    })

    // Calculate totals
    const todayIn = todayTransactions
        .filter(t => t.type === 'IN')
        .reduce((sum, t) => sum + t.amount, 0)

    const todayOut = todayTransactions
        .filter(t => t.type === 'OUT')
        .reduce((sum, t) => sum + t.amount, 0)

    const todayBalance = todayIn - todayOut

    // Get cash transactions (Espèces) from today
    const cashTransactions = todayTransactions.filter(t => t.paymentMode === 'ESPECES')
    const cashIn = cashTransactions.filter(t => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0)
    const cashOut = cashTransactions.filter(t => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)
    const cashBalance = cashIn - cashOut

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Caisse - Tableau de bord</h1>
                    <p className="text-slate-600 mt-1">Gestion quotidienne de la caisse</p>
                </div>

                {/* Today's Stats */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-slate-600">Entrées (Jour)</p>
                                <p className="text-2xl font-bold text-green-600 mt-2">+{todayIn.toFixed(2)} DA</p>
                            </div>
                            <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                                <TrendingUp className="h-6 w-6 text-green-600" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-slate-600">Sorties (Jour)</p>
                                <p className="text-2xl font-bold text-red-600 mt-2">-{todayOut.toFixed(2)} DA</p>
                            </div>
                            <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                                <TrendingDown className="h-6 w-6 text-red-600" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-slate-600">Solde Jour</p>
                                <p className={`text-2xl font-bold mt-2 ${todayBalance >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
                                    {todayBalance.toFixed(2)} DA
                                </p>
                            </div>
                            <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                                <Money className="h-6 w-6 text-blue-600" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-slate-600">Caisse Espèces</p>
                                <p className="text-2xl font-bold text-purple-600 mt-2">{cashBalance.toFixed(2)} DA</p>
                            </div>
                            <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center">
                                <DollarSign className="h-6 w-6 text-purple-600" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Quick Actions */}
                <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-lg p-6 text-white">
                    <h2 className="text-xl font-semibold mb-4">Actions rapides</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <a
                            href="/recap/new"
                            className="bg-white/20 hover:bg-white/30 rounded-lg p-4 transition-colors backdrop-blur-sm"
                        >
                            <h3 className="font-semibold">Nouvelle transaction</h3>
                            <p className="text-sm text-blue-100 mt-1">Enregistrer un mouvement de caisse</p>
                        </a>
                        <a
                            href="/recap"
                            className="bg-white/20 hover:bg-white/30 rounded-lg p-4 transition-colors backdrop-blur-sm"
                        >
                            <h3 className="font-semibold">Voir le récapitulatif</h3>
                            <p className="text-sm text-blue-100 mt-1">Consulter toutes les transactions</p>
                        </a>
                    </div>
                </div>

                {/* Today's Transactions */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h2 className="text-xl font-bold text-slate-900 mb-4">Transactions d'aujourd'hui ({todayTransactions.length})</h2>
                    <div className="space-y-3">
                        {todayTransactions.length === 0 ? (
                            <p className="text-slate-500 text-center py-8">Aucune transaction aujourd'hui</p>
                        ) : (
                            todayTransactions.slice(0, 10).map((transaction) => (
                                <div key={transaction.id} className="flex items-center justify-between p-4 rounded-lg hover:bg-slate-50 border border-slate-100">
                                    <div className="flex-1">
                                        <p className="font-medium text-slate-900">{transaction.description}</p>
                                        <p className="text-sm text-slate-600">{transaction.category} - {transaction.paymentMode}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className={`text-lg font-bold ${transaction.type === 'IN' ? 'text-green-600' : 'text-red-600'}`}>
                                            {transaction.type === 'IN' ? '+' : '-'}{transaction.amount.toFixed(2)} DA
                                        </p>
                                        <p className="text-xs text-slate-500">{new Date(transaction.date).toLocaleTimeString('fr-FR')}</p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
