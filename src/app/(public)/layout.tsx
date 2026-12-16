import type { ReactNode } from "react";
import { PublicShell } from "@/components/layout/public-shell";
import "./public.css";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
