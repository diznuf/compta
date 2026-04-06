import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users as UsersIcon, Plus, Edit, UserCheck, UserX, MessageCircle, Link2, RefreshCw } from 'lucide-react'
import { fr } from '@/lib/translations'
import { getDepartmentLabel } from '@/lib/departments'

type TelegramUpdateResponse = {
    ok: boolean
    result?: Array<{
        update_id: number
        message?: {
            date?: number
            text?: string
            chat?: { id?: number | string; type?: string }
            from?: { id?: number | string; is_bot?: boolean; first_name?: string; last_name?: string; username?: string }
        }
    }>
}

type TelegramStarter = {
    chatId: string
    username: string | null
    fullName: string
    startedAt: number
    text: string
}

async function toggleUserActive(userId: string, nextIsActive: boolean, currentUserId: string) {
    'use server'

    if (userId === currentUserId) {
        redirect('/users?error=self')
    }

    await prisma.user.update({
        where: { id: userId },
        data: {
            isActive: nextIsActive,
            deactivatedAt: nextIsActive ? null : new Date()
        }
    })

    redirect(`/users?status=${nextIsActive ? 'activated' : 'deactivated'}`)
}

async function assignTelegramChat(formData: FormData) {
    'use server'

    const userId = ((formData.get('userId') as string) ?? '').trim()
    const telegramChatId = ((formData.get('telegramChatId') as string) ?? '').trim()

    if (!userId || !telegramChatId) {
        redirect('/users?tab=telegram&error=telegram-missing')
    }

    try {
        await prisma.$executeRaw`
            UPDATE users
            SET telegramChatId = ${telegramChatId},
                telegramEnabled = true
            WHERE id = ${userId}
        `
    } catch {
        redirect('/users?tab=telegram&error=telegram-duplicate')
    }

    redirect('/users?tab=telegram&status=telegram-linked')
}

async function fetchTelegramStarters() {
    const token = process.env.TELEGRAM_BOT_TOKEN
    if (!token) {
        return { configured: false as const, error: null, starters: [] as TelegramStarter[] }
    }

    try {
        const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
            cache: 'no-store'
        })

        if (!res.ok) {
            return { configured: true as const, error: `Telegram API error ${res.status}`, starters: [] as TelegramStarter[] }
        }

        const data = await res.json() as TelegramUpdateResponse
        const startersByChatId = new Map<string, TelegramStarter>()

        for (const update of data.result ?? []) {
            const message = update.message
            const text = message?.text?.trim() ?? ''
            if (!text.toLowerCase().startsWith('/start')) continue

            const chatId = message?.chat?.id != null ? String(message.chat.id) : ''
            if (!chatId) continue

            const firstName = message?.from?.first_name?.trim() ?? ''
            const lastName = message?.from?.last_name?.trim() ?? ''
            const fullName = `${firstName} ${lastName}`.trim() || message?.from?.username || 'Utilisateur Telegram'
            const startedAt = message?.date ?? 0

            const existing = startersByChatId.get(chatId)
            if (!existing || startedAt > existing.startedAt) {
                startersByChatId.set(chatId, {
                    chatId,
                    username: message?.from?.username ?? null,
                    fullName,
                    startedAt,
                    text
                })
            }
        }

        const starters = Array.from(startersByChatId.values()).sort((left, right) => right.startedAt - left.startedAt)
        return { configured: true as const, error: null, starters }
    } catch {
        return { configured: true as const, error: 'Impossible de recuperer les mises a jour Telegram.', starters: [] as TelegramStarter[] }
    }
}

function formatTelegramDate(timestamp: number) {
    if (!timestamp) return '-'
    return new Date(timestamp * 1000).toLocaleString('fr-FR')
}

type UsersPageSearchParams = Promise<{
    status?: string
    error?: string
    tab?: string
}>

