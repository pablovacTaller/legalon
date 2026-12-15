import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

function isAllowed(email: string | null | undefined) {
  if (!email) return false;
  const allowed = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn: ({ profile }) => isAllowed(profile?.email),
    authorized: ({ auth, request }) => {
      if (auth?.user) return true;
      if (request.nextUrl.pathname.startsWith("/api/")) {
        return Response.json({ error: "No autorizado" }, { status: 401 });
      }
      return false;
    },
  },
});
