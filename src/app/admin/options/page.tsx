import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { DashboardLayout } from '@/components/DashboardLayout'
import { isAdmin } from '@/lib/authz'
import { LayoutDashboard, FileText, DollarSign, Users, Settings, Plus, Trash2 } from 'lucide-react'
import { revalidatePath } from 'next/cache'

async function addCategory(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const name = String(formData.get('name') || '').trim()
    if (!name) return
    await prisma.category.upsert({
        where: { name },
        update: {},
        create: { name }
    })
    await revalidatePath('/admin/options')
}

async function deleteCategory(id: string) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    await prisma.category.delete({ where: { id } })
    await revalidatePath('/admin/options')
}

async function updateCategory(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const id = String(formData.get('id') || '')
    const name = String(formData.get('name') || '').trim()
    if (!id || !name) return
    await prisma.category.update({ where: { id }, data: { name } })
    await revalidatePath('/admin/options')
}

async function addPaymentMode(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const name = String(formData.get('name') || '').trim()
    if (!name) return
    await prisma.paymentMode.upsert({
        where: { name },
        update: {},
        create: { name }
    })
    await revalidatePath('/admin/options')
}

async function deletePaymentMode(id: string) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    await prisma.paymentMode.delete({ where: { id } })
    await revalidatePath('/admin/options')
}

async function updatePaymentMode(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const id = String(formData.get('id') || '')
    const name = String(formData.get('name') || '').trim()
    if (!id || !name) return
    await prisma.paymentMode.update({ where: { id }, data: { name } })
    await revalidatePath('/admin/options')
}

async function addSection(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const name = String(formData.get('name') || '').trim()
    if (!name) return
    await prisma.section.upsert({
        where: { name },
        update: {},
        create: { name }
    })
    await revalidatePath('/admin/options')
}

async function deleteSection(id: string) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    await prisma.section.delete({ where: { id } })
    await revalidatePath('/admin/options')
}

async function updateSection(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    const id = String(formData.get('id') || '')
    const name = String(formData.get('name') || '').trim()
    if (!id || !name) return
    await prisma.section.update({ where: { id }, data: { name } })
    await revalidatePath('/admin/options')
}

export default async function OptionsPage() {
    const session = await auth()
    if (!session) redirect('/login')
    if (!isAdmin(session.user.role)) redirect('/dashboard')

    const navigation = [
        { name: 'Dashboard', href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: 'Demandes', href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: 'Récap', href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
        { name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> },
    ]
    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: 'Utilisateurs', href: '/users', icon: <Users className="h-5 w-5" /> })
    }

    const [categories, paymentModes, sections] = await Promise.all([
        prisma.category.findMany({ orderBy: { name: 'asc' } }),
        prisma.paymentMode.findMany({ orderBy: { name: 'asc' } }),
        prisma.section.findMany({ orderBy: { name: 'asc' } }),
    ])

    const ResourceCard = ({
        title,
        items,
        addAction,
        deleteAction,
        updateAction,
        placeholder
    }: {
        title: string
        items: { id: string; name: string }[]
        addAction: (formData: FormData) => Promise<void>
        deleteAction: (id: string) => Promise<void>
        updateAction: (formData: FormData) => Promise<void>
        placeholder: string
    }) => (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            </div>
            <form action={addAction} className="flex gap-2 mb-4">
                <input
                    type="text"
                    name="name"
                    placeholder={placeholder}
                    className="flex-1 px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    required
                />
                <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors"
                >
                    <Plus className="h-4 w-4" />
                    Ajouter
                </button>
            </form>
            <div className="space-y-2 max-h-72 overflow-y-auto">
                {items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2">
                        <form action={updateAction} className="flex flex-1 items-center gap-2">
                            <input type="hidden" name="id" value={item.id} />
                            <input
                                type="text"
                                name="name"
                                defaultValue={item.name}
                                className="flex-1 px-2 py-1 rounded border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                                type="submit"
                                className="px-2 py-1 text-xs font-semibold text-blue-700 bg-blue-50 rounded hover:bg-blue-100"
                            >
                                Sauver
                            </button>
                        </form>
                        <form action={deleteAction.bind(null, item.id)}>
                            <button
                                type="submit"
                                className="text-red-600 hover:text-red-700"
                                title="Supprimer"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </form>
                    </div>
                ))}
                {items.length === 0 && <p className="text-sm text-slate-500">Aucun élément</p>}
            </div>
        </div>
    )

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Options</h1>
                        <p className="text-slate-600 mt-1">Gérer les catégories, modes de paiement et sections.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <ResourceCard
                        title="Catégories"
                        items={categories}
                        addAction={addCategory}
                        deleteAction={deleteCategory}
                        updateAction={updateCategory}
                        placeholder="Nouvelle catégorie"
                    />
                    <ResourceCard
                        title="Modes de paiement"
                        items={paymentModes}
                        addAction={addPaymentMode}
                        deleteAction={deletePaymentMode}
                        updateAction={updatePaymentMode}
                        placeholder="Nouveau mode"
                    />
                    <ResourceCard
                        title="Sections"
                        items={sections}
                        addAction={addSection}
                        deleteAction={deleteSection}
                        updateAction={updateSection}
                        placeholder="Nouvelle section"
                    />
                </div>
            </div>
        </DashboardLayout>
    )
}
