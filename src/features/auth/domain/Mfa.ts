/** Two-factor authentication of one's own account (SPC-2026-10-17-001). */
export interface MfaStatus {
  /** False while the server has no encryption key. */
  available: boolean;
  enabled: boolean;
  recoveryCodesRemaining: number;
  /**
   * What the account gives to turn it on or off: its password, or for an
   * account without one (a Google account) a code mailed to it (AUTH-06).
   * Missing from an admin older than this answer: the password.
   */
  proof?: MfaProofKind;
}

export type MfaProofKind = "password" | "email";

/** The proof sent with the step. */
export type MfaProof = { password: string } | { emailCode: string };

/** The step a mailed code is asked for. */
export type MfaEmailCodePurpose = "enrollment" | "disable";

/** Where the code was mailed, masked, and for how long it works. */
export interface MfaEmailCodeSent {
  sentTo: string;
  validForSeconds: number;
}

export interface MfaEnrollment {
  /** The address the authenticator app reads from the QR code. */
  otpauthUri: string;
  /** The same secret, for apps that cannot scan a QR code. */
  secret: string;
}

export interface MfaRecoveryCodes {
  recoveryCodes: string[];
}

/** A sign-in that waits for its code (FRS-14). */
export interface PendingSignIn {
  mfaRequired: true;
  /** Days a browser may skip the code, as the admin allows; 0 hides it. */
  trustedDeviceDays: number;
}
