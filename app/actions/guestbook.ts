"use server";

import type { GuestNote } from "@/content/guestbook";
import { type NoteErrors, readNote } from "@/lib/guestbook";
import { mailOwner } from "@/lib/mail";

export type GuestbookState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: NoteErrors;
  /** Echoed back on error so the form can keep what the visitor typed. */
  values?: { name: string; note: string };
  /** The note as it was sent, for the visitor's own wall. */
  sent?: GuestNote;
};

const THANKS = "Thank you! Your note is with Arvind. It appears for everyone once approved.";

/** Emails a note to Arvind. Nothing is published until it is added to content/guestbook.ts. */
export async function signGuestbook(_previous: GuestbookState, formData: FormData): Promise<GuestbookState> {
  // Honeypot: real visitors never see or fill this field.
  if (String(formData.get("company") ?? "").trim()) return { status: "success", message: THANKS };

  const { values, errors } = readNote(formData.get("name"), formData.get("note"));
  if (errors) return { status: "error", message: "Please fix the highlighted fields.", errors, values };

  const sent: GuestNote = { ...values, date: new Date().toISOString().slice(0, 10) };
  const result = await mailOwner({
    subject: `Guestbook note from ${values.name}`,
    text: `${values.name} signed the guestbook:\n\n${values.note}\n\nTo publish it, add this line at the top of the list in content/guestbook.ts:\n\n  ${JSON.stringify(sent)},\n`,
  });
  if (result === "sent") return { status: "success", message: THANKS, sent };
  return {
    status: "error",
    message: result === "unconfigured" ? "The guestbook can't receive notes yet. Please email me instead." : "Sending failed. Please try again or email me instead.",
    values,
  };
}
