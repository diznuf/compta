'use client'

import { signOut } from 'next-auth/react'
import { LogOut, Menu, Bell, Check, Wallet } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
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
            const t = e.target as Node
            const insideDesktop = notifRefDesktop.current && notifRefDesktop.current.contains(t)
            const insideMobile = notifRefMobile.current && notifRefMobile.current.contains(t)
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
        <div className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-xl shadow-lg p-3">
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-slate-800">Notifications</span>
                <button onClick={markAllRead} className="text-xs text-blue-600 hover:text-blue-700">Tout marquer lu</button>
            </div>
            {desktopPermission !== 'granted' && (
                <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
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
                                className="rounded-md bg-blue-600 px-2 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                                Activer
                            </button>
                        </div>
                    )}
                </div>
            )}
            <div className="max-h-80 overflow-y-auto space-y-2">
                {notifications.length === 0 && <p className="text-sm text-slate-500">Aucune notification</p>}
                {notifications.map((n) => (
                    <button
                        key={n.id}
                        type="button"
                        onClick={() => void openNotification(n)}
                        className="w-full text-left rounded-lg border border-slate-100 p-2 hover:bg-slate-50"
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-blue-600">{getNotificationTypeLabel(n.type)}</span>
                            {!n.read && <Check className="h-3 w-3 text-emerald-500" />}
                        </div>
                        <p className="text-sm text-slate-800">{n.message}</p>
                        <p className="text-[11px] text-slate-500">{new Date(n.createdAt).toLocaleString()}</p>
                    </button>
                ))}
            </div>
        </div>
    )

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
            {/* Sidebar */}
            <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-xl transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
                <div className="flex h-full flex-col">
                    {/* Logo */}
                    <div className="flex h-16 items-center justify-between px-6 border-b border-slate-200">
                        <div className="flex items-center">
                            <Image src="/GMS.png" alt="GMS Logo" width={120} height={36} />
                        </div>
                        <button onClick={() => setSidebarOpen(false)} className="lg:hidden">
                            <Menu className="h-6 w-6" />
                        </button>
                    </div>

                    {/* Navigation */}
                    <nav className="flex-1 space-y-1 px-3 py-4">
                        {navigationWithCaisse.map((item) => (
                            <a
                                key={item.name}
                                href={item.href}
                                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-all hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 hover:text-blue-700"
                            >
                                {item.icon}
                                {item.name}
                            </a>
                        ))}
                    </nav>

                    {/* User Section */}
                    <div className="border-t border-slate-200 p-4">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-semibold">
                                {user.name[0]}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
                                <p className="text-xs text-slate-500 truncate">{user.role}</p>
                            </div>
                        </div>
                        <button
                            onClick={() => signOut()}
                            className="flex w-full items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
                        >
                            <LogOut className="h-4 w-4" />
                            Déconnexion
                        </button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="lg:pl-64">
                {/* Mobile Header */}
                <div className="sticky top-0 z-40 flex h-16 items-center gap-x-4 border-b border-slate-200 bg-white px-4 shadow-sm lg:hidden">
                    <button onClick={() => setSidebarOpen(true)}>
                        <Menu className="h-6 w-6" />
                    </button>
                    <div className="flex items-center gap-3 ml-auto">
                        <div className="relative" ref={notifRefMobile}>
                            <button
                                onClick={() => setNotifOpen((o) => !o)}
                                className="relative rounded-full p-2 hover:bg-slate-100"
                            >
                                <Bell className="h-6 w-6 text-slate-700" />
                                {unreadCount > 0 && (
                                    <span className="absolute -top-1 -right-1 min-w-[18px] px-1 h-4 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">
                                        {unreadCount}
                                    </span>
                                )}
                            </button>
                            {notifOpen && renderNotificationsPanel()}
                        </div>
                    </div>
                </div>

                {/* Page Content */}
                <main className="py-8 px-4 sm:px-6 lg:px-8 relative">
                    <div className="hidden lg:flex absolute right-6 top-0 pt-2" ref={notifRefDesktop}>
                        <button
                            onClick={() => setNotifOpen((o) => !o)}
                            className="relative rounded-full p-2 hover:bg-slate-100"
                        >
                            <Bell className="h-6 w-6 text-slate-700" />
                            {unreadCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[18px] px-1 h-4 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">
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
