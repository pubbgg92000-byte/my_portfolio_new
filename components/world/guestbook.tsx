"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { type GuestbookState, signGuestbook } from "@/app/actions/guestbook";
import { profileEmailUrl } from "@/content/profile";
import { NOTE_LIMITS } from "@/lib/guestbook";
import { safeAction } from "@/lib/safe-action";
import { keepNote, useWallNotes } from "./guestbook-store";
import styles from "./world.module.css";

const initial: GuestbookState = { status: "idle" };

const sign = safeAction<GuestbookState>(signGuestbook, (formData) => ({
  status: "error",
  message: "Your note did not get through. Check your connection and try again.",
  values: { name: String(formData.get("name") ?? ""), note: String(formData.get("note") ?? "") },
}));

/** Guestbook notes and the form to add one. Used in the world's detail panel and in the directory. */
export function Guestbook() {
  const [state, action, pending] = useActionState(sign, initial);
  const form = useRef<HTMLFormElement>(null);
  const notes = useWallNotes();
  const id = useId();
  const { errors, values } = state;
  useEffect(() => {
    if (state.sent) keepNote(state.sent);
    if (state.errors) form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [state]);
  return (
    <div className={styles.guestbook}>
      <form ref={form} action={action} noValidate aria-busy={pending}>
        <label htmlFor={`${id}-name`}>Your name</label>
        <input id={`${id}-name`} name="name" autoComplete="name" required maxLength={NOTE_LIMITS.name} defaultValue={values?.name}
          aria-invalid={errors?.name ? true : undefined} aria-describedby={errors?.name ? `${id}-name-error` : undefined} />
        {errors?.name ? <em id={`${id}-name-error`}>{errors.name}</em> : null}
        <label htmlFor={`${id}-note`}>Your note</label>
        <textarea id={`${id}-note`} name="note" rows={3} required maxLength={NOTE_LIMITS.note} defaultValue={values?.note}
          aria-invalid={errors?.note ? true : undefined} aria-describedby={`${errors?.note ? `${id}-note-error ` : ""}${id}-help`} />
        {errors?.note ? <em id={`${id}-note-error`}>{errors.note}</em> : null}
        <small id={`${id}-help`}>Up to {NOTE_LIMITS.note} characters. Arvind reads every note first; approved ones are shown publicly with the name you enter.</small>
        <div className={styles.trap} aria-hidden="true"><label htmlFor={`${id}-company`}>Company</label><input id={`${id}-company`} name="company" tabIndex={-1} autoComplete="off" /></div>
        <button type="submit" disabled={pending}>{pending ? "Sending…" : "Sign the guestbook"}</button>
        <p role="status" data-status={state.status}>
          {state.message}{state.status === "error" && !errors ? <> <a href={profileEmailUrl}>Write an email</a></> : null}
        </p>
      </form>
      {notes.length ? (
        <ul>
          {notes.map((n) => (
            <li key={`${n.date}${n.name}${n.note}`}>
              <p>{n.note}</p>
              <span>{n.name} · <time dateTime={n.date}>{n.date}</time></span>
              {n.waiting ? <span>Waiting for approval. Only you can see this. <button type="button" onClick={() => keepNote(null)}>Hide</button></span> : null}
            </li>
          ))}
        </ul>
      ) : <p>No notes yet. Yours could be the first.</p>}
    </div>
  );
}
