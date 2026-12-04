/**
 * An account a notification can be sent to, as the admin shows it to a
 * sender: active only, its address masked (`an•••@example.org`), without
 * the management of the accounts (FEA-11, ADR-0105).
 */
export interface RecipientUser {
  id: string;
  name: string;
  user: string;
  email: string;
}

/** A role a notification can be sent to; the dispatch takes its name. */
export interface RecipientRole {
  id: number;
  name: string;
}
