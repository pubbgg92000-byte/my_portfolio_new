import { Resend } from "resend";

const FALLBACK_TO = "mangalarapuarvind@gmail.com";
const FALLBACK_FROM = "Portfolio <onboarding@resend.dev>";

/** Emails the site owner. Server only. Errors are logged here, so callers only choose what to tell the visitor. */
export async function mailOwner(mail: { subject: string; text: string; replyTo?: string }): Promise<"sent" | "unconfigured" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("RESEND_API_KEY is not set. The site cannot send email.");
    return "unconfigured";
  }
  try {
    const { error } = await new Resend(apiKey).emails.send({
      from: process.env.CONTACT_FROM_EMAIL ?? FALLBACK_FROM,
      to: process.env.CONTACT_TO_EMAIL ?? FALLBACK_TO,
      ...mail,
    });
    if (error) {
      console.error("Resend rejected the message:", error);
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error("Sending email failed:", error);
    return "failed";
  }
}
