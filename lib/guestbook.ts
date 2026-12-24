export const NOTE_LIMITS = { name: 40, note: 200 };

export type NoteErrors = { name?: string; note?: string };

/** One line, no control characters, single spaces. */
const clean = (value: unknown, max: number) =>
  String(value ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim().slice(0, max).trim();

/** Tidies and checks what a visitor typed. `errors` is null when the note can be sent. */
export function readNote(name: unknown, note: unknown) {
  const values = { name: clean(name, NOTE_LIMITS.name), note: clean(note, NOTE_LIMITS.note) };
  const errors: NoteErrors = {};
  if (values.name.length < 2) errors.name = "Please enter your name.";
  if (values.note.length < 3) errors.note = "Please write a short note.";
  else if (/https?:|www\./i.test(values.note)) errors.note = "Please leave links out of the note.";
  return { values, errors: Object.keys(errors).length ? errors : null };
}
