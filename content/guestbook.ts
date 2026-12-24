export type GuestNote = { name: string; note: string; /** YYYY-MM-DD */ date: string };

/**
 * Approved guestbook notes, newest first. The /3d guestbook shows these to everyone.
 *
 * Each signed note arrives by email with a line that is ready to paste here.
 * Only add notes that real visitors sent.
 */
export const guestbook: GuestNote[] = [];
