"use client";

import { useEffect, useState } from "react";
import { openWorldPanel } from "./places";
import { codeWatcher, enterCode, panelTitle, type Toast, TOAST_EVENT } from "./secrets";
import styles from "./world.module.css";

/** Short message for a found star, a cat or the key code. */
export function SecretToast({ active }: { active: boolean }) {
  const [message, setMessage] = useState<Toast | null>(null);
  useEffect(() => {
    let timer = 0;
    const show = (event: Event) => {
      const next = (event as CustomEvent<Toast>).detail;
      setMessage(next);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(null), next.panel ? 9000 : 5000);
    };
    window.addEventListener(TOAST_EVENT, show);
    return () => { window.clearTimeout(timer); window.removeEventListener(TOAST_EVENT, show); };
  }, []);
  useEffect(() => {
    if (!active) return;
    const typed = codeWatcher();
    const key = (event: KeyboardEvent) => { if (!event.repeat && typed(event.code)) enterCode(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active]);
  const { title, text, panel } = message ?? {};
  return (
    <div className={styles.toast} role="status" hidden={!active || !message}>
      {message ? <><p><strong>{title}</strong>{text}</p>{panel ? <button type="button" onClick={() => { setMessage(null); openWorldPanel(panel); }}>See {panelTitle(panel)}</button> : null}</> : null}
    </div>
  );
}
