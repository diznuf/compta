import { auth } from '@/auth'
import { redirect, notFound } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, CheckCircle, XCircle, Download, Upload, Eye } from 'lucide-react'
import { fr } from '@/lib/translations'
import { isAdmin } from '@/lib/authz'
import { RequestEditModal } from '@/components/RequestEditModal'
import { ApproveRequestModal } from '@/components/ApproveRequestModal'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'

async function rejectRequest(requestId: string) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return

    await prisma.request.update({
        where: { id: requestId },
        data: { status: 'REJECTED' }
    })

    await prisma.activityLog.create({
        data: {
            userId: session.user.id,
            action: 'REQUEST_REJECTED',
            entityType: 'REQUEST',
            entityId: requestId
        }
    })

    const reqData = await prisma.request.findUnique({ where: { id: requestId }, select: { title: true, requesterId: true } })
    if (reqData) {
        await notify(reqData.requesterId, `Votre demande "${reqData.title}" a ete rejetee par ${session.user.name} / ${getDepartmentLabel(session.user.role)}.`, {
            type: 'REQUEST',
            link: `/requests/${requestId}`
        })
    }
}

export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const session = await auth()
    if (!session) redirect('/login')

    const { id } = await params

    const request = await prisma.request.findUnique({
        where: { id },
        include: {
            requester: { select: { name: true, role: true, email: true } },
            transaction: true
        }
    })

    if (!request) notFound()

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> }
    ]
    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }

    const canApprove = isAdmin(session.user.role)
    const isRequester = session.user.id === request.requesterId
    const canViewProof = !!request.proofOfPurchase && (isRequester || canApprove || session.user.role === 'CEO')
    const isImageProof = !!request.proofMime?.startsWith('image/')
    const proofViewHref = `/api/requests/${request.id}/proof`
    const proofDownloadHref = `${proofViewHref}?download=1`
    const txStatus = request.transaction?.status
    const requesterEditAllowed = isRequester && !request.proofOfPurchase && request.status !== 'COMPLETED'
    const accountingEditAllowed = session.user.role === 'ACCOUNTING' && !request.proofOfPurchase && request.status !== 'COMPLETED'
    const superAdminCanEdit = session.user.role === 'SUPERADMIN'
    const canEditRequest = requesterEditAllowed || accountingEditAllowed || superAdminCanEdit
    const serializedRequest = {
        id: request.id,
        title: request.title,
        description: request.description,
        amount: request.amount,
        category: request.category,
        preferredPaymentMode: request.preferredPaymentMode,
        status: request.status,
        proofOfPurchase: request.proofOfPurchase
    }

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="max-w-4xl">
                <div className="mb-6">
                    <a href="/requests" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                        ← Retour aux demandes
                    </a>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-6 border-b border-slate-200 bg-gradient-to-r from-blue-50 to-indigo-50">
                        <div className="flex items-start justify-between">
                            <div>
                                <h1 className="text-2xl font-bold text-slate-900 mb-2">{request.title}</h1>
                                <div className="flex items-center gap-3">
                                    <span
                                        className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${
                                            request.status === 'APPROVED'
                                                ? 'bg-green-100 text-green-700'
                                                : request.status === 'REJECTED'
                                                    ? 'bg-red-100 text-red-700'
                                                    : request.status === 'COMPLETED'
                                                        ? 'bg-blue-100 text-blue-700'
                                                        : 'bg-yellow-100 text-yellow-700'
                                        }`}
                                    >
                                        {request.status === 'PENDING' && fr.requests.pending}
                                        {request.status === 'APPROVED' && fr.requests.approved}
                                        {request.status === 'REJECTED' && fr.requests.rejected}
                                        {request.status === 'COMPLETED' && fr.requests.completed}
                                    </span>
                                    {txStatus === 'PENDING_PROOF' && (
                                        <span className="inline-flex px-3 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-700">
                                            Preuve en attente
                                        </span>
                                    )}
                                    {txStatus === 'FINALIZED' && (
                                        <span className="inline-flex px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                                            Preuve disponible
                                        </span>
                                    )}
                                    <span className="text-sm text-slate-600">
                                        {new Date(request.createdAt).toLocaleDateString('fr-FR')}
                                    </span>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-3xl font-bold text-blue-600">{request.amount.toFixed(2)} DA</div>
                                <div className="text-sm text-slate-600">
                                    {fr.requests.category}: {request.category}
                                </div>
                                {canEditRequest && (
                                    <div className="mt-3">
                                        <RequestEditModal request={serializedRequest} canEdit={canEditRequest} />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="p-6 space-y-6">
                        <div>
                            <h3 className="text-sm font-semibold text-slate-700 mb-2">Description</h3>
                            <p className="text-slate-900">{request.description}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-700 mb-1">Demandeur</h3>
                                <p className="text-slate-900">{request.requester.name}</p>
                                <p className="text-sm text-slate-600">{request.requester.role}</p>
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold text-slate-700 mb-1">Email</h3>
                                <p className="text-slate-900">{request.requester.email}</p>
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold text-slate-700 mb-1">Mode de paiement</h3>
                                <p className="text-slate-900">{request.preferredPaymentMode || 'Non spécifié'}</p>
                            </div>
                        </div>

                        {request.proofOfPurchase ? (
                            <div className="pt-4 border-t border-slate-200 space-y-3">
                                <div className="flex items-center gap-2">
                                    <FileText className="h-5 w-5 text-blue-600" />
                                    <h3 className="text-sm font-semibold text-slate-700">Preuve d'achat</h3>
                                </div>
                                {canViewProof ? (<div className="flex flex-wrap items-center gap-3">
                                    <a
                                        href={proofViewHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 transition-colors"
                                    >
                                        <Eye className="h-4 w-4" />
                                        Voir la preuve
                                    </a>
                                    <a
                                        href={proofDownloadHref}
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 text-slate-800 font-semibold hover:bg-slate-200 transition-colors"
                                    >
                                        <Download className="h-4 w-4" />
                                        Télécharger
                                    </a>
                                </div>) : (<p className="text-sm text-slate-600">Vous n&apos;avez pas l&apos;autorisation de consulter cette preuve.</p>)}
                                {canViewProof && isImageProof && (
                                    <div className="mt-2 rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                                        <img
                                            src={proofViewHref}
                                            alt="Preuve d'achat"
                                            className="max-h-[420px] w-full object-contain bg-white"
                                        />
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="pt-4 border-t border-slate-200">
                                <p className="text-sm text-slate-600">Aucune preuve d'achat n'a encore été téléversée.</p>
                            </div>
                        )}

                        {request.status === 'APPROVED' && (
                            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                                <div className="flex items-center gap-2 mb-2">
                                    <CheckCircle className="h-5 w-5 text-green-600" />
                                    <h3 className="font-semibold text-green-900">Demande approuvée</h3>
                                </div>
                                <p className="text-sm text-green-700">
                                    Cette demande a été approuvée. Vous pouvez maintenant procéder à l'achat.
                                </p>
                            </div>
                        )}

                        {request.status === 'REJECTED' && (
                            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                                <div className="flex items-center gap-2 mb-2">
                                    <XCircle className="h-5 w-5 text-red-600" />
                                    <h3 className="font-semibold text-red-900">Demande rejetée</h3>
                                </div>
                                <p className="text-sm text-red-700">Cette demande a été rejetée.</p>
                            </div>
                        )}

                        {/* Actions */}
                        {request.status === 'PENDING' && canApprove && (
                            <div className="flex gap-3 pt-4 border-t border-slate-200">
                                <ApproveRequestModal request={serializedRequest} requesterName={request.requester.name} />
                                <form action={rejectRequest.bind(null, request.id)}>
                                    <button
                                        type="submit"
                                        className="flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 transition-all shadow-lg hover:shadow-xl"
                                    >
                                        <XCircle className="h-5 w-5" />
                                        {fr.requests.reject}
                                    </button>
                                </form>
                            </div>
                        )}

                        {request.status === 'APPROVED' && isRequester && (
                            <div className="pt-4 border-t border-slate-200">
                                <h3 className="font-semibold text-slate-900 mb-3">Actions</h3>
                                <div className="flex gap-3">
                                    <a
                                        href={`/requests/${request.id}/decharge`}
                                        className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition-all"
                                    >
                                        <Download className="h-5 w-5" />
                                        Télécharger décharge
                                    </a>
                                    <a
                                        href={`/requests/${request.id}/upload-proof`}
                                        className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-all"
                                    >
                                        <Upload className="h-5 w-5" />
                                        Téléverser preuve d'achat
                                    </a>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
