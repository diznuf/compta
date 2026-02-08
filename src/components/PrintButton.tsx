'use client'

interface PrintButtonProps {
    label?: string
}

export function PrintButton({ label = 'Imprimer' }: PrintButtonProps) {
    return (
        <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg font-semibold shadow-lg hover:bg-blue-700 transition-colors print:hidden"
        >
            {label}
        </button>
    )
}
