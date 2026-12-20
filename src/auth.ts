import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import { getEnv, isGoogleOAuthConfigured } from "@/lib/env";
import type { SupportedLanguage } from "@/lib/samples";
import {
  authenticateCredentials,
  toSafeUser,
  upsertGoogleOAuthUser,
  type UserRole,
} from "@/server/auth/auth-service";
import { prisma } from "@/server/db/client";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      code: string;
      role: UserRole;
      class_name: string;
      preferred_language: SupportedLanguage;
    } & DefaultSession["user"];
  }

  interface User {
    code?: string;
    role?: UserRole;
    class_name?: string;
    preferred_language?: SupportedLanguage;
  }
}

const providers: Provider[] = [
  Credentials({
    id: "credentials",
    name: "Student Code or Email",
    credentials: {
      identifier: { label: "Email or Roll Code (e.g. S7)", type: "text" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const identifier =
        typeof credentials?.identifier === "string" ? credentials.identifier : "";
      const password =
        typeof credentials?.password === "string" ? credentials.password : "";

      const user = await authenticateCredentials(identifier, password);
      if (!user) return null;

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.avatar_url,
        code: user.code,
        role: user.role,
        class_name: user.class_name,
        preferred_language: user.preferred_language,
      };
    },
  }),
];

if (isGoogleOAuthConfigured()) {
  const env = getEnv();
  providers.push(
    Google({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const email = user.email ?? (typeof profile?.email === "string" ? profile.email : "");
        if (!email || !account.providerAccountId) {
          return false;
        }
        const linked = await upsertGoogleOAuthUser({
          providerAccountId: account.providerAccountId,
          email,
          name: user.name ?? "Student",
          avatarUrl: user.image ?? null,
        });
        user.id = linked.id;
        user.code = linked.code;
        user.role = linked.role;
        user.class_name = linked.class_name;
        user.preferred_language = linked.preferred_language;
      }
      return true;
    },

    async jwt({ token, user, trigger }) {
      if (user?.id) {
        token.sub = user.id;
        token.code = user.code ?? "S1";
        token.role = user.role ?? "student";
        token.class_name = user.class_name ?? "Class 8";
        token.preferred_language = user.preferred_language ?? "en";
      } else if (trigger === "update" && token.sub) {
        const fresh = await prisma.user.findUnique({ where: { id: token.sub } });
        if (fresh) {
          const safe = toSafeUser(fresh);
          token.code = safe.code;
          token.role = safe.role;
          token.class_name = safe.class_name;
          token.preferred_language = safe.preferred_language;
          token.name = safe.name;
        }
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.code = (token.code as string) ?? "S1";
        session.user.role = (token.role as UserRole) ?? "student";
        session.user.class_name = (token.class_name as string) ?? "Class 8";
        session.user.preferred_language =
          (token.preferred_language as SupportedLanguage) ?? "en";
      }
      return session;
    },
  },
});
