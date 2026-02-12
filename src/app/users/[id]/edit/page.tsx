import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, Save } from 'lucide-react'
import { fr } from '@/lib/translations'
import bcrypt from 'bcryptjs'

async function updateUser(formData: FormData) {
    'use server'

    const userId = formData.get('userId') as string
    const name = formData.get('name') as string
    const email = ((formData.get('email') as string) ?? '').trim().toLowerCase()
    const role = formData.get('role') as string
    const password = ((formData.get('password') as string) ?? '').trim()
    const telegramChatId = ((formData.get('telegramChatId') as string) ?? '').trim()
    const telegramEnabled = formData.get('telegramEnabled') === 'on'

    const updateData: {
        name: string
        email: string
        role: string
        password?: string
    } = {
        name,
        email,
        role
    }

    // Only update password if provided
    if (password) {
        updateData.password = await bcrypt.hash(password, 10)
    }

    await prisma.user.update({
        where: { id: userId },
        data: updateData
    })

    await prisma.$executeRaw`
        UPDATE users
        SET telegramChatId = ${telegramChatId || null},
            telegramEnabled = ${telegramChatId ? telegramEnabled : false}
        WHERE id = ${userId}
    `

    redirect('/users')
}

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
    const session = await auth()

    if (!session) {
        redirect('/login')
    }

    // Only Superadmin can edit users
    if (session.user.role !== 'SUPERADMIN') {
        redirect('/dashboard')
    }

    const { id } = await params

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
        { name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> },
    ]

    const user = await prisma.user.findUnique({
        where: { id },
        select: {
            id: true,
            name: true,
            email: true,
            role: true
        }
    })

    if (!user) {
        redirect('/users')
    }

    const telegramData = await prisma.$queryRaw<Array<{ telegramChatId: string | null; telegramEnabled: number | boolean }>>`
        SELECT telegramChatId, telegramEnabled
        FROM users
        WHERE id = ${id}
        LIMIT 1
    `

    const userTelegramChatId = telegramData[0]?.telegramChatId ?? ''
    const userTelegramEnabled = Boolean(telegramData[0]?.telegramEnabled)

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="max-w-2xl">
                <div className="mb-6">
                    <a href="/users" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                        ← Retour aux utilisateurs
                    </a>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h1 className="text-2xl font-bold text-slate-900 mb-6">Modifier l&apos;utilisateur</h1>

                    <form action={updateUser} className="space-y-6">
                        <input type="hidden" name="userId" value={user.id} />

                        <div>
                            <label htmlFor="name" className="block text-sm font-semibold text-slate-700 mb-2">
                                Nom complet
                            </label>
                            <input
                                type="text"
                                id="name"
                                name="name"
                                defaultValue={user.name || ''}
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        <div>
                            <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-2">
                                Email
                            </label>
                            <input
                                type="email"
                                id="email"
                                name="email"
                                defaultValue={user.email || ''}
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        <div>
                            <label htmlFor="role" className="block text-sm font-semibold text-slate-700 mb-2">
                                Rôle
                            </label>
                            <select
                                id="role"
                                name="role"
                                defaultValue={user.role}
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            >
                                <option value="MAGASIN">MAGASIN</option>
                                <option value="GENERAL_RESOURCES">GENERAL_RESOURCES</option>
                                <option value="ACCOUNTING">ACCOUNTING</option>
                                <option value="CASHDESK">CASHDESK</option>
                                <option value="CEO">CEO</option>
                                <option value="SUPERADMIN">SUPERADMIN</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="telegramChatId" className="block text-sm font-semibold text-slate-700 mb-2">
                                Telegram Chat ID (optionnel)
                            </label>
                            <input
                                type="text"
                                id="telegramChatId"
                                name="telegramChatId"
                                defaultValue={userTelegramChatId}
                                placeholder="Ex: 123456789"
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                            <p className="text-sm text-slate-500 mt-1">
                                L&apos;utilisateur doit d&apos;abord lancer le bot Telegram puis fournir son chat ID.
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="telegramEnabled"
                                name="telegramEnabled"
                                defaultChecked={userTelegramEnabled}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <label htmlFor="telegramEnabled" className="text-sm font-medium text-slate-700">
                                Activer les notifications Telegram
                            </label>
                        </div>

                        <div>
                            <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
                                Nouveau mot de passe (laisser vide pour ne pas changer)
                            </label>
                            <input
                                type="password"
                                id="password"
                                name="password"
                                placeholder="••••••••"
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                            <p className="text-sm text-slate-500 mt-1">
                                Laissez vide si vous ne voulez pas changer le mot de passe
                            </p>
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                type="submit"
                                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                            >
                                <Save className="h-5 w-5" />
                                Enregistrer les modifications
                            </button>
                            <a
                                href="/users"
                                className="px-6 py-3 rounded-lg font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                                Annuler
                            </a>
                        </div>
                    </form>
                </div>
            </div>
        </DashboardLayout>
    )
}
