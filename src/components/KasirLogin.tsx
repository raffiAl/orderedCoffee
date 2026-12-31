"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";

export function KasirLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("kasir@kopi.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) router.replace("/kasir");
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Email dan password wajib diisi.");
      return;
    }
    setSubmitting(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) {
      setError(
        signInError.message.toLowerCase().includes("invalid")
          ? "Email atau password salah."
          : "Gagal masuk. Coba lagi beberapa saat.",
      );
      setSubmitting(false);
      return;
    }
    router.replace("/kasir");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Brand href={null} className="text-2xl" />
        </div>
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-espresso/5 bg-paper p-6 shadow-sm"
        >
          <h1 className="text-xl font-bold tracking-tight">Masuk sebagai kasir</h1>
          <p className="mt-1 text-sm text-mocha">Kelola pesanan yang masuk dari meja.</p>

          <label htmlFor="kasir-email" className="mt-5 block text-sm font-semibold">
            Email
          </label>
          <input
            id="kasir-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            className="mt-1.5 w-full rounded-xl border border-latte bg-cream/60 px-4 py-3 text-base outline-none transition focus:border-espresso"
          />

          <label htmlFor="kasir-password" className="mt-4 block text-sm font-semibold">
            Password
          </label>
          <input
            id="kasir-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-xl border border-latte bg-cream/60 px-4 py-3 text-base outline-none transition focus:border-espresso"
          />

          {error && (
            <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-xs text-accent">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 w-full rounded-full bg-espresso py-3 text-sm font-semibold text-cream transition active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? "Memeriksa…" : "Masuk"}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-mocha/70">
          Halaman ini hanya untuk staff. Pelanggan cukup scan QR di meja.
        </p>
      </div>
    </main>
  );
}
