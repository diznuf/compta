import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import type { Role } from "@/lib/authz"

export const { handlers, signIn, signOut, auth } = NextAuth({
    trustHost: true,
    providers: [
        Credentials({
            credentials: {
                login: { label: "Username or Email" },
                password: { label: "Password", type: "password" }
            },
            async authorize(credentials) {
                if (!credentials?.login || !credentials?.password) {
                    return null
                }

                const rawLogin = String(credentials.login).trim()
                if (!rawLogin) {
                    return null
                }
                const normalizedLogin = rawLogin.toLowerCase()

                // Find user by username OR email
                let user = await prisma.user.findFirst({
                    where: {
                        isActive: true,
                        OR: [
                            { email: rawLogin },
                            { username: rawLogin }
                        ]
                    }
                })

                // Backward-compatible case-insensitive lookup for existing data
                if (!user && normalizedLogin !== rawLogin) {
                    user = await prisma.user.findFirst({
                        where: {
                            isActive: true,
                            OR: [
                                { email: normalizedLogin },
                                { username: normalizedLogin }
                            ]
                        }
                    })
                }

                if (!user) {
                    return null
                }

                const inputPassword = String(credentials.password)
                const isBcryptHash = /^\$2[aby]\$\d{2}\$/.test(user.password)
                let passwordMatch = false

                if (isBcryptHash) {
                    passwordMatch = await bcrypt.compare(inputPassword, user.password)
                } else if (inputPassword === user.password) {
                    passwordMatch = true
                    // Transparently upgrade legacy plaintext passwords to bcrypt
                    const upgradedHash = await bcrypt.hash(inputPassword, 10)
                    await prisma.user.update({
                        where: { id: user.id },
                        data: { password: upgradedHash }
                    })
                }

                if (!passwordMatch) {
                    return null
                }

                return {
                    id: user.id,
                    email: user.email ?? '',
                    name: user.name ?? '',
                    role: user.role as Role
                }
            }
        })
    ],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.role = user.role
                token.id = user.id
            }
            return token
        },
        async session({ session, token }) {
            if (!session.user) return session
            session.user.role = token.role as Role
            session.user.id = token.id as string
            return session
        }
    },
    pages: {
        signIn: "/login"
    }
})
