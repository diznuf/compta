import "next-auth"
import { Role } from "@/lib/authz"

declare module "next-auth" {
    interface Session {
        user: {
            id: string
            name: string
            email: string
            role: Role
        }
    }

    interface User {
        id: string
        name: string
        email: string
        role: Role
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        id: string
        role: Role
    }
}
