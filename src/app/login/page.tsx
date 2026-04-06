'use client'

import { signIn } from 'next-auth/react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { fr } from '@/lib/translations'
import Image from 'next/image'

export default function LoginPage() {
    const [login, setLogin] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const result = await signIn('credentials', {
                login: login.trim(),
                password,
                redirect: false
            })

            if (result?.error) {
                setError(fr.auth.invalidCredentials)
            } else {
                router.push('/dashboard')
                router.refresh()
            }
        } catch {
            setError('Une erreur s\'est produite')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.12),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.12),_transparent_24%),linear-gradient(180deg,_#f8fafc_0%,_#eff6ff_100%)] px-4 py-10 sm:px-6">
            <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md items-center justify-center">
                <div className="w-full rounded-[32px] border border-slate-200 bg-white/95 p-8 shadow-[0_24px_60px_rgba(148,163,184,0.22)] backdrop-blur sm:p-10">
                    <div className="mb-8 text-center">
                        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-[24px] border border-slate-200 bg-slate-50">
                            <Image src="/GMS.png" alt="GMS Logo" width={54} height={54} priority className="h-auto w-auto" />
                        </div>
                        <h1 className="text-3xl font-semibold text-slate-900">Connexion</h1>
                        <p className="mt-2 text-sm text-slate-500">Nom d'utilisateur ou email</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                                {fr.auth.usernameOrEmail}
                            </label>
                            <input
                                type="text"
                                value={login}
                                onChange={(e) => setLogin(e.target.value)}
                                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition focus:border-teal-400 focus:bg-white focus:ring-4 focus:ring-teal-100"
                                placeholder="admin ou admin@company.com"
                                required
                            />
                        </div>

                        <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                                {fr.auth.password}
                            </label>
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition focus:border-teal-400 focus:bg-white focus:ring-4 focus:ring-teal-100"
                                placeholder="Mot de passe"
                                required
                            />
                        </div>

                        {error && (
                            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,_#0f766e,_#0f172a)] px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:translate-y-[-1px] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading ? fr.auth.signingIn : fr.auth.signIn}
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </form>
                </div>
            </div>
        </div>
    )
}
