'use client'

import { Toaster } from 'sonner'

export function SonnerProvider() {
    return (
        <Toaster
            position="bottom-right"
            richColors
            expand={false}
            closeButton
            duration={10000}
            offset={24}
            visibleToasts={5}
            theme="light"
            toastOptions={{
                style: {
                    fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
                },
                classNames: {
                    toast: "!w-[min(420px,92vw)] !rounded-2xl !border !border-slate-200 !bg-white !shadow-2xl !p-4",
                    title: "!text-[15px] !font-semibold !text-slate-900",
                    description: "!text-[13px] !text-slate-600",
                    closeButton: "!border !border-slate-300 !bg-white !text-slate-600 hover:!bg-slate-50",
                    success: "!border-emerald-200",
                    error: "!border-rose-200",
                    info: "!border-blue-200",
                    warning: "!border-amber-200",
                },
            }}
        />
    )
}
