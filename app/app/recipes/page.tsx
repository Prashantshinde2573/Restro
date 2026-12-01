"use client";

// Recipes now live in Stock → Recipes. Old links land there.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RecipesMoved() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/app/inventory?tab=recipes${window.location.search.replace(/^\?/, "&")}`);
  }, [router]);
  return null;
}
