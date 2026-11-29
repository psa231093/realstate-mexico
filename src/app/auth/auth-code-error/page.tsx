import Link from "next/link";

export default function AuthCodeError() {
  return (
    <main className="mx-auto max-w-lg space-y-4 px-6 py-20">
      <h1 className="text-2xl font-semibold">No pudimos iniciar tu sesión</h1>
      <p>Vuelve a la página de inicio e intenta iniciar sesión nuevamente.</p>
      <Link className="text-primary underline" href="/">Volver al inicio</Link>
    </main>
  );
}
