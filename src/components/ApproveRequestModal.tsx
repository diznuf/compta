'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { dayKeyToDate, toDayKey } from '@/lib/caisse'

type Req = {
    id: string
    title: string
    description: string
    amount: number
    category: string
    preferredPaymentMode: string | null
}

const sections = ['MAGASIN', 'MOYEN GENEREAUX']

export function ApproveRequestModal({ request, requesterName }: { request: Req; requesterName: string }) {
    const router = useRouter()
    const [open, setOpen] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [form, setForm] = useState({
        date: toDayKey(new Date()),
        amount: request.amount.toString(),
        category: request.category,
        paymentMode: request.preferredPaymentMode || 'ESPECES',
        section: sections[0],
        description: `[DEMANDE] ${request.title}`,
        type: 'OUT' as const
    })

    const submit = async (e: React.FormEvent) => {
        e.preventDefault()
        setSubmitting(true)
        const res = await fetch(`/api/requests/${request.id}/approve-with-transaction`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                date: form.date,
                amount: Number(form.amount),
                category: form.category,
                paymentMode: form.paymentMode,
                section: form.section,
                description: form.description,
                type: 'OUT',
                recuPar: requesterName
            })
        })
        if (res.ok) {
            setSubmitting(false)
            setOpen(false)
            const d = dayKeyToDate(form.date)
            const month = d.getMonth()
            const year = d.getFullYear()
            router.push(`/recap?month=${month}&year=${year}`)
            router.refresh()
        } else {
            const data = await res.json().catch(() => null)
            alert(data?.error || 'Impossible d’approuver et de créer la transaction')
            setSubmitting(false)
        }
    }

    return (
        <>
            <button
                onClick={() => setOpen(true)}
                className="flex items-center gap-2 bg-green-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-green-700 transition-all shadow-lg hover:shadow-xl"
            >
                Approuver + ajouter au récap
            </button>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-slate-900">Créer la transaction</h3>
                            <button className="text-slate-500 hover:text-slate-700" onClick={() => setOpen(false)}>
                                ×
                            </button>
                        </div>
                        <form onSubmit={submit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        required
                                    />
                                    <p className="text-xs text-slate-500">Doit rester dans un mois ouvert.</p>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Montant (DA)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={form.amount}
                                        onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Catégorie</label>
                                    <input
                                        value={form.category}
                                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Section</label>
                                    <select
                                        value={form.section}
                                        onChange={(e) => setForm((f) => ({ ...f, section: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                    >
                                        {sections.map((s) => (
                                            <option key={s} value={s}>
                                                {s}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Mode de paiement</label>
                                    <input
                                        value={form.paymentMode}
                                        onChange={(e) => setForm((f) => ({ ...f, paymentMode: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
                                    <input value="Sortie" disabled className="w-full border rounded-lg px-3 py-2 bg-slate-50 text-slate-600" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                                <textarea
                                    value={form.description}
                                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                    rows={3}
                                    className="w-full border rounded-lg px-3 py-2"
                                    required
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700"
                                >
                                    Annuler
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="px-4 py-2 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-60"
                                >
                                    Valider et créer
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    )
}
