'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { fr } from '@/lib/translations'
import { paymentModes } from '@/lib/options'

interface RequestFormProps {
    userId: string
    userName: string
}

export function RequestForm({ userId, userName }: RequestFormProps) {
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [amount, setAmount] = useState('')
    const [category, setCategory] = useState('')
    const [paymentMode, setPaymentMode] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        try {
            const response = await fetch('/api/requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title,
                    description,
                    amount: parseFloat(amount),
                    category,
                    paymentMode,
                    requesterId: userId
                })
            })

            if (response.ok) {
                router.push('/requests')
                router.refresh()
            }
        } catch (error) {
            console.error('Error creating request:', error)
        } finally {
            setLoading(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                    {fr.requests.requestTitle}
                </label>
                <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    placeholder="Ex: Achat de pièces détachées"
                    required
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                    {fr.requests.requestCategory}
                </label>
                <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    required
                >
                    <option value="">Sélectionner une catégorie</option>
                    <option value="Pièces détachées">Pièces détachées</option>
                    <option value="Fournitures">Fournitures</option>
                    <option value="Équipement">Équipement</option>
                    <option value="Services">Services</option>
                    <option value="Autre">Autre</option>
                </select>
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                    Mode de paiement souhaité
                </label>
                <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    required
                >
                    <option value="">Sélectionner</option>
                    {paymentModes.map((mode) => (
                        <option key={mode} value={mode}>{mode}</option>
                    ))}
                </select>
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                    {fr.requests.requestAmount}
                </label>
                <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    placeholder="0.00"
                    required
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                    {fr.requests.requestDescription}
                </label>
                <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none resize-none"
                    placeholder="Détails de la demande..."
                    required
                />
            </div>

            <div className="flex gap-3">
                <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
                >
                    {loading ? fr.common.loading : fr.requests.submit}
                </button>
                <button
                    type="button"
                    onClick={() => router.back()}
                    className="px-6 py-3 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
                >
                    {fr.requests.cancel}
                </button>
            </div>
        </form>
    )
}
