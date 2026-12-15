import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { name, email, image } = session.user;

  return (
    <>
      <header className="header">
        <strong>Legalon</strong>
        <nav>
          <Link href="/analizar">Analizar</Link>
          <Link href="/historial">Historial</Link>
        </nav>
        <div className="user">
          {image && <img src={image} alt="" referrerPolicy="no-referrer" />}
          <span>{name ?? email}</span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button type="submit">Cerrar sesión</button>
          </form>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
