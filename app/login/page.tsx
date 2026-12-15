import { signIn } from "@/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="login">
      <h1>Legalon</h1>
      {error === "AccessDenied" && (
        <p className="error">Tu cuenta de Google no está autorizada para usar Legalon.</p>
      )}
      {error && error !== "AccessDenied" && (
        <p className="error">No se pudo iniciar sesión. Intentá de nuevo.</p>
      )}
      <form
        action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/analizar" });
        }}
      >
        <button type="submit">Ingresar con Google</button>
      </form>
    </div>
  );
}
