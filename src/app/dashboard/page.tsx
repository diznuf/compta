import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, TrendingUp, TrendingDown, Clock, CheckCircle2, FileCheck, FileText as FileIcon, Settings } from 'lucide-react'
import { fr } from '@/lib/translations'
import { isAdmin } from '@/lib/authz'

export default async function DashboardPage() {
    const session = await auth()

    if (!session?.user?.role || !session.user.id) {
        redirect('/login')
    }

    // Redirect CASHDESK to specialized dashboard
    if (session.user.role === 'CASHDESK') {
        redirect('/cashier')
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

    const isAdminDashboard = isAdmin(session.user.role)

    // User dashboard (requesters)
    if (!isAdminDashboard) {
        const userRequests = await prisma.request.findMany({
            where: { requesterId: session.user.id },
            orderBy: { createdAt: 'desc' }
        })

        const pending = userRequests.filter((r) => r.status === 'PENDING').length
        const approved = userRequests.filter((r) => r.status === 'APPROVED').length
        const completed = userRequests.filter((r) => r.status === 'COMPLETED').length
        const totalRequested = userRequests.reduce((sum, r) => sum + r.amount, 0)
        const pendingAmount = userRequests.filter((r) => r.status === 'PENDING').reduce((sum, r) => sum + r.amount, 0)

        return (
            <DashboardLayout user={session.user} navigation={navigation}>
                <div className="space-y-6">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900">Tableau demandeur</h1>
                            <p className="text-slate-600 mt-1">Suivez vos demandes et leur statut en un coup d'œil.</p>
                        </div>
                        {(session.user.role === 'MAGASIN' || session.user.role === 'GENERAL_RESOURCES') && (
                            <a
                                href="/requests/new"
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                            >
                                + Nouvelle demande
                            </a>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Total demandé</p>
                            <p className="text-2xl font-bold text-blue-600 mt-2">{totalRequested.toFixed(2)} DA</p>
                            <p className="text-xs text-slate-500 mt-1">Toutes vos demandes</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">En attente</p>
                            <p className="text-2xl font-bold text-orange-600 mt-2">{pending}</p>
                            <p className="text-xs text-slate-500 mt-1">{pendingAmount.toFixed(2)} DA</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Approuvées</p>
                            <p className="text-2xl font-bold text-green-600 mt-2">{approved}</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Terminées</p>
                            <p className="text-2xl font-bold text-indigo-600 mt-2">{completed}</p>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
                        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <FileIcon className="h-5 w-5 text-blue-600" />
                                <h2 className="text-lg font-semibold text-slate-900">Vos demandes récentes</h2>
                            </div>
                            <a href="/requests" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                                Voir toutes les demandes
                            </a>
                        </div>
                        <div className="divide-y divide-slate-200">
                            {userRequests.length === 0 ? (
                                <div className="p-6 text-sm text-slate-600">Aucune demande pour le moment.</div>
                            ) : (
                                userRequests.slice(0, 6).map((request) => (
                                    <a
                                        key={request.id}
                                        href={`/requests/${request.id}`}
                                        className="flex items-center justify-between p-5 hover:bg-slate-50 transition-colors"
                                    >
                                        <div>
                                            <p className="font-semibold text-slate-900">{request.title}</p>
                                            <p className="text-xs text-slate-500">{new Date(request.createdAt).toLocaleDateString('fr-FR')}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold text-slate-900">{request.amount.toFixed(2)} DA</p>
                                            <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                                                request.status === 'APPROVED'
                                                    ? 'bg-green-100 text-green-700'
                                                    : request.status === 'REJECTED'
                                                        ? 'bg-red-100 text-red-700'
                                                        : request.status === 'COMPLETED'
                                                            ? 'bg-blue-100 text-blue-700'
                                                            : 'bg-yellow-100 text-yellow-700'
                                            }`}>
                                                {request.status}
                                            </span>
                                        </div>
                                    </a>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </DashboardLayout>
        )
    }

    // Get financial data
    const transactions = await prisma.transaction.findMany({
        orderBy: { date: 'desc' },
        take: 100
    })

    const requests = await prisma.request.findMany({
        include: {
            requester: {
                select: { name: true }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: 50
    })

    // Calculate KPIs
    const totalIncome = transactions.filter(t => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0)
    const totalExpenses = transactions.filter(t => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)
    const balance = totalIncome - totalExpenses

    const pendingRequests = requests.filter(r => r.status === 'PENDING').length
    const approvedRequests = requests.filter(r => r.status === 'APPROVED').length
    const completedRequests = requests.filter(r => r.status === 'COMPLETED').length

    const pendingAmount = requests
        .filter(r => r.status === 'PENDING')
        .reduce((sum, r) => sum + r.amount, 0)

    // Calculate this month's data
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const thisMonthTransactions = transactions.filter(t => new Date(t.date) >= startOfMonth)
    const thisMonthIncome = thisMonthTransactions.filter(t => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0)
    const thisMonthExpenses = thisMonthTransactions.filter(t => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)

    // Get top spending categories
    const categorySpending: Record<string, number> = {}
    transactions.filter(t => t.type === 'OUT').forEach(t => {
        categorySpending[t.category] = (categorySpending[t.category] || 0) + t.amount
    })
    const topCategories = Object.entries(categorySpending)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Tableau de bord</h1>
                    <p className="text-slate-600 mt-1">Vue d'ensemble de la gestion financière</p>
                </div>

                {/* Main KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl shadow-lg p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <TrendingUp className="h-8 w-8 opacity-80" />
                            <span className="text-sm font-medium opacity-90">Total</span>
                        </div>
                        <p className="text-3xl font-bold">{totalIncome.toFixed(2)} DA</p>
                        <p className="text-sm opacity-90 mt-1">Revenus totaux</p>
                    </div>

                    <div className="bg-gradient-to-br from-red-500 to-rose-600 rounded-xl shadow-lg p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <TrendingDown className="h-8 w-8 opacity-80" />
                            <span className="text-sm font-medium opacity-90">Total</span>
                        </div>
                        <p className="text-3xl font-bold">{totalExpenses.toFixed(2)} DA</p>
                        <p className="text-sm opacity-90 mt-1">Dépenses totales</p>
                    </div>

                    <div className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <DollarSign className="h-8 w-8 opacity-80" />
                            <span className="text-sm font-medium opacity-90">Solde</span>
                        </div>
                        <p className="text-3xl font-bold">{balance.toFixed(2)} DA</p>
                        <p className="text-sm opacity-90 mt-1">Balance générale</p>
                    </div>

                    <div className="bg-gradient-to-br from-orange-500 to-amber-600 rounded-xl shadow-lg p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <Clock className="h-8 w-8 opacity-80" />
                            <span className="text-sm font-medium opacity-90">En attente</span>
                        </div>
                        <p className="text-3xl font-bold">{pendingAmount.toFixed(2)} DA</p>
                        <p className="text-sm opacity-90 mt-1">{pendingRequests} demandes</p>
                    </div>
                </div>

                {/* Monthly Performance */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <h2 className="text-xl font-bold text-slate-900 mb-4">Performance du mois</h2>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-4 bg-green-50 rounded-lg">
                                <div>
                                    <p className="text-sm font-medium text-green-900">Revenus ce mois</p>
                                    <p className="text-2xl font-bold text-green-600">{thisMonthIncome.toFixed(2)} DA</p>
                                </div>
                                <TrendingUp className="h-8 w-8 text-green-600" />
                            </div>
                            <div className="flex items-center justify-between p-4 bg-red-50 rounded-lg">
                                <div>
                                    <p className="text-sm font-medium text-red-900">Dépenses ce mois</p>
                                    <p className="text-2xl font-bold text-red-600">{thisMonthExpenses.toFixed(2)} DA</p>
                                </div>
                                <TrendingDown className="h-8 w-8 text-red-600" />
                            </div>
                            <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                                <div>
                                    <p className="text-sm font-medium text-blue-900">Balance du mois</p>
                                    <p className="text-2xl font-bold text-blue-600">{(thisMonthIncome - thisMonthExpenses).toFixed(2)} DA</p>
                                </div>
                                <DollarSign className="h-8 w-8 text-blue-600" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <h2 className="text-xl font-bold text-slate-900 mb-4">État des demandes</h2>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-4 bg-yellow-50 rounded-lg">
                                <div className="flex items-center gap-3">
                                    <Clock className="h-8 w-8 text-yellow-600" />
                                    <div>
                                        <p className="text-sm font-medium text-yellow-900">En attente</p>
                                        <p className="text-2xl font-bold text-yellow-600">{pendingRequests}</p>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-green-50 rounded-lg">
                                <div className="flex items-center gap-3">
                                    <CheckCircle2 className="h-8 w-8 text-green-600" />
                                    <div>
                                        <p className="text-sm font-medium text-green-900">Approuvées</p>
                                        <p className="text-2xl font-bold text-green-600">{approvedRequests}</p>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                                <div className="flex items-center gap-3">
                                    <FileCheck className="h-8 w-8 text-blue-600" />
                                    <div>
                                        <p className="text-sm font-medium text-blue-900">Complétées</p>
                                        <p className="text-2xl font-bold text-blue-600">{completedRequests}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Top Spending Categories */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h2 className="text-xl font-bold text-slate-900 mb-4">Top catégories de dépenses</h2>
                    <div className="space-y-3">
                        {topCategories.map(([category, amount], index) => {
                            const percentage = (amount / totalExpenses) * 100
                            return (
                                <div key={category} className="flex items-center gap-4">
                                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-sm">
                                        {index + 1}
                                    </span>
                                    <div className="flex-1">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-medium text-slate-900">{category}</span>
                                            <span className="text-sm font-bold text-slate-700">{amount.toFixed(2)} DA</span>
                                        </div>
                                        <div className="w-full bg-slate-200 rounded-full h-2">
                                            <div
                                                className="bg-gradient-to-r from-blue-500 to-indigo-600 h-2 rounded-full"
                                                style={{ width: `${percentage}%` }}
                                            />
                                        </div>
                                    </div>
                                    <span className="text-sm text-slate-600 w-16 text-right">{percentage.toFixed(1)}%</span>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Recent Activity */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h2 className="text-xl font-bold text-slate-900 mb-4">Activité récente</h2>
                    <div className="space-y-3">
                        {requests.slice(0, 5).map((request) => (
                            <a
                                key={request.id}
                                href={`/requests/${request.id}`}
                                className="flex items-center justify-between p-4 rounded-lg hover:bg-slate-50 border border-slate-100 transition-colors"
                            >
                                <div className="flex-1">
                                    <p className="font-medium text-slate-900">{request.title}</p>
                                    <p className="text-sm text-slate-600">{request.requester.name} - {request.category}</p>
                                </div>
                                <div className="text-right">
                                    <p className="font-bold text-slate-900">{request.amount.toFixed(2)} DA</p>
                                    <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${request.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                            request.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                request.status === 'COMPLETED' ? 'bg-blue-100 text-blue-700' :
                                                    'bg-yellow-100 text-yellow-700'
                                        }`}>
                                        {request.status}
                                    </span>
                                </div>
                            </a>
                        ))}
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
