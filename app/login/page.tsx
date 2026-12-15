import { signIn } from "@/auth";
import Logo from "@/components/Logo";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="login">
      <main className="card login-card">
        <h1>
          <Logo />
        </h1>
        <p className="login-tagline">Resúmenes estructurados de sentencias judiciales, listos para revisar.</p>
        {error === "AccessDenied" && (
          <p className="alert alert-error" role="alert">
            Tu cuenta de Google no está autorizada para usar Legalon.
          </p>
        )}
        {error && error !== "AccessDenied" && (
          <p className="alert alert-error" role="alert">
            No se pudo iniciar sesión. Intentá de nuevo.
          </p>
        )}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/analizar" });
          }}
        >
          <button type="submit" className="btn btn-primary btn-block">Ingresar con Google</button>
        </form>
      </main>
    </div>
  );
}
