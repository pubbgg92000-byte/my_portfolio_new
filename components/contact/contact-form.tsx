"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { CheckCircle2, Loader2, Send, TriangleAlert } from "lucide-react";
import { sendContactMessage, type ContactState } from "@/app/actions/contact";
import { profile, profileEmailUrl } from "@/content/profile";
import { contactMistakes } from "@/lib/contact-check";
import { safeAction } from "@/lib/safe-action";

const initialState: ContactState = { status: "idle" };

const deliver = safeAction<ContactState>(sendContactMessage, (formData) => ({
  status: "error",
  message: "Your message did not get through. Check your connection and try again, or email me directly.",
  values: { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? ""), message: String(formData.get("message") ?? "") },
}));

/** On the server this stays the plain action, so the form also works without JavaScript. */
const send: typeof deliver = typeof window === "undefined" ? deliver : async (previous, formData) => contactMistakes(formData) ?? deliver(previous, formData);

export function ContactForm({ heading: Heading = "h3" }: { heading?: "h2" | "h3" }) {
  // React 19: pending flips while the server action runs, and the form
  // resets to defaultValue afterwards, so errors echo values back.
  const [state, formAction, pending] = useActionState(send, initialState);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  // The button was disabled while sending, which dropped the focus.
  useEffect(() => {
    if (state.status === "idle") return;
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
    else {
      const answer = form.current?.querySelector<HTMLElement>(".form-status");
      if (document.activeElement === document.body) (state.status === "error" ? form.current?.querySelector<HTMLElement>("[type=submit]") : answer)?.focus({ preventScroll: true });
      // On a phone the answer is just below the screen.
      answer?.scrollIntoView({ block: "nearest" });
    }
  }, [state]);

  return (
    <form ref={form} action={formAction} className="contact-form" noValidate aria-busy={pending} aria-describedby={`${id}-status`}>
      <div className="contact-form-head">
        <Heading className="contact-form-title">Send a message</Heading>
      </div>

      <div className="contact-form-grid">
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input
            id={`${id}-name`}
            name="name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            required
            maxLength={80}
            defaultValue={values.name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
          />
          {errors.name ? <span className="field-error" id={`${id}-name-error`}>{errors.name}</span> : null}
        </div>

        <div className="field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            required
            maxLength={120}
            defaultValue={values.email}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${id}-email-error` : undefined}
          />
          {errors.email ? <span className="field-error" id={`${id}-email-error`}>{errors.email}</span> : null}
        </div>

        <div className="field field-wide">
          <label htmlFor={`${id}-message`}>Message</label>
          <textarea
            id={`${id}-message`}
            name="message"
            rows={5}
            required
            maxLength={2000}
            defaultValue={values.message}
            placeholder="What are you building, and how can I help?"
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={errors.message ? `${id}-message-error` : undefined}
          />
          {errors.message ? <span className="field-error" id={`${id}-message-error`}>{errors.message}</span> : null}
        </div>

        <div className="field-honeypot" aria-hidden="true">
          <label htmlFor={`${id}-company`}>Company</label>
          <input id={`${id}-company`} name="company" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      <div className="contact-form-footer">
        <button type="submit" className="button button-key" disabled={pending}>
          {pending
            ? <><Loader2 className="spin" aria-hidden="true" />Sending…</>
            : <>Send message<Send aria-hidden="true" /></>}
        </button>
        <p id={`${id}-status`} className={`form-status ${state.status}`} role="status" aria-live="polite" tabIndex={-1}>
          {state.status === "success" ? <><CheckCircle2 aria-hidden="true" />{state.message}</> : null}
          {state.status === "error" ? <><TriangleAlert aria-hidden="true" /><span>{state.message}{state.fieldErrors ? null : <> <a href={profileEmailUrl}>{profile.email}</a></>}</span></> : null}
        </p>
      </div>
    </form>
  );
}
