import type { FC } from "react";
import { StoredValueFlag } from "@/shared/components/StoredValueFlag";

interface ReporterAddressProps {
  /** The address as the server sent it: never rebuilt nor guessed here. */
  address: string;
  /** False when the server flags the stored address as malformed. */
  valid?: boolean;
}

/**
 * The address a guest left with a report. The server sends a malformed one
 * as stored, flagged, to bug moderators only (variamos_ms_admin #370, as
 * EV-29 for the accounts); others receive no address at all.
 */
export const ReporterAddress: FC<ReporterAddressProps> = ({
  address,
  valid,
}) => (
  <>
    {address}
    {valid === false && <StoredValueFlag kind="address" />}
  </>
);
