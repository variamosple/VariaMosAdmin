import { DEFAULT_MAIN_CONTENT_ID } from "@variamosple/variamos-components";
import type { FC, ReactNode } from "react";
import { Col, Container, Row } from "react-bootstrap";
import { About } from "../components/About";

export interface SignInLayoutProps {
  children: ReactNode;
}

/**
 * The frame of the pages before sign-in. It sends no one away: a reset link
 * opens with a session too (FRS-02), and the sign-in and sign-up pages decide
 * themselves when to leave (useLeaveWhenSignedIn, FRS-03).
 */
export const SignInLayout: FC<SignInLayoutProps> = ({ children }) => {
  // The same landmark as the pages after sign-in, without a header
  return (
    <main id={DEFAULT_MAIN_CONTENT_ID} tabIndex={-1} className="h-100">
      <Container
        fluid
        className="d-flex justify-content-center align-items-center p-0 h-100 "
      >
        <Row className="w-100 h-100 overflow-y-auto">
          <Col className="col-12 col-md-6 col-xl-5 order-1 order-md-2 d-flex justify-content-center align-items-center dark-75-container sticky-md-top vh-md-100 py-4 py-md-0">
            {children}
          </Col>
          <Col className="col-12 col-md-6 col-xl-7 order-2 order-md-1">
            <About />
          </Col>
        </Row>
      </Container>
    </main>
  );
};
