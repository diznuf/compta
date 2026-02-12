import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, Save } from 'lucide-react'
import { fr } from '@/lib/translations'
import bcrypt from 'bcryptjs'

async function createUser(formData: FormData) {
    'use server'

    const username = (formData.get('username') as string)?.trim().toLowerCase()
    const name = (formData.get('name') as string)?.trim()
    const email = (formData.get('email') as string)?.trim().toLowerCase()
    const role = (formData.get('role') as string)?.trim()
    const password = ((formData.get('password') as string) ?? '').trim()
    const telegramChatId = ((formData.get('telegramChatId') as string) ?? '').trim()
    const telegramEnabled = formData.get('telegramEnabled') === 'on'

    if (!username || !name || !email || !role || !password) {
        redirect('/users/new?error=missing')
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    try {
        const createdUser = await prisma.user.create({
            data: {
                username,
                name,
                email,
                role,
                password: hashedPassword
            }
        })

        await prisma.$executeRaw`
            UPDATE users
            SET telegramChatId = ${telegramChatId || null},
                telegramEnabled = ${telegramChatId ? telegramEnabled : false}
            WHERE id = ${createdUser.id}
        `
    } catch {
        redirect('/users/new?error=duplicate')
    }

    redirect('/users')
}

type NewUserSearchParams = Promise<{
    error?: string
}>

export default async function NewUserPage({ searchParams }: { searchParams: NewUserSearchParams }) {
    const session = await auth()

    if (!session?.user?.role) {
        redirect('/login')
    }

    // Only Superadmin can create users
    if (session.user.role !== 'SUPERADMIN') {
        redirect('/dashboard')
    }

    const sp = await searchParams
    const error = sp?.error

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
        { name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> },
    ]

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="max-w-2xl">
                <div className="mb-6">
                    <a href="/users" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                        Back to users
                    </a>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h1 className="text-2xl font-bold text-slate-900 mb-6">Create user</h1>

                    {error === 'missing' && (
                        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                            Please fill all required fields.
                        </div>
                    )}

                    {error === 'duplicate' && (
                        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            Username or email already exists.
                        </div>
                    )}

                    <form action={createUser} className="space-y-6">
                        <div>
                            <label htmlFor="username" className="block text-sm font-semibold text-slate-700 mb-2">
                                Username
                            </label>
                            <input
                                type="text"
                                id="username"
                                name="username"
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        <div>
                            <label htmlFor="name" className="block text-sm font-semibold text-slate-700 mb-2">
                                Full name
                            </label>
                            <input
                                type="text"
                                id="name"
                                name="name"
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
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        <div>
                            <label htmlFor="role" className="block text-sm font-semibold text-slate-700 mb-2">
                                Role
                            </label>
                            <select
                                id="role"
                                name="role"
                                defaultValue="MAGASIN"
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
                                Telegram Chat ID (optional)
                            </label>
                            <input
                                type="text"
                                id="telegramChatId"
                                name="telegramChatId"
                                placeholder="Ex: 123456789"
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                            <p className="text-sm text-slate-500 mt-1">
                                User must start your Telegram bot first, then provide their chat ID.
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="telegramEnabled"
                                name="telegramEnabled"
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <label htmlFor="telegramEnabled" className="text-sm font-medium text-slate-700">
                                Enable Telegram notifications
                            </label>
                        </div>

                        <div>
                            <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
                                Password
                            </label>
                            <input
                                type="password"
                                id="password"
                                name="password"
                                required
                                minLength={6}
                                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                type="submit"
                                className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                            >
                                <Save className="h-5 w-5" />
                                Create user
                            </button>
                            <a
                                href="/users"
                                className="px-6 py-3 rounded-lg font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                                Cancel
                            </a>
                        </div>
                    </form>
                </div>
            </div>
        </DashboardLayout>
    )
}
