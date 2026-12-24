import { expect, test } from "@playwright/test";
import { wallNotes } from "../components/world/guestbook-store";
import { guestbook } from "../content/guestbook";
import { NOTE_LIMITS, readNote } from "../lib/guestbook";

test("guestbook: notes are tidied, limited and checked", () => {
  expect(readNote("  Ada\r\nBcc: x ", "Lovely\n\nmuseum")).toEqual({ values: { name: "Ada Bcc: x", note: "Lovely museum" }, errors: null });
  expect(readNote("", "").errors).toEqual({ name: expect.any(String), note: expect.any(String) });
  expect(readNote(null, undefined).errors).toBeTruthy();
  expect(readNote("Ada", "visit www.example.com").errors?.note).toMatch(/links/);
  const long = readNote("a".repeat(500), "b ".repeat(500)).values;
  expect(long.name.length).toBeLessThanOrEqual(NOTE_LIMITS.name);
  expect(long.note.length).toBeLessThanOrEqual(NOTE_LIMITS.note);
});

test("guestbook: a visitor's own note waits for approval, then shows once", () => {
  const own = { name: "Ada", note: "Lovely museum", date: "2026-01-02" };
  const other = { name: "Lin", note: "Hello", date: "2026-01-01" };
  expect(wallNotes(null, [other])).toEqual([other]);
  expect(wallNotes(own, [other])).toEqual([{ ...own, waiting: true }, other]);
  expect(wallNotes(own, [{ ...own, date: "2026-01-05" }, other])).toHaveLength(2);
});

test("guestbook: published notes pass the same checks as the form", () => {
  for (const n of guestbook) {
    expect(readNote(n.name, n.note), n.name).toEqual({ values: { name: n.name, note: n.note }, errors: null });
    expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
});
