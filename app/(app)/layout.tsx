import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import Logo from "@/components/Logo";
import NavLinks from "@/components/NavLinks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { name, email, image } = session.user;

  return (
    <>
      <header className="header">
        <Logo />
        <NavLinks />
        <div className="user">
          {image && <img src={image} alt="" referrerPolicy="no-referrer" />}
          <span className="user-name">{name ?? email}</span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button type="submit" className="btn btn-ghost btn-sm">Cerrar sesión</button>
          </form>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
