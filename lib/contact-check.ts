import type { ContactState } from "@/app/actions/contact";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Single-line fields: strip newlines so they can never inject extra headers. */
const singleLine = (value: FormDataEntryValue | null, max: number) =>
  String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

export function readContact(formData: FormData) {
  return {
    name: singleLine(formData.get("name"), 80),
    email: singleLine(formData.get("email"), 120),
    message: String(formData.get("message") ?? "").trim().slice(0, 2000),
  };
}

/** The form asks this before it sends, so a mistake shows at once and offline too. The server asks again. */
export function contactMistakes(formData: FormData): ContactState | null {
  const values = readContact(formData);
  const fieldErrors: ContactState["fieldErrors"] = {};
  if (values.name.length < 2) fieldErrors.name = "Please enter your name (at least 2 characters).";
  if (!EMAIL_PATTERN.test(values.email)) fieldErrors.email = "Please enter a valid email address.";
  if (values.message.length < 10) fieldErrors.message = "Tell me a little more (at least 10 characters).";
  return Object.keys(fieldErrors).length ? { status: "error", message: "Please fix the highlighted fields.", fieldErrors, values } : null;
}
