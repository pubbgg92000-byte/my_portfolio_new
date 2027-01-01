"use client";

import { useState } from "react";

export function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      location.href = `mailto:${email}`;
    }
  };
  return <button type="button" className="button" onClick={copy}><span aria-live="polite">{copied ? "Email copied" : "Copy email"}</span></button>;
}
