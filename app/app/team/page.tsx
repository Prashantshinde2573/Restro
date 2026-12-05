"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Staff sales moved into Members & access as a tab: old links land there. */
export default function TeamPage() {
  const router = useRouter();
  useEffect(() => router.replace("/app/access?tab=sales"), [router]);
  return null;
}
