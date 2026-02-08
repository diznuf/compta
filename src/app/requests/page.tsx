import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, CheckCircle, XCircle, Clock, Settings, BadgeCheck, AlertCircle } from 'lucide-react'
import { fr } from '@/lib/translations'
import { isAdmin } from '@/lib/authz'

type SearchParams = Promise<{
    q?: string
    status?: string
    proof?: string
    role?: string
    page?: string
    from?: string
    to?: string
}>

export default async function RequestsPage({ searchParams }: { searchParams: SearchParams }) {
    const session = await auth()
    if (!session) redirect('/login')
    const sp = await searchParams

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]
    if (session.user.role === 'SUPERADMIN') navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    if (isAdmin(session.user.role)) navigation.push({ name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> })

    const isAccountingView = isAdmin(session.user.role)
    const pageSize = 10
    const page = Math.max(parseInt(sp?.page || '1', 10) || 1, 1)
    const statusFilter = sp?.status || ''
    const proofFilter = sp?.proof || ''
    const roleFilter = sp?.role || ''
    const q = (sp?.q || '').trim()
    const from = sp?.from || ''
    const to = sp?.to || ''

    const makeWhere = (extra?: any) => {
        const where: any = extra || {}
        if (statusFilter) where.status = statusFilter
        if (proofFilter === 'has') where.proofOfPurchase = { not: null }
        if (proofFilter === 'none') where.proofOfPurchase = null
        if (q) {
            where.OR = [
                { title: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } }
            ]
        }
        if (!isAccountingView) {
            where.requesterId = session.user.id
        }
        if (from || to) {
            where.createdAt = {}
            if (from) where.createdAt.gte = new Date(from)
            if (to) where.createdAt.lte = new Date(to)
        }
        return where
    }

    const proofBadge = (req: Awaited<ReturnType<typeof prisma.request.findMany>>[number]) => {
        if (req.proofOfPurchase) return { color: 'bg-emerald-100 text-emerald-700', label: 'Preuve disponible', icon: <BadgeCheck className="h-3 w-3" /> }
        if (req.status === 'APPROVED') return { color: 'bg-orange-100 text-orange-700', label: 'Preuve en attente', icon: <AlertCircle className="h-3 w-3" /> }
        return null
    }

    const buildPageUrl = (p: number, role?: string) => {
        const params = new URLSearchParams()
        if (q) params.set('q', q)
        if (statusFilter) params.set('status', statusFilter)
        if (proofFilter) params.set('proof', proofFilter)
        if (role || roleFilter) params.set('role', role || roleFilter)
        if (from) params.set('from', from)
        if (to) params.set('to', to)
        params.set('page', p.toString())
        return `?${params.toString()}`
    }

    if (isAccountingView) {
        const fetchMag = roleFilter === 'GENERAL_RESOURCES' ? Promise.resolve([]) : prisma.request.findMany({
            where: makeWhere({ requester: { role: 'MAGASIN' } }),
            include: { requester: { select: { name: true, role: true } } },
            orderBy: { createdAt: 'desc' },
            take: pageSize,
            skip: (page - 1) * pageSize
        })
        const fetchGen = roleFilter === 'MAGASIN' ? Promise.resolve([]) : prisma.request.findMany({
            where: makeWhere({ requester: { role: 'GENERAL_RESOURCES' } }),
            include: { requester: { select: { name: true, role: true } } },
            orderBy: { createdAt: 'desc' },
            take: pageSize,
            skip: (page - 1) * pageSize
        })
        const [magasinRequests, genResRequests, totalMag, totalGen] = await Promise.all([
            fetchMag,
            fetchGen,
            roleFilter === 'GENERAL_RESOURCES' ? Promise.resolve(0) : prisma.request.count({ where: makeWhere({ requester: { role: 'MAGASIN' } }) }),
            roleFilter === 'MAGASIN' ? Promise.resolve(0) : prisma.request.count({ where: makeWhere({ requester: { role: 'GENERAL_RESOURCES' } }) })
        ])

        const totalPagesMag = Math.max(Math.ceil(totalMag / pageSize), 1)
        const totalPagesGen = Math.max(Math.ceil(totalGen / pageSize), 1)

        const renderCard = (request: (typeof magasinRequests)[number]) => {
            const badge = proofBadge(request)
            return (
                <div key={request.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between">
                        <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                <h3 className="text-lg font-semibold text-slate-900">{request.title}</h3>
                                <span className={`inline-flex px-3 py-1 rounded-full text-xs font-medium ${request.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                        request.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                            request.status === 'COMPLETED' ? 'bg-blue-100 text-blue-700' :
                                                'bg-yellow-100 text-yellow-700'
                                    }`}>
                                    {request.status === 'PENDING' && <Clock className="h-3 w-3 mr-1 inline" />}
                                    {request.status === 'APPROVED' && <CheckCircle className="h-3 w-3 mr-1 inline" />}
                                    {request.status === 'REJECTED' && <XCircle className="h-3 w-3 mr-1 inline" />}
                                    {request.status === 'PENDING' && fr.requests.pending}
                                    {request.status === 'APPROVED' && fr.requests.approved}
                                    {request.status === 'REJECTED' && fr.requests.rejected}
                                    {request.status === 'COMPLETED' && fr.requests.completed}
                                </span>
                                {badge && (
                                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${badge.color}`}>
                                        {badge.icon}
                                        {badge.label}
                                    </span>
                                )}
                            </div>
                            <p className="text-slate-600 text-sm mb-3">{request.description}</p>
                            <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                                <span>{fr.requests.category}: <span className="font-medium text-slate-900">{request.category}</span></span>
                                <span>{fr.requests.amount}: <span className="font-medium text-blue-600">{request.amount.toFixed(2)} DA</span></span>
                                <span>{fr.requests.requester}: <span className="font-medium text-slate-900">{request.requester.name}</span></span>
                                <span>{fr.requests.date}: <span className="font-medium text-slate-900">{new Date(request.createdAt).toLocaleDateString('fr-FR')}</span></span>
                            </div>
                        </div>
                        <div className="flex gap-2 ml-4">
                            <a
                                href={`/requests/${request.id}`}
                                className="px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                                {fr.requests.view}
                            </a>
                        </div>
                    </div>
                </div>
            )
        }

        return (
            <DashboardLayout user={session.user} navigation={navigation}>
                <div className="space-y-6">
                    <div className="flex justify-between items-center">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900">{fr.requests.title}</h1>
                            <p className="text-slate-600 mt-1">{fr.requests.description}</p>
                        </div>
                    </div>
                    <form className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" method="GET">
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Recherche</label>
                            <input
                                name="q"
                                defaultValue={q}
                                placeholder="Titre ou description..."
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Statut</label>
                            <select
                                name="status"
                                defaultValue={statusFilter}
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            >
                                <option value="">Tous</option>
                                <option value="PENDING">En attente</option>
                                <option value="APPROVED">Approuvée</option>
                                <option value="REJECTED">Rejetée</option>
                                <option value="COMPLETED">Terminée</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Preuve</label>
                            <select
                                name="proof"
                                defaultValue={proofFilter}
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            >
                                <option value="">Toutes</option>
                                <option value="has">Avec preuve</option>
                                <option value="none">Sans preuve</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Origine</label>
                            <select
                                name="role"
                                defaultValue={roleFilter}
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            >
                                <option value="">Tous</option>
                                <option value="MAGASIN">Magasin</option>
                                <option value="GENERAL_RESOURCES">Moyens généraux</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Du</label>
                            <input
                                type="date"
                                name="from"
                                defaultValue={from}
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Au</label>
                            <input
                                type="date"
                                name="to"
                                defaultValue={to}
                                className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            />
                        </div>
                        <input type="hidden" name="page" value="1" />
                        <div className="flex items-end">
                            <button
                                type="submit"
                                className="w-full bg-blue-600 text-white px-3 py-2 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
                            >
                                Filtrer
                            </button>
                        </div>
                    </form>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-semibold text-slate-900">Moyens généraux</h2>
                                    <p className="text-sm text-slate-600">Demandes des moyens généraux</p>
                                </div>
                                <span className="text-sm font-semibold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">{totalGen}</span>
                            </div>
                            {genResRequests.length === 0 ? (
                                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
                                    <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                                    <p className="text-slate-500">{fr.requests.noRequests}</p>
                                </div>
                            ) : (
                                genResRequests.map(renderCard)
                            )}
                            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2">
                                <span className="text-sm text-slate-600">Page {page} / {totalPagesGen}</span>
                                <div className="flex items-center gap-2">
                                    <a href={buildPageUrl(Math.max(page - 1, 1), 'GENERAL_RESOURCES')} className={`px-3 py-1 rounded-lg border text-sm font-semibold ${page <= 1 ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Précédent</a>
                                    <a href={buildPageUrl(Math.min(page + 1, totalPagesGen), 'GENERAL_RESOURCES')} className={`px-3 py-1 rounded-lg border text-sm font-semibold ${page >= totalPagesGen ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Suivant</a>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-semibold text-slate-900">Magasin</h2>
                                    <p className="text-sm text-slate-600">Demandes du Magasin</p>
                                </div>
                                <span className="text-sm font-semibold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">{totalMag}</span>
                            </div>
                            {magasinRequests.length === 0 ? (
                                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
                                    <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                                    <p className="text-slate-500">{fr.requests.noRequests}</p>
                                </div>
                            ) : (
                                magasinRequests.map(renderCard)
                            )}
                            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2">
                                <span className="text-sm text-slate-600">Page {page} / {totalPagesMag}</span>
                                <div className="flex items-center gap-2">
                                    <a href={buildPageUrl(Math.max(page - 1, 1), 'MAGASIN')} className={`px-3 py-1 rounded-lg border text-sm font-semibold ${page <= 1 ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Précédent</a>
                                    <a href={buildPageUrl(Math.min(page + 1, totalPagesMag), 'MAGASIN')} className={`px-3 py-1 rounded-lg border text-sm font-semibold ${page >= totalPagesMag ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Suivant</a>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </DashboardLayout>
        )
    }

    // Non-accounting view
    const where = makeWhere()
    where.requesterId = session.user.id
    const [requests, total] = await Promise.all([
        prisma.request.findMany({
            where,
            include: { requester: { select: { name: true, role: true } } },
            orderBy: { createdAt: 'desc' },
            take: pageSize,
            skip: (page - 1) * pageSize
        }),
        prisma.request.count({ where })
    ])
    const totalPages = Math.max(Math.ceil(total / pageSize), 1)

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">{fr.requests.title}</h1>
                        <p className="text-slate-600 mt-1">{fr.requests.description}</p>
                    </div>
                    {(session.user.role === 'MAGASIN' || session.user.role === 'GENERAL_RESOURCES') && (
                        <a
                            href="/requests/new"
                            className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                        >
                            + {fr.requests.newRequest}
                        </a>
                    )}
                </div>

                <div className="grid gap-4">
                    {requests.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                            <FileText className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500">{fr.requests.noRequests}</p>
                        </div>
                    ) : (
                        requests.map((request) => {
                            const badge = proofBadge(request)
                            return (
                                <div key={request.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow">
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1">
                                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                                <h3 className="text-lg font-semibold text-slate-900">{request.title}</h3>
                                                <span className={`inline-flex px-3 py-1 rounded-full text-xs font-medium ${request.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                                        request.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                            request.status === 'COMPLETED' ? 'bg-blue-100 text-blue-700' :
                                                                'bg-yellow-100 text-yellow-700'
                                                    }`}>
                                                    {request.status === 'PENDING' && <Clock className="h-3 w-3 mr-1 inline" />}
                                                    {request.status === 'APPROVED' && <CheckCircle className="h-3 w-3 mr-1 inline" />}
                                                    {request.status === 'REJECTED' && <XCircle className="h-3 w-3 mr-1 inline" />}
                                                    {request.status === 'PENDING' && fr.requests.pending}
                                                    {request.status === 'APPROVED' && fr.requests.approved}
                                                    {request.status === 'REJECTED' && fr.requests.rejected}
                                                    {request.status === 'COMPLETED' && fr.requests.completed}
                                                </span>
                                                {badge && (
                                                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${badge.color}`}>
                                                        {badge.icon}
                                                        {badge.label}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-slate-600 text-sm mb-3">{request.description}</p>
                                            <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                                                <span>{fr.requests.category}: <span className="font-medium text-slate-900">{request.category}</span></span>
                                                <span>{fr.requests.amount}: <span className="font-medium text-blue-600">{request.amount.toFixed(2)} DA</span></span>
                                                <span>{fr.requests.requester}: <span className="font-medium text-slate-900">{request.requester.name}</span></span>
                                                <span>{fr.requests.date}: <span className="font-medium text-slate-900">{new Date(request.createdAt).toLocaleDateString('fr-FR')}</span></span>
                                            </div>
                                        </div>
                                        <div className="flex gap-2 ml-4">
                                            <a
                                                href={`/requests/${request.id}`}
                                                className="px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                            >
                                                {fr.requests.view}
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            )
                        })
                    )}
                </div>

                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-4 py-3">
                    <span className="text-sm text-slate-600">
                        Page {page} / {totalPages} — {total} résultats
                    </span>
                    <div className="flex items-center gap-2">
                        <a
                            href={buildPageUrl(Math.max(page - 1, 1))}
                            className={`px-3 py-2 rounded-lg border text-sm font-semibold ${page <= 1 ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                        >
                            Précédent
                        </a>
                        <a
                            href={buildPageUrl(Math.min(page + 1, totalPages))}
                            className={`px-3 py-2 rounded-lg border text-sm font-semibold ${page >= totalPages ? 'pointer-events-none opacity-50 border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                        >
                            Suivant
                        </a>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
