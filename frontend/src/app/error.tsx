'use client';

export default function ErrorPage() {
  return (
    <main id="contenu" className="mx-auto max-w-2xl px-4 py-12 text-center">
      <h1 className="text-xl font-extrabold">Les prix sont indisponibles pour le moment</h1>
      <p className="mt-2 text-gray-300">Le reste du site fonctionne. Réessayez dans quelques minutes.</p>
      {/* A full reload: the failed read happened on the server */}
      <button onClick={() => window.location.reload()} className="mt-4 min-h-11 rounded-lg border border-control px-4 hover:bg-raised">
        Réessayer
      </button>
    </main>
  );
}
