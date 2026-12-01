/** Two-factor authentication of one's own account (SPC-2026-10-17-001). */
export interface MfaStatus {
  /** False while the server has no encryption key. */
  available: boolean;
  enabled: boolean;
  recoveryCodesRemaining: number;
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

/** The longest a browser may be trusted, in days, as the admin allows. */
const MAX_TRUSTED_DEVICE_DAYS = 365;

/**
 * The days a browser may skip the code, read from the address after a
 * Google sign-in (FRS-14): a whole number from 1 to 365, or 0, which hides
 * the choice. The server keeps its own duration: this is only what is shown.
 */
export const trustedDeviceDaysOf = (value: string | null | undefined) => {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= MAX_TRUSTED_DEVICE_DAYS
    ? days
    : 0;
};
