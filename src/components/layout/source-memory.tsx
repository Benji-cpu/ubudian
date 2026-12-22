"use client";

import { useEffect } from "react";
import { rememberSource } from "@/lib/newsletter-source";

/** Notes on landing which link brought the visit, read by the sign-up forms. */
export function SourceMemory() {
  useEffect(() => rememberSource(), []);
  return null;
}
