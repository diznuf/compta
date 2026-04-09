import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { DashboardLayout } from '@/components/DashboardLayout'
import { isAdmin } from '@/lib/authz'
import { getCaisseOpeningBalanceSetting, setCaisseOpeningBalanceSetting } from '@/lib/caisse-settings'
import { recalcAllStoredCaisseDayClosingBalances } from '@/lib/caisse-day-balance'
import { createPaymentModeOption, listPaymentModes, updatePaymentModeOption } from '@/lib/payment-mode-store'
import { getRecapCardSettings, setRecapCardSettings } from '@/lib/recap-card-settings'
import { defaultRecapCards, normalizeRecapCardValue, type RecapCardConfig } from '@/lib/recap-cards'
import { LayoutDashboard, FileText, DollarSign, Users, Settings, Plus, Trash2 } from 'lucide-react'
import { revalidatePath } from 'next/cache'

type ResourceCardProps = {
    title: string
    items: { id: string; name: string }[]
    addAction: (formData: FormData) => Promise<void>
    deleteAction: (id: string) => Promise<void>
    updateAction: (formData: FormData) => Promise<void>
    placeholder: string
}

type PaymentModeCardProps = {
    items: { id: string; name: string; code: string; countsInCaisseBalance: boolean }[]
    addAction: (formData: FormData) => Promise<void>
    deleteAction: (id: string) => Promise<void>
    updateAction: (formData: FormData) => Promise<void>
}

type RecapMetricCardsProps = {
    cards: RecapCardConfig[]
    categories: { id: string; name: string }[]
    paymentModes: { id: string; name: string }[]
    updateAction: (formData: FormData) => Promise<void>
}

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

    await createPaymentModeOption(name, formData.get('countsInCaisseBalance') === 'on')
    await recalcAllStoredCaisseDayClosingBalances()
    await Promise.all([
        revalidatePath('/admin/options'),
        revalidatePath('/caisse'),
        revalidatePath('/cashier')
    ])
}

async function deletePaymentMode(id: string) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return
    await prisma.paymentMode.delete({ where: { id } })
    await recalcAllStoredCaisseDayClosingBalances()
    await Promise.all([
        revalidatePath('/admin/options'),
        revalidatePath('/caisse'),
        revalidatePath('/cashier')
    ])
}

async function updatePaymentMode(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return

    const id = String(formData.get('id') || '')
    const name = String(formData.get('name') || '').trim()
    if (!id || !name) return

    await updatePaymentModeOption({
        id,
        name,
        countsInCaisseBalance: formData.get('countsInCaisseBalance') === 'on'
    })
    await recalcAllStoredCaisseDayClosingBalances()
    await Promise.all([
        revalidatePath('/admin/options'),
        revalidatePath('/caisse'),
        revalidatePath('/cashier')
    ])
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

async function updateCaisseOpeningBalance(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return

    const rawValue = String(formData.get('openingBalance') || '').trim()
    const parsedValue = Number(rawValue)
    if (!Number.isFinite(parsedValue) || parsedValue < 0) return

    await setCaisseOpeningBalanceSetting(parsedValue)
    await Promise.all([
        revalidatePath('/admin/options'),
        revalidatePath('/caisse')
    ])
}

async function updateRecapMetricCards(formData: FormData) {
    'use server'
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) return

    const cards = defaultRecapCards.map((fallback) => ({
        key: fallback.key,
        title: String(formData.get(`${fallback.key}.title`) || '').trim() || fallback.title,
        category: String(formData.get(`${fallback.key}.category`) || '').trim(),
        paymentModes: formData
            .getAll(`${fallback.key}.paymentModes`)
            .map((value) => String(value).trim())
            .filter(Boolean)
    }))

    await setRecapCardSettings(cards)
    await Promise.all([
        revalidatePath('/admin/options'),
        revalidatePath('/recap')
    ])
}

function withCurrentOption(options: string[], current: string) {
    const values = new Set(options)
    const trimmed = current.trim()
    if (trimmed) values.add(trimmed)
    return Array.from(values).sort((a, b) => a.localeCompare(b, 'fr'))
}

function withCurrentOptions(options: string[], current: string[]) {
    const values = new Set(options)
    current.forEach((value) => {
        const trimmed = value.trim()
        if (trimmed) values.add(trimmed)
    })
    return Array.from(values).sort((a, b) => a.localeCompare(b, 'fr'))
}

function isSelectedOption(options: string[], value: string) {
    const normalizedValue = normalizeRecapCardValue(value)
    return options.some((option) => normalizeRecapCardValue(option) === normalizedValue)
}

function ResourceCard({
    title,
    items,
    addAction,
    deleteAction,
    updateAction,
    placeholder
}: ResourceCardProps) {
    return (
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
                {items.length === 0 && <p className="text-sm text-slate-500">Aucun element</p>}
            </div>
        </div>
    )
}

