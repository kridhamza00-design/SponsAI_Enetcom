"use client";
import { Printer } from "lucide-react";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-dark btn-sm">
      <Printer className="size-4" aria-hidden />{label}
    </button>
  );
}
