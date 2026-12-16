import type { Metadata } from "next";
import { AdminLoginForm } from "@/components/AdminLoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion admin",
  description: "Connexion à l'espace d'administration Oxideve.",
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // Uniquement une page de l'admin : ni javascript:, ni site externe, ni //hote.
  const safeNext = typeof next === "string" && /^\/admin(\/|\?|$)/.test(next) && !next.startsWith("//") ? next : "/admin";
  return <AdminLoginForm nextPath={safeNext} />;
}