export default async function UsersPage({ searchParams }: { searchParams?: UsersPageSearchParams }) {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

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
            username: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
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

    const sp = searchParams ? await searchParams : undefined
    const activeTab = sp?.tab === 'telegram' ? 'telegram' : 'users'

    const telegramRows = await prisma.$queryRaw<Array<{ id: string; telegramChatId: string | null; telegramEnabled: number | boolean }>>`
        SELECT id, telegramChatId, telegramEnabled
        FROM users
    `
    const telegramByUserId = new Map(
        telegramRows.map((row) => [row.id, { chatId: row.telegramChatId, enabled: Boolean(row.telegramEnabled) }])
    )
    const assignedChatIds = new Set(
        telegramRows.map((row) => row.telegramChatId).filter((value): value is string => Boolean(value))
    )

    const telegramState = activeTab === 'telegram'
        ? await fetchTelegramStarters()
        : { configured: false as const, error: null as string | null, starters: [] as TelegramStarter[] }

    const unassignedStarters = telegramState.starters.filter((starter) => !assignedChatIds.has(starter.chatId))

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Gestion des utilisateurs</h1>
                        <p className="mt-1 text-slate-600">Comptes, acces et liaisons Telegram.</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                            <a
                                href="/users"
                                className={`rounded-xl px-4 py-2 text-sm font-semibold ${activeTab === 'users' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                                Utilisateurs
                            </a>
                            <a
                                href="/users?tab=telegram"
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${activeTab === 'telegram' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                                <MessageCircle className="h-4 w-4" />
                                Telegram
                            </a>
                        </div>
                        {activeTab === 'users' && (
                            <a
                                href="/users/new"
                                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 font-semibold text-white shadow-lg transition-all hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl"
                            >
                                <Plus className="h-5 w-5" />
                                Nouvel utilisateur
                            </a>
                        )}
                    </div>
                </div>

                {sp?.status === 'deactivated' && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                        Utilisateur desactive. Il ne pourra plus se connecter.
                    </div>
                )}

                {sp?.status === 'activated' && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                        Utilisateur reactive.
                    </div>
                )}

                {sp?.status === 'updated' && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                        Utilisateur mis a jour.
                    </div>
                )}

                {sp?.status === 'telegram-linked' && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                        Liaison Telegram enregistree et activee.
                    </div>
                )}

                {sp?.error === 'self' && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        Vous ne pouvez pas desactiver votre propre compte.
                    </div>
                )}

                {sp?.error === 'telegram-missing' && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        Selection utilisateur ou chat Telegram manquante.
                    </div>
                )}

                {sp?.error === 'telegram-duplicate' && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        Ce chat Telegram est deja attribue a un autre utilisateur.
                    </div>
                )}

                {activeTab === 'users' ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="border-b border-slate-200 bg-slate-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Utilisateur</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Email</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Role</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Statut</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Telegram</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Demandes</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Transactions</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Date creation</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {users.map((user) => (
                                        <tr key={user.id} className="transition-colors hover:bg-slate-50">
                                            <td className="px-6 py-4">
                                                <div className="font-medium text-slate-900">{user.name}</div>
                                                <div className="text-sm text-slate-500">@{user.username}</div>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-slate-900">{user.email}</td>
                                            <td className="px-6 py-4">
                                                <span className="inline-flex rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-700">
                                                    {getDepartmentLabel(user.role)}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-slate-900">
                                                {user.isActive ? (
                                                    <span className="inline-flex rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">
                                                        Actif
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700">
                                                        Inactif
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-slate-900">
                                                {telegramByUserId.get(user.id)?.enabled && telegramByUserId.get(user.id)?.chatId ? (
                                                    <span className="inline-flex rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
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
                                                        title="Modifier"
                                                    >
                                                        <Edit className="h-5 w-5" />
                                                    </a>
                                                    <form action={toggleUserActive.bind(null, user.id, !user.isActive, session.user.id)} className="inline">
                                                        <button
                                                            type="submit"
                                                            disabled={user.id === session.user.id && user.isActive}
                                                            className={`${user.isActive ? 'text-amber-600 hover:text-amber-700' : 'text-emerald-600 hover:text-emerald-700'} disabled:cursor-not-allowed disabled:opacity-30`}
                                                            title={user.isActive ? 'Desactiver' : 'Reactiver'}
                                                        >
                                                            {user.isActive ? <UserX className="h-5 w-5" /> : <UserCheck className="h-5 w-5" />}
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
                ) : (
                    <div className="space-y-6">
                        <div className="grid gap-4 lg:grid-cols-2">
                            <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700">Integration bot</p>
                                        <h2 className="mt-1 text-xl font-semibold text-slate-900">Demarrages Telegram</h2>
                                    </div>
                                    <a
                                        href="/users?tab=telegram"
                                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        Rafraichir
                                    </a>
                                </div>
                                {!telegramState.configured ? (
                                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                                        TELEGRAM_BOT_TOKEN n'est pas configure dans l'environnement.
                                    </div>
                                ) : telegramState.error ? (
                                    <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                                        {telegramState.error}
                                    </div>
                                ) : (
                                    <div className="mt-4 space-y-3">
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                                            Liste des chats ayant envoye <span className="font-semibold text-slate-900">/start</span> au bot.
                                        </div>
                                        {unassignedStarters.length === 0 ? (
                                            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
                                                Aucun nouveau chat Telegram non attribue.
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                {unassignedStarters.map((starter) => (
                                                    <div key={starter.chatId} className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                                                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                                            <div className="space-y-1 text-sm text-slate-700">
                                                                <p className="font-semibold text-slate-900">{starter.fullName}</p>
                                                                <p>@{starter.username || 'sans_username'}</p>
                                                                <p>Chat ID: <span className="font-mono text-slate-900">{starter.chatId}</span></p>
                                                                <p>Dernier /start: {formatTelegramDate(starter.startedAt)}</p>
                                                                <p className="text-xs text-slate-500">Message: {starter.text}</p>
                                                            </div>
                                                            <form action={assignTelegramChat} className="w-full max-w-sm space-y-3 rounded-2xl border border-white bg-white p-3 shadow-sm">
                                                                <input type="hidden" name="telegramChatId" value={starter.chatId} />
                                                                <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                                    Associer a un utilisateur
                                                                </label>
                                                                <select
                                                                    name="userId"
                                                                    required
                                                                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                                                                >
                                                                    <option value="">Choisir un utilisateur</option>
                                                                    {users.map((user) => (
                                                                        <option key={user.id} value={user.id}>
                                                                            {user.name} - {getDepartmentLabel(user.role)}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                                <button
                                                                    type="submit"
                                                                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                                                                >
                                                                    <Link2 className="h-4 w-4" />
                                                                    Lier ce chat
                                                                </button>
                                                            </form>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Liaisons actives</p>
                                <h2 className="mt-1 text-xl font-semibold text-slate-900">Utilisateurs relies a Telegram</h2>
                                <div className="mt-4 space-y-3">
                                    {users.filter((user) => telegramByUserId.get(user.id)?.chatId).length === 0 ? (
                                        <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
                                            Aucun utilisateur n'a encore de chat Telegram attribue.
                                        </div>
                                    ) : (
                                        users
                                            .filter((user) => telegramByUserId.get(user.id)?.chatId)
                                            .map((user) => {
                                                const telegramInfo = telegramByUserId.get(user.id)
                                                return (
                                                    <div key={user.id} className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div>
                                                                <p className="font-semibold text-slate-900">{user.name}</p>
                                                                <p className="text-sm text-slate-500">{getDepartmentLabel(user.role)}</p>
                                                                <p className="mt-2 text-sm text-slate-700">
                                                                    Chat ID: <span className="font-mono text-slate-900">{telegramInfo?.chatId}</span>
                                                                </p>
                                                            </div>
                                                            <div className="text-right">
                                                                <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${telegramInfo?.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                    {telegramInfo?.enabled ? 'Actif' : 'Desactive'}
                                                                </span>
                                                                <div className="mt-3">
                                                                    <a href={`/users/${user.id}/edit`} className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                                                                        Modifier
                                                                    </a>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            })
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </DashboardLayout>
    )
}
