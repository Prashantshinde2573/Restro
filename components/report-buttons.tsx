"use client";

// "PDF" and "WhatsApp" for the daily report and the month's profit & loss (made on this device).
import { Download, MessageCircle } from "lucide-react";
import { useState } from "react";
import { L } from "@/lib/i18n";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toast";
import { downloadBlob, shareOrDownload } from "@/lib/share-file";

export function ReportButtons({ make, name, text }: { make: () => Promise<Uint8Array>; name: string; text: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"" | "pdf" | "wa">("");
  const run = async (kind: "pdf" | "wa") => {
    setBusy(kind);
    try {
      const bytes = await make();
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      if (kind === "pdf") downloadBlob(name, blob);
      else if ((await shareOrDownload(name, blob, text)) === "downloaded") toast(L("PDF saved. Attach it in WhatsApp."));
    } catch {
      toast(L("Couldn't make the PDF. Try again."));
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="tinted" disabled={!!busy} onClick={() => run("pdf")}><Download size={15} /> {busy === "pdf" ? L("Making…") : L("PDF")}</Button>
      <Button size="sm" disabled={!!busy} className="!bg-[#25D366] hover:!bg-[#1fb757]" onClick={() => run("wa")}><MessageCircle size={15} /> {L("WhatsApp")}</Button>
    </div>
  );
}
