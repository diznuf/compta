'use client'

import { signOut } from 'next-auth/react'
import { LogOut, Menu, Bell, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'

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

export function DashboardLayout({ children, user, navigation }: DashboardLayoutProps) {
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [notifications, setNotifications] = useState<any[]>([])
    const [notifOpen, setNotifOpen] = useState(false)
    const notifRefDesktop = useRef<HTMLDivElement | null>(null)
    const notifRefMobile = useRef<HTMLDivElement | null>(null)
    const [toast, setToast] = useState<{ message: string; ts: number } | null>(null)
    const toastTimer = useRef<NodeJS.Timeout | null>(null)

    useEffect(() => {
        let mounted = true

        const fetchNotifs = async () => {
            try {
                const res = await fetch('/api/notifications?take=20&unreadOnly=true')
                if (!res.ok) return
                const data = await res.json()
                if (mounted) {
                    const prevUnread = notifications.filter((n) => !n.read).length
                    const nextUnread = data.filter((n: any) => !n.read).length
                    if (nextUnread > prevUnread) {
                        if (toastTimer.current) clearTimeout(toastTimer.current)
                        setToast({ message: `+${nextUnread - prevUnread} nouvelle(s) notification(s)`, ts: Date.now() })
                        toastTimer.current = setTimeout(() => setToast(null), 4000)
                    }
                    setNotifications(data)
                }
            } catch (e) {
                // ignore
            }
        }

        fetchNotifs()
        const id = setInterval(fetchNotifs, 10000) // 10s polling
        return () => {
            mounted = false
            clearInterval(id)
        }
    }, [])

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

    const markAllRead = async () => {
        try {
            await fetch('/api/notifications', { method: 'POST' })
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        } catch (e) {
            // ignore
        }
    }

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
                        {navigation.map((item) => (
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
                            {notifOpen && (
                                <div className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-xl shadow-lg p-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-semibold text-slate-800">Notifications</span>
                                        <button onClick={markAllRead} className="text-xs text-blue-600 hover:text-blue-700">Tout marquer lu</button>
                                    </div>
                                    <div className="max-h-80 overflow-y-auto space-y-2">
                                        {notifications.length === 0 && <p className="text-sm text-slate-500">Aucune notification</p>}
                                        {notifications.map((n) => (
                                            <a key={n.id} href={n.link || '#'} className="block rounded-lg border border-slate-100 p-2 hover:bg-slate-50">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-semibold text-blue-600">{n.type}</span>
                                                    {!n.read && <Check className="h-3 w-3 text-emerald-500" />}
                                                </div>
                                                <p className="text-sm text-slate-800">{n.message}</p>
                                                <p className="text-[11px] text-slate-500">{new Date(n.createdAt).toLocaleString()}</p>
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}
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
                        {notifOpen && (
                            <div className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-xl shadow-lg p-3">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm font-semibold text-slate-800">Notifications</span>
                                    <button onClick={markAllRead} className="text-xs text-blue-600 hover:text-blue-700">Tout marquer lu</button>
                                </div>
                                <div className="max-h-80 overflow-y-auto space-y-2">
                                    {notifications.length === 0 && <p className="text-sm text-slate-500">Aucune notification</p>}
                                    {notifications.map((n) => (
                                        <a key={n.id} href={n.link || '#'} className="block rounded-lg border border-slate-100 p-2 hover:bg-slate-50">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-semibold text-blue-600">{n.type}</span>
                                                {!n.read && <Check className="h-3 w-3 text-emerald-500" />}
                                            </div>
                                            <p className="text-sm text-slate-800">{n.message}</p>
                                            <p className="text-[11px] text-slate-500">{new Date(n.createdAt).toLocaleString()}</p>
                                        </a>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                    {children}
                    {toast && (
                        <div className="fixed bottom-6 right-6 z-50">
                            <div className="bg-slate-900 text-white px-4 py-3 rounded-lg shadow-xl flex items-center gap-3 min-w-[240px]">
                                <Bell className="h-5 w-5 text-yellow-300" />
                                <div className="text-sm font-semibold">{toast.message}</div>
                                <button className="ml-auto text-xs text-slate-200 hover:text-white" onClick={() => setToast(null)}>
                                    OK
                                </button>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    )
}