function PaymentModeCard({ items, addAction, deleteAction, updateAction }: PaymentModeCardProps) {
    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="text-lg font-semibold text-slate-900">Modes de paiement</h3>
                    <p className="text-sm text-slate-600 mt-1">Cochez les modes qui doivent affecter le solde caisse.</p>
                </div>
            </div>
            <form action={addAction} className="space-y-3 mb-4">
                <div className="flex gap-2">
                    <input
                        type="text"
                        name="name"
                        placeholder="Nouveau mode"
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
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" name="countsInCaisseBalance" className="rounded border-slate-300" />
                    Compte dans le solde caisse
                </label>
            </form>
            <div className="space-y-2 max-h-96 overflow-y-auto">
                {items.map((item) => (
                    <div key={item.id} className="border border-slate-200 rounded-lg p-3 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="font-semibold text-slate-900">{item.name}</p>
                                <p className="text-xs text-slate-500">Code stable: {item.code}</p>
                            </div>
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
                        <form action={updateAction} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center">
                            <input type="hidden" name="id" value={item.id} />
                            <input
                                type="text"
                                name="name"
                                defaultValue={item.name}
                                className="w-full px-3 py-2 rounded border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                required
                            />
                            <label className="inline-flex items-center gap-2 text-sm text-slate-700 whitespace-nowrap">
                                <input
                                    type="checkbox"
                                    name="countsInCaisseBalance"
                                    defaultChecked={item.countsInCaisseBalance}
                                    className="rounded border-slate-300"
                                />
                                Solde caisse
                            </label>
                            <button
                                type="submit"
                                className="px-3 py-2 text-sm font-semibold text-blue-700 bg-blue-50 rounded hover:bg-blue-100"
                            >
                                Sauver
                            </button>
                        </form>
                    </div>
                ))}
                {items.length === 0 && <p className="text-sm text-slate-500">Aucun mode</p>}
            </div>
        </div>
    )
}

function RecapMetricCards({ cards, categories, paymentModes, updateAction }: RecapMetricCardsProps) {
    const categoryNames = categories.map((item) => item.name)
    const paymentModeNames = paymentModes.map((item) => item.name)

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Cartes Recap</h3>
                <p className="text-sm text-slate-600 mt-1">Choisissez les categories et modes de paiement a additionner.</p>
            </div>
            <form action={updateAction} className="space-y-4">
                {cards.map((card) => (
                    <div key={card.key} className="rounded-lg border border-slate-200 p-4 space-y-3">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Titre</label>
                            <input
                                type="text"
                                name={`${card.key}.title`}
                                defaultValue={card.title}
                                className="w-full px-3 py-2 rounded border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Categorie</label>
                                <select
                                    name={`${card.key}.category`}
                                    defaultValue={card.category}
                                    className="w-full px-3 py-2 rounded border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="">Toutes les categories</option>
                                    {withCurrentOption(categoryNames, card.category).map((category) => (
                                        <option key={category} value={category}>{category}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Modes de paiement</label>
                                <div className="max-h-44 overflow-y-auto rounded border border-slate-200 bg-slate-50 p-3 space-y-2">
                                    {(() => {
                                        const paymentModeOptions = withCurrentOptions(paymentModeNames, card.paymentModes)

                                        return (
                                            <>
                                                {paymentModeOptions.map((paymentMode) => (
                                                    <label key={paymentMode} className="flex items-center gap-2 text-sm text-slate-700">
                                                        <input
                                                            type="checkbox"
                                                            name={`${card.key}.paymentModes`}
                                                            value={paymentMode}
                                                            defaultChecked={isSelectedOption(card.paymentModes, paymentMode)}
                                                            className="rounded border-slate-300"
                                                        />
                                                        {paymentMode}
                                                    </label>
                                                ))}
                                                {paymentModeOptions.length === 0 && <p className="text-sm text-slate-500">Aucun mode</p>}
                                            </>
                                        )
                                    })()}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
                <button
                    type="submit"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors"
                >
                    Sauver les cartes
                </button>
            </form>
        </div>
    )
}

export default async function OptionsPage() {
    const session = await auth()
    if (!session) redirect('/login')
    if (!isAdmin(session.user.role)) redirect('/dashboard')

    const navigation = [
        { name: 'Dashboard', href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: 'Demandes', href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: 'Recap', href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
        { name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> }
    ]
    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: 'Utilisateurs', href: '/users', icon: <Users className="h-5 w-5" /> })
    }

    const [categories, paymentModes, sections, caisseOpeningBalance, recapCards] = await Promise.all([
        prisma.category.findMany({ orderBy: { name: 'asc' } }),
        listPaymentModes(),
        prisma.section.findMany({ orderBy: { name: 'asc' } }),
        getCaisseOpeningBalanceSetting(),
        getRecapCardSettings()
    ])

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Options</h1>
                        <p className="text-slate-600 mt-1">Gerer les categories, modes de paiement et sections.</p>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                    <h3 className="text-lg font-semibold text-slate-900">Parametres caisse</h3>
                    <p className="text-sm text-slate-600 mt-1">Solde initial applique a chaque nouvelle journee caisse.</p>
                    <form action={updateCaisseOpeningBalance} className="mt-4 flex flex-col sm:flex-row gap-2 sm:items-center">
                        <input
                            type="number"
                            name="openingBalance"
                            step="0.01"
                            min="0"
                            defaultValue={caisseOpeningBalance.toFixed(2)}
                            className="w-full sm:w-64 px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                            required
                        />
                        <button
                            type="submit"
                            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors"
                        >
                            Sauver
                        </button>
                    </form>
                </div>

                <RecapMetricCards
                    cards={recapCards}
                    categories={categories}
                    paymentModes={paymentModes}
                    updateAction={updateRecapMetricCards}
                />

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                    <ResourceCard
                        title="Categories"
                        items={categories}
                        addAction={addCategory}
                        deleteAction={deleteCategory}
                        updateAction={updateCategory}
                        placeholder="Nouvelle categorie"
                    />
                    <PaymentModeCard
                        items={paymentModes}
                        addAction={addPaymentMode}
                        deleteAction={deletePaymentMode}
                        updateAction={updatePaymentMode}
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
