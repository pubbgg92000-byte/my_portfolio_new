"use server";

import { contactMistakes, readContact } from "@/lib/contact-check";
import { mailOwner } from "@/lib/mail";

export type ContactField = "name" | "email" | "message";

export type ContactState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<ContactField, string>>;
  /** Echoed back on error so the form can keep what the visitor typed. */
  values?: Partial<Record<ContactField, string>>;
};

export async function sendContactMessage(_previous: ContactState, formData: FormData): Promise<ContactState> {
  // Honeypot: real visitors never see or fill this field.
  if (String(formData.get("company") ?? "").trim()) {
    return { status: "success", message: "Thanks! Your message is on its way." };
  }

  const mistakes = contactMistakes(formData);
  if (mistakes) return mistakes;

  const values = readContact(formData);
  const { name, email, message } = values;
  const result = await mailOwner({
    replyTo: email,
    subject: `Portfolio message from ${name}`,
    text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
  });
  if (result === "sent") return { status: "success", message: "Thanks! Your message is on its way. I usually reply within a day." };
  return {
    status: "error",
    message: result === "unconfigured" ? "The contact form isn't connected yet. Please email me directly instead." : "Sending failed. Please try again or email me directly.",
    values,
  };
}
