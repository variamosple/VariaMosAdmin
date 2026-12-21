import { Paginator } from "@variamosple/variamos-components";
import { type FC, type ReactNode, useId } from "react";
import { Alert, Badge, Button, Col, Form, Row, Spinner } from "react-bootstrap";
import type { UseFormRegisterReturn } from "react-hook-form";
import { instantsOfInput, offsetMinutes } from "@/shared/domain/TimeZone";
import type { JournalAccount } from "../domain/JournalEntry";

/** The fields of the search form shared by both journals. */
export interface CommonFields {
  from?: string;
  to?: string;
  user?: string;
  outcome?: string;
}

const MINUTE_MS = 60_000;
const HALF_DAY_MS = 12 * 60 * MINUTE_MS;

/**
 * The instant a time of the form means in the zone (FEA-16). An hour that
 * comes twice when clocks go back gives its first instant for "From", its
 * second for "To"; an hour skipped when they go forward falls after it.
 */
const instantOf = (
  value: string | undefined,
  zone: string,
  bound: "from" | "to",
): Date | undefined => {
  if (!value) return undefined;
  const typed = instantsOfInput(value, zone);
  if (typed.kind === "single") return typed.instant;
  if (typed.kind === "ambiguous")
    return typed.instants[bound === "from" ? 0 : 1];
  if (typed.kind === "invalid") return undefined;
  // Read with the offset of before the gap, as a browser does: 02:30
  // skipped is 03:30 of the new offset
  const asUtc = new Date(`${value}:00Z`).getTime();
  const before = offsetMinutes(new Date(asUtc - HALF_DAY_MS), zone);
  return new Date(asUtc - before * MINUTE_MS);
};

/**
 * The period, account and outcome, as filters for the server. The times
 * are read in the zone the journal shows its dates in, and "To" includes
 * its whole minute: "To 10:30" keeps an entry of 10:30:59 (FEA-16).
 */
export const commonFilterOf = (fields: CommonFields, zone: string) => {
  const to = instantOf(fields.to, zone, "to");
  return {
    from: instantOf(fields.from, zone, "from")?.toISOString(),
    to: to && new Date(to.getTime() + MINUTE_MS - 1).toISOString(),
    user: fields.user?.trim() || undefined,
    outcome: fields.outcome || undefined,
  };
};

/** Name and e-mail of the account, or its id once it is deleted. */
export const accountLabel = (
  id: string | null,
  account: JournalAccount | null,
): string => {
  if (account) {
    return [account.name, account.email && `(${account.email})`]
      .filter(Boolean)
      .join(" ");
  }
  return id ? `${id} (deleted account)` : "—";
};

const OUTCOME_COLORS: Readonly<Record<string, string>> = {
  success: "success",
  warning: "warning",
};

/** Green, orange for a security alert, red for anything else. */
export const OutcomeBadge: FC<{ outcome: string }> = ({ outcome }) => {
  const color = OUTCOME_COLORS[outcome] ?? "danger";
  // Dark text on orange: white falls under the AA contrast
  return (
    <Badge bg={color} text={color === "warning" ? "dark" : undefined}>
      {outcome}
    </Badge>
  );
};

/** Period, account and outcome, registered by the form of each journal. */
export const CommonFilterFields: FC<
  Record<keyof CommonFields, UseFormRegisterReturn> & {
    timeZone: string;
    /** The outcomes the journal has, offered by the filter. */
    outcomes: readonly string[];
  }
> = ({ from, to, user, outcome, timeZone, outcomes }) => {
  const zoneId = useId();
  return (
    <>
      <Col md={3}>
        <Form.Group controlId="journal-from">
          <Form.Label>From</Form.Label>
          <Form.Control
            type="datetime-local"
            aria-describedby={`${zoneId}-from`}
            {...from}
          />
          <Form.Text id={`${zoneId}-from`} muted>
            In {timeZone}
          </Form.Text>
        </Form.Group>
      </Col>
      <Col md={3}>
        <Form.Group controlId="journal-to">
          <Form.Label>To</Form.Label>
          <Form.Control
            type="datetime-local"
            aria-describedby={`${zoneId}-to`}
            {...to}
          />
          <Form.Text id={`${zoneId}-to`} muted>
            In {timeZone}, its minute included
          </Form.Text>
        </Form.Group>
      </Col>
      <Col md={3}>
        <Form.Group controlId="journal-user">
          <Form.Label>Account</Form.Label>
          <Form.Control
            placeholder="Name, e-mail or id"
            maxLength={255}
            {...user}
          />
        </Form.Group>
      </Col>
      <Col md={3}>
        <Form.Group controlId="journal-outcome">
          <Form.Label>Outcome</Form.Label>
          <Form.Select {...outcome}>
            <option value="">All</option>
            {outcomes.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
      </Col>
    </>
  );
};

export const SearchButtons: FC<{ isLoading: boolean; onReset: () => void }> = ({
  isLoading,
  onReset,
}) => (
  <Col xs="auto" className="d-flex gap-2 align-items-end">
    <Button type="submit" disabled={isLoading}>
      Search
    </Button>
    <Button variant="outline-secondary" onClick={onReset} disabled={isLoading}>
      Reset
    </Button>
  </Col>
);

/** Error, count, paginator and spinner around the table of a journal. */
export const JournalResults: FC<{
  error?: string;
  isLoading: boolean;
  totalItems: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  children: ReactNode;
}> = ({
  error,
  isLoading,
  totalItems,
  currentPage,
  totalPages,
  onPageChange,
  children,
}) => {
  if (error) return <Alert variant="danger">{error}</Alert>;
  if (isLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center p-5">
        <Spinner animation="border" variant="primary" className="me-2" />
        <span>Loading the journal...</span>
      </div>
    );
  }
  if (totalItems === 0) {
    return <Alert variant="secondary">No entry for these filters.</Alert>;
  }
  return (
    <>
      <Row className="align-items-center mb-2">
        <Col>
          {totalItems} {totalItems === 1 ? "entry" : "entries"}, newest first
        </Col>
        <Col xs="auto">
          <Paginator
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </Col>
      </Row>
      {children}
    </>
  );
};
