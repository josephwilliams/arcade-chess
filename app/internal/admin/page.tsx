import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { adminUser } from "@/lib/admin";
import { loadAdminData } from "@/lib/adminData";
import { VCPUS } from "@/lib/gameServer";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

const LINKS = {
  vercelUsage: "https://vercel.com/fogo/~/usage",
  sentry: "https://dilo-kh.sentry.io/issues/",
  clerk: "https://dashboard.clerk.com/",
  analytics: "https://analytics.google.com/",
};

/** Only for ADMIN_EMAILS. Anyone else gets the ordinary 404, so the page doesn't even admit it's here. */
async function Admin() {
  if (!(await adminUser())) notFound();
  return <AdminPanel data={await loadAdminData()} vcpus={VCPUS} links={LINKS} />;
}

export default function AdminPage() {
  return (
    <main className="admin-page">
      <Suspense fallback={<p>Loading…</p>}>
        <Admin />
      </Suspense>
    </main>
  );
}
