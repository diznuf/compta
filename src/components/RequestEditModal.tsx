'use client'

import { useState } from 'react'

type RequestData = {
    id: string
    title: string
    description: string
    amount: number
    category: string
    preferredPaymentMode: string | null
    status: string
    proofOfPurchase: string | null
}

export function RequestEditModal({ request, canEdit }: { request: RequestData; canEdit: boolean }) {
    const [open, setOpen] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [form, setForm] = useState({
        title: request.title,
        description: request.description,
        amount: request.amount.toString(),
        category: request.category,
        preferredPaymentMode: request.preferredPaymentMode || ''
    })

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setSubmitting(true)
        const res = await fetch(`/api/requests/${request.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: form.title,
                description: form.description,
                amount: Number(form.amount),
                category: form.category,
                preferredPaymentMode: form.preferredPaymentMode || null
            })
        })
        if (res.ok) {
            setSubmitting(false)
            setOpen(false)
            // Simple reload to reflect changes everywhere
            window.location.reload()
        } else {
            const data = await res.json().catch(() => null)
            alert(data?.error || 'Impossible de mettre à jour la demande')
            setSubmitting(false)
        }
    }

    if (!canEdit) return null

    return (
        <>
            <button
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
                Modifier la demande
            </button>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-slate-900">Modifier la demande</h3>
                            <button className="text-slate-500 hover:text-slate-700" onClick={() => setOpen(false)}>
                                ×
                            </button>
                        </div>
                        <form onSubmit={onSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Titre</label>
                                    <input
                                        value={form.title}
                                        onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        required
                                    />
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
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Mode de paiement préféré</label>
                                    <input
                                        value={form.preferredPaymentMode}
                                        onChange={(e) => setForm((f) => ({ ...f, preferredPaymentMode: e.target.value }))}
                                        className="w-full border rounded-lg px-3 py-2"
                                        placeholder="Ex: Espèces, Virement..."
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                                <textarea
                                    value={form.description}
                                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                    rows={4}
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
                                    className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60"
                                >
                                    Enregistrer
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    )
}
