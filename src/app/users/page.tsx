import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users as UsersIcon, Plus, Trash2, Edit } from 'lucide-react'
import { fr } from '@/lib/translations'

async function deleteUser(userId: string) {
    'use server'
    await prisma.user.delete({
        where: { id: userId }
    })
}

export default async function UsersPage() {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    // Only Superadmin can manage users
    if (session.user.role !== 'SUPERADMIN') {
        redirect('/dashboard')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
        { name: fr.nav.users, href: '/users', icon: <UsersIcon className="h-5 w-5" /> },
    ]

    const users = await prisma.user.findMany({
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true,
            _count: {
                select: {
                    requests: true,
                    transactions: true
                }
            }
        },
        orderBy: {
            createdAt: 'desc'
        }
    })

    const telegramRows = await prisma.$queryRaw<Array<{ id: string; telegramChatId: string | null; telegramEnabled: number | boolean }>>`
        SELECT id, telegramChatId, telegramEnabled
        FROM users
    `
    const telegramByUserId = new Map(
        telegramRows.map((row) => [row.id, { chatId: row.telegramChatId, enabled: Boolean(row.telegramEnabled) }])
    )

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Gestion des utilisateurs</h1>
                        <p className="text-slate-600 mt-1">Gérer les comptes utilisateurs</p>
                    </div>
                    <a
                        href="/users/new"
                        className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                    >
                        <Plus className="h-5 w-5" />
                        Nouvel utilisateur
                    </a>
                </div>

                {/* Users Table */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Utilisateur</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Email</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Rôle</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Telegram</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Demandes</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Transactions</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Date création</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                {users.map((user) => (
                                    <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="font-medium text-slate-900">{user.name}</div>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-900">{user.email}</td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                                {user.role}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-900">
                                            {telegramByUserId.get(user.id)?.enabled && telegramByUserId.get(user.id)?.chatId ? (
                                                <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                                                    Active
                                                </span>
                                            ) : (
                                                <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                                                    Inactive
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-900">{user._count.requests}</td>
                                        <td className="px-6 py-4 text-sm text-slate-900">{user._count.transactions}</td>
                                        <td className="px-6 py-4 text-sm text-slate-900">
                                            {new Date(user.createdAt).toLocaleDateString('fr-FR')}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={`/users/${user.id}/edit`}
                                                    className="text-blue-600 hover:text-blue-700"
                                                >
                                                    <Edit className="h-5 w-5" />
                                                </a>
                                                <form action={deleteUser.bind(null, user.id)} className="inline">
                                                    <button
                                                        type="submit"
                                                        disabled={user.id === session.user.id}
                                                        className="text-red-600 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed"
                                                    >
                                                        <Trash2 className="h-5 w-5" />
                                                    </button>
                                                </form>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
