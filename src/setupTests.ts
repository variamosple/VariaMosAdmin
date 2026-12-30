import {
  ReadableStream,
  TransformStream,
  WritableStream,
} from "node:stream/web";
import { TextDecoder, TextEncoder } from "node:util";

import "@testing-library/jest-dom/vitest";

import { notifyManager } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { vi } from "vitest";
import { server } from "./shared/tests/mocks/server";

// Flush query cache notifications on microtasks in jsdom tests so React `act()`
// captures cache updates deterministically without stray setTimeout(0) ticks.
notifyManager.setScheduler(queueMicrotask);

Object.defineProperty(globalThis, "TextEncoder", {
  value: TextEncoder,
  writable: true,
});
Object.defineProperty(globalThis, "TextDecoder", {
  value: TextDecoder,
  writable: true,
});
Object.defineProperty(globalThis, "TransformStream", {
  value: TransformStream,
  writable: true,
});
Object.defineProperty(globalThis, "ReadableStream", {
  value: ReadableStream,
  writable: true,
});
Object.defineProperty(globalThis, "WritableStream", {
  value: WritableStream,
  writable: true,
});

// Use dummy class for BroadcastChannel to prevent open handles while satisfying MSW ws.ts
class DummyBroadcastChannel {
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  close() {}
  unref() {}
}
Object.defineProperty(globalThis, "BroadcastChannel", {
  value: DummyBroadcastChannel,
  writable: true,
});

// Use dummy class for MessagePort to prevent open handles while satisfying undici
class DummyMessagePort {
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  start() {}
  close() {}
}
Object.defineProperty(globalThis, "MessagePort", {
  value: DummyMessagePort,
  writable: true,
});

interface GlobalDispatcher {
  destroy?: () => Promise<void> | void;
}

let getGlobalDispatcher: (() => GlobalDispatcher) | null = null;

try {
  const undici = require("undici");
  Object.defineProperty(globalThis, "fetch", {
    value: undici.fetch,
    writable: true,
  });
  Object.defineProperty(globalThis, "Headers", {
    value: undici.Headers,
    writable: true,
  });
  Object.defineProperty(globalThis, "Request", {
    value: undici.Request,
    writable: true,
  });
  Object.defineProperty(globalThis, "Response", {
    value: undici.Response,
    writable: true,
  });
  getGlobalDispatcher = undici.getGlobalDispatcher;
} catch (e) {
  // Fallback to native fetch if undici fails to load due to node version incompatibilities
  if (typeof globalThis.fetch === "undefined") {
    throw e;
  }
}

class MockIntersectionObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

Object.defineProperty(window, "IntersectionObserver", {
  writable: true,
  configurable: true,
  value: MockIntersectionObserver,
});

// jsdom gives no transition to an element outside the document (an empty
// string): the transition helpers of react-bootstrap would then wait NaN ms.
// Answer "0s" instead. The CSS properties of a computed style are read-only
// since jsdom 31: own properties shadow them rather than set them.
const NO_TRANSITION = new Map([
  ["transition-duration", "0s"],
  ["transition-delay", "0s"],
]);

const withoutTransition = (style: CSSStyleDeclaration): CSSStyleDeclaration => {
  const read = style.getPropertyValue.bind(style);
  return Object.defineProperties(style, {
    transitionDuration: { value: style.transitionDuration || "0s" },
    transitionDelay: { value: style.transitionDelay || "0s" },
    getPropertyValue: {
      value: (name: string) => read(name) || (NO_TRANSITION.get(name) ?? ""),
    },
  });
};

const originalGetComputedStyle = window.getComputedStyle;
window.getComputedStyle = function (elt, ...args) {
  const style = originalGetComputedStyle.call(this, elt, ...args);
  return style.transitionDuration && style.transitionDelay
    ? style
    : withoutTransition(style);
};

// A request with no handler fails the test: it would reach the network
// (TST-FRONT-06). A test that expects one declares it with server.use.
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());

// A React warning fails the test (TST-FRONT-05): an update outside act(), an
// invalid nesting or an unknown tag points to a real fault, in the component
// or in the test. React logs them as format strings ("%s"); the application's
// own error logs ("Axios error: ...") stay allowed. A test that silences
// console.error with a spy silences these too.
const reactWarnings: string[] = [];
const logError = console.error;
console.error = (...args: Parameters<typeof console.error>) => {
  const [message] = args;
  if (typeof message === "string" && message.includes("%s")) {
    const [firstLine = message] = message.split("\n");
    reactWarnings.push(firstLine);
  }
  logError(...args);
};
afterEach(() => {
  const warnings = reactWarnings.splice(0);
  if (warnings.length > 0) {
    throw new Error(
      `React warned during the test:\n- ${warnings.join("\n- ")}`,
    );
  }
});
afterAll(async () => {
  // A react-bootstrap modal or fade sets a timer of a few milliseconds that
  // ends its transition, and never clears it on unmount. A file that ends
  // just after one opens closed jsdom before the timer, which then failed
  // with "document is not defined". Let those timers run first, on real
  // timers, so that a file left on fake timers does not wait forever.
  vi.useRealTimers();
  await new Promise((resolve) => {
    setTimeout(resolve, 20);
  });
  server.close();
  if (getGlobalDispatcher) {
    const dispatcher = getGlobalDispatcher();
    if (dispatcher && typeof dispatcher.destroy === "function") {
      await dispatcher.destroy();
    }
  }
});

// Global mock for @variamosple/variamos-components to satisfy ResponseModel usages in all unit tests
vi.mock("@variamosple/variamos-components", async () => {
  class ResponseModel<T = Record<string, never>> {
    status: string;
    errorCode: number | null = null;
    message = "";
    data: T | null = null;
    constructor(status = "success") {
      this.status = status;
      this.errorCode = status === "success" ? 0 : null;
    }
    withData(data: T) {
      this.data = data;
      return this;
    }
    withError(code: number, msg: string) {
      this.errorCode = code;
      this.message = msg;
      return this;
    }
  }
  return {
    // The unsaved input and the discard confirmation of the forms
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    withPageVisit: <T>(component: T): T => component,
    NotificationProvider: ({ children }: { children: ReactNode }) => children,
    AuthWrapper: ({ children }: { children: ReactNode }) => children,
    NotAuthorized: () => null,
    ProtectedRoute: ({ children }: { children: ReactNode }) => children,
    // One button to the next page: enough to drive a paged list in a test
    Paginator: (props: {
      currentPage: number;
      totalPages: number;
      onPageChange: (page: number) => void;
    }) =>
      createElement(
        "button",
        {
          type: "button",
          onClick: () => props.onPageChange(props.currentPage + 1),
        },
        `Page ${props.currentPage} of ${props.totalPages}`,
      ),
    ResponseModel,
    useRouter: vi.fn(),
    useSession: vi.fn(),
  };
});
