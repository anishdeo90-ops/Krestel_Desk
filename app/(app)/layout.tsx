import { Suspense } from "react";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Shell><Suspense>{children}</Suspense></Shell>;
}
