'use client'

import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { LogOut, Menu, Bell, Check, Wallet } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { getDepartmentLabel } from '@/lib/departments'
import { getNotificationTypeLabel } from '@/lib/notification-types'

interface DashboardLayoutProps {
    children: React.ReactNode
    user: {
        name: string
        email: string
        role: string
    }
    navigation: {
        name: string
        href: string
        icon?: React.ReactNode
    }[]
}

type AppNotification = {
    id: string
    type: string
    message: string
    link: string | null
    read: boolean
    createdAt: string
}

export function DashboardLayout({ children, user, navigation }: DashboardLayoutProps) {
    const router = useRouter()
    const pathname = usePathname()
    const departmentLabel = getDepartmentLabel(user.role)
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [notifications, setNotifications] = useState<AppNotification[]>([])
    const [notifOpen, setNotifOpen] = useState(false)
    const notifRefDesktop = useRef<HTMLDivElement | null>(null)
    const notifRefMobile = useRef<HTMLDivElement | null>(null)
    const [desktopPermission, setDesktopPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')
    const initializedRef = useRef(false)
    const knownIdsRef = useRef<Set<string>>(new Set())

    const showToast = useCallback((message: string) => {
        toast.info(message)
    }, [])

    const playNotificationSound = useCallback(() => {
        if (typeof window === 'undefined') return
        const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtx) return
        try {
            const ctx = new AudioCtx()
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'sine'
            osc.frequency.setValueAtTime(880, ctx.currentTime)
            gain.gain.setValueAtTime(0.0001, ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.01)
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25)
            osc.connect(gain)
            gain.connect(ctx.destination)
            osc.start()
            osc.stop(ctx.currentTime + 0.26)
            osc.onended = () => {
                void ctx.close()
            }
        } catch {
            // ignore
        }
    }, [])

    const markNotificationsRead = useCallback(async (ids: string[]) => {
        if (!ids.length) return false
        try {
            const res = await fetch('/api/notifications/mark-read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids })
            })
            return res.ok
        } catch {
            return false
        }
    }, [])

    const showDesktopNotifications = useCallback((items: AppNotification[]) => {
        if (typeof window === 'undefined' || !('Notification' in window)) return
        if (desktopPermission !== 'granted') return

        for (const item of items.slice(0, 3)) {
            const desktop = new Notification(getNotificationTypeLabel(item.type), {
                body: item.message,
                icon: '/GMS.png',
                tag: `notif-${item.id}`
            })

            desktop.onclick = () => {
                void (async () => {
                    window.focus()
                    const ok = await markNotificationsRead([item.id])
                    if (ok) {
                        setNotifications((prev) => prev.filter((n) => n.id !== item.id))
                        knownIdsRef.current.delete(item.id)
                    }
                    if (item.link) router.push(item.link)
                })()
            }
        }
    }, [desktopPermission, markNotificationsRead, router])

    const fetchNotifs = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications?take=20&unreadOnly=true')
            if (!res.ok) return
            const data = await res.json() as AppNotification[]
            const nextIds = new Set(data.map((n) => n.id))

            if (!initializedRef.current) {
                initializedRef.current = true
                knownIdsRef.current = nextIds
                setNotifications(data)
                return
            }

            const newItems = data.filter((n) => !knownIdsRef.current.has(n.id))
            if (newItems.length > 0) {
                showToast(`+${newItems.length} nouvelle(s) notification(s)`)
                playNotificationSound()
                showDesktopNotifications(newItems)
            }

            knownIdsRef.current = nextIds
            setNotifications(data)
        } catch {
            // ignore
        }
    }, [playNotificationSound, showDesktopNotifications, showToast])

    useEffect(() => {
        if (typeof window !== 'undefined' && 'Notification' in window) {
            setDesktopPermission(Notification.permission)
            return
        }
        setDesktopPermission('unsupported')
    }, [])

    useEffect(() => {
        let active = true

        const poll = async () => {
            if (!active) return
            await fetchNotifs()
        }

        void poll()
        const id = setInterval(() => {
            void poll()
        }, 10000)

        return () => {
            active = false
            clearInterval(id)
        }
    }, [fetchNotifs])

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            const target = e.target as Node
            const insideDesktop = notifRefDesktop.current && notifRefDesktop.current.contains(target)
            const insideMobile = notifRefMobile.current && notifRefMobile.current.contains(target)
            if (!insideDesktop && !insideMobile) setNotifOpen(false)
        }
        if (notifOpen) {
            document.addEventListener('click', handler)
        }
        return () => document.removeEventListener('click', handler)
    }, [notifOpen])

    const unreadCount = notifications.filter((n) => !n.read).length

    const navigationWithCaisse = (() => {
        const canSeeCaisse = ['CASHDESK', 'ACCOUNTING', 'SUPERADMIN', 'CEO'].includes(user.role)
        if (!canSeeCaisse) return navigation
        if (navigation.some((item) => item.href === '/caisse')) return navigation
        const withCaisse = [...navigation]
        const recapIndex = withCaisse.findIndex((item) => item.href === '/recap')
        const caisseItem = { name: 'Caisse', href: '/caisse', icon: <Wallet className="h-5 w-5" /> }
        if (recapIndex >= 0) {
            withCaisse.splice(recapIndex, 0, caisseItem)
            return withCaisse
        }
        withCaisse.push(caisseItem)
        return withCaisse
    })()

    const markAllRead = async () => {
        try {
            const res = await fetch('/api/notifications', { method: 'POST' })
            if (!res.ok) return
            setNotifications([])
            knownIdsRef.current = new Set()
        } catch {
            // ignore
        }
    }

    const formatNotificationTimestamp = (value: string) => {
        const date = new Date(value)
        return date.toLocaleString('fr-FR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    const requestDesktopPermission = async () => {
        if (typeof window === 'undefined' || !('Notification' in window)) {
            toast.error('Notifications desktop non supportees par ce navigateur')
            return
        }

        if (!window.isSecureContext) {
            toast.error('Notifications desktop necessitent HTTPS (ou localhost)')
            return
        }

        if (Notification.permission === 'granted') {
            setDesktopPermission('granted')
            toast.success('Notifications desktop deja actives')
            return
        }

        if (Notification.permission === 'denied') {
            setDesktopPermission('denied')
            toast.error('Notifications bloquees par le navigateur. Autorisez-les dans les parametres du site.')
            return
        }

        try {
            const permission = await Notification.requestPermission()
            setDesktopPermission(permission)
            if (permission === 'granted') {
                toast.success('Notifications desktop activees')
                playNotificationSound()
                return
            }
            if (permission === 'denied') {
                toast.error('Notifications bloquees par le navigateur. Autorisez-les dans les parametres du site.')
                return
            }
            toast.info('Demande de permission ignoree')
        } catch {
            toast.error('Impossible de demander la permission')
        }
    }

    const openNotification = async (item: AppNotification) => {
        if (!item.read) {
            const ok = await markNotificationsRead([item.id])
            if (ok) {
                setNotifications((prev) => prev.filter((n) => n.id !== item.id))
                knownIdsRef.current.delete(item.id)
            }
        }

        setNotifOpen(false)
        if (item.link) {
            router.push(item.link)
        }
    }

    const renderNotificationsPanel = () => (
        <div className="absolute right-0 mt-3 w-[25rem] overflow-hidden rounded-[30px] border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur">
            <div className="mb-3 rounded-[24px] border border-slate-200 bg-[linear-gradient(135deg,_rgba(20,184,166,0.08),_rgba(15,23,42,0.02))] p-4">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-700">Centre de notifications</p>
                        <h3 className="mt-1 text-base font-semibold text-slate-900">Suivi des actions recentes</h3>
                    </div>
                    <div className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600 shadow-sm">
                        {unreadCount} non lue(s)
                    </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                        Les nouvelles demandes, transactions et validations arrivent ici.
                    </p>
                    <button
                        onClick={markAllRead}
                        disabled={notifications.length === 0}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:border-teal-200 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Tout marquer lu
                    </button>
                </div>
            </div>
            {desktopPermission !== 'granted' && (
                <div className="mb-3 rounded-[24px] border border-slate-200 bg-slate-50 p-3">
                    {desktopPermission === 'unsupported' ? (
                        <p className="text-xs text-slate-600">Notifications desktop non supportees sur ce navigateur.</p>
                    ) : desktopPermission === 'denied' ? (
                        <p className="text-xs text-slate-600">
                            Notifications bloquees. Autorisez-les dans les parametres du navigateur pour ce site.
                        </p>
                    ) : (
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-slate-600">Activer les notifications desktop.</p>
                            <button
                                type="button"
                                onClick={requestDesktopPermission}
                                className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                                Activer
                            </button>
                        </div>
                    )}
                </div>
            )}
            <div className="max-h-80 space-y-2 overflow-y-auto">
                {notifications.length === 0 && (
                    <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                        <p className="text-sm font-semibold text-slate-700">Aucune notification</p>
                        <p className="mt-1 text-xs text-slate-500">Les nouvelles activites apparaitront ici.</p>
                    </div>
                )}
                {notifications.map((n) => (
                    <button
                        key={n.id}
                        type="button"
                        onClick={() => void openNotification(n)}
                        className="w-full rounded-[24px] border border-slate-200 bg-white p-3 text-left transition hover:border-teal-200 hover:bg-slate-50"
                    >
                        <div className="flex items-start gap-3">
                            <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                                n.type === 'ALERT'
                                    ? 'bg-red-50 text-red-600'
                                    : n.type === 'CAISSE'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-teal-50 text-teal-700'
                            }`}>
                                <Bell className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">{getNotificationTypeLabel(n.type)}</span>
                                    <div className="flex items-center gap-2">
                                        {!n.read && <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />}
                                        <span className="text-[11px] text-slate-400">{formatNotificationTimestamp(n.createdAt)}</span>
                                    </div>
                                </div>
                                <p className="mt-1 text-sm leading-6 text-slate-800">{n.message}</p>
                                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                                    <span className="text-slate-400">{n.link ? 'Action disponible' : 'Information'}</span>
                                    <span className="text-teal-700">{n.link ? 'Ouvrir' : 'Consulter'}</span>
                                </div>
                            </div>
                        </div>
                    </button>
                ))}
            </div>
        </div>
    )

    return (
        <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.18),_transparent_26%),radial-gradient(circle_at_bottom_right,_rgba(245,158,11,0.12),_transparent_24%),linear-gradient(180deg,_#f8fafc_0%,_#eef6f6_48%,_#f8fafc_100%)] print:bg-white">
            <div className={`fixed inset-y-0 left-0 z-50 w-72 border-r border-white/10 bg-[linear-gradient(180deg,_#0f172a_0%,_#111827_45%,_#1f2937_100%)] shadow-2xl transition-transform duration-300 print:hidden ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
                <div className="flex h-full flex-col">
                    <div className="border-b border-white/10 px-6 py-5">
                        <div className="mb-3 flex items-center justify-between">
                            <div className="flex items-center">
                                <Image src="/GMS.png" alt="GMS Logo" width={124} height={38} />
                            </div>
                            <button onClick={() => setSidebarOpen(false)} className="rounded-full p-2 text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden">
                                <Menu className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white/80">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-300">Espace gestion</p>
                            <p className="mt-1 text-sm text-white/90">Navigation comptable, caisse et validation centralisees.</p>
                        </div>
                    </div>

                    <nav className="flex-1 space-y-2 px-4 py-5">
                        {navigationWithCaisse.map((item) => {
                            const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(`${item.href}/`))
                            return (
                                <Link
                                    key={item.name}
                                    href={item.href}
                                    onClick={() => setSidebarOpen(false)}
                                    className={`group flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-all ${
                                        active
                                            ? 'bg-[linear-gradient(135deg,_rgba(20,184,166,0.28),_rgba(245,158,11,0.2))] text-white shadow-lg shadow-teal-950/20 ring-1 ring-white/10'
                                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                    }`}
                                >
                                    <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                                        active ? 'bg-white/14 text-white' : 'bg-white/5 text-slate-300 transition-colors group-hover:bg-white/10 group-hover:text-white'
                                    }`}>
                                        {item.icon}
                                    </span>
                                    <span className="flex-1">{item.name}</span>
                                    {active && <span className="h-2 w-2 rounded-full bg-amber-300" />}
                                </Link>
                            )
                        })}
                    </nav>

                    <div className="border-t border-white/10 p-4">
                        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,_#14b8a6,_#f59e0b)] text-sm font-semibold text-slate-950">
                                {user.name[0]}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                                <p className="truncate text-xs uppercase tracking-[0.16em] text-slate-400">{departmentLabel}</p>
                            </div>
                        </div>
                        <button
                            onClick={() => signOut()}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-400/20 bg-red-500/10 px-3 py-3 text-sm font-semibold text-red-100 transition-colors hover:bg-red-500/20"
                        >
                            <LogOut className="h-4 w-4" />
                            Deconnexion
                        </button>
                    </div>
                </div>
            </div>

            <div className="lg:pl-72 print:pl-0">
                <div className="sticky top-0 z-40 flex h-16 items-center gap-x-4 border-b border-slate-200/70 bg-white/85 px-4 shadow-sm backdrop-blur lg:hidden print:hidden">
                    <button onClick={() => setSidebarOpen(true)} className="rounded-full border border-slate-200 p-2 text-slate-700">
                        <Menu className="h-5 w-5" />
                    </button>
                    <div className="ml-auto flex items-center gap-3">
                        <div className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-800">
                            {departmentLabel}
                        </div>
                        <div className="relative" ref={notifRefMobile}>
                            <button
                                onClick={() => setNotifOpen((o) => !o)}
                                className={`relative flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                                    notifOpen
                                        ? 'border-teal-200 bg-teal-50 text-teal-800 shadow-sm'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                <Bell className="h-5 w-5" />
                                {unreadCount > 0 && (
                                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-semibold text-white">
                                        {unreadCount}
                                    </span>
                                )}
                            </button>
                            {notifOpen && renderNotificationsPanel()}
                        </div>
                    </div>
                </div>

                <main className="relative px-4 py-8 print:px-0 print:py-0 sm:px-6 lg:px-8">
                    <div className="fixed right-6 top-5 z-40 hidden print:hidden lg:flex" ref={notifRefDesktop}>
                        <button
                            onClick={() => setNotifOpen((o) => !o)}
                            className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border backdrop-blur transition ${
                                notifOpen
                                    ? 'border-teal-200 bg-teal-50 text-teal-800 shadow-md'
                                    : 'border-white/80 bg-white/90 text-slate-700 shadow-sm hover:bg-white'
                            }`}
                        >
                            <Bell className="h-5 w-5" />
                            {unreadCount > 0 && (
                                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-semibold text-white">
                                    {unreadCount}
                                </span>
                            )}
                        </button>
                        {notifOpen && renderNotificationsPanel()}
                    </div>
                    {children}
                </main>
            </div>
        </div>
    )
}
