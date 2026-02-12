export function getDepartmentLabel(role?: string) {
    if (!role) return 'Departement inconnu'

    const map: Record<string, string> = {
        GENERAL_RESOURCES: 'Moyens generaux',
        MAGASIN: 'Magasin',
        ACCOUNTING: 'Comptabilite',
        CASHDESK: 'Caisse',
        CEO: 'Direction generale',
        SUPERADMIN: 'Administration'
    }

    return map[role] ?? role
}

