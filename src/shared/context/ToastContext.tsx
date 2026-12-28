import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { Toast, ToastContainer } from "react-bootstrap";

export type ToastType = {
  id: string;
  title: string;
  message: string;
  variant?:
    | "primary"
    | "secondary"
    | "success"
    | "danger"
    | "warning"
    | "info"
    | "light"
    | "dark";
  delay?: number;
};

interface ToastContextType {
  pushToast: (toast: Omit<ToastType, "id">) => string;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};

// The most toasts shown at once: errors stay until closed, so without a
// bound they would pile up over the page (FRS-19)
const MAX_TOASTS = 5;

// crypto.randomUUID exists only in a secure context: a kit served over HTTP
// under another name than localhost would break every toast (FRS-19)
let lastToastId = 0;
const nextToastId = () => {
  lastToastId += 1;
  return `toast-${lastToastId}`;
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<ToastType[]>([]);

  const pushToast = useCallback((toast: Omit<ToastType, "id">) => {
    const id = nextToastId();
    // The oldest goes first when the bound is reached
    setToasts((prev) => [
      ...prev.slice(-(MAX_TOASTS - 1)),
      { delay: 5000, variant: "light", ...toast, id },
    ]);

    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const contextValue = useMemo(
    () => ({ pushToast, removeToast }),
    [pushToast, removeToast],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      <ToastContainer
        position="bottom-end"
        className="p-3"
        containerPosition="fixed"
        style={{ zIndex: 1050 }}
      >
        {toasts.map(({ id, title, message, variant, delay }) => (
          <Toast
            key={id}
            bg={variant}
            onClose={() => removeToast(id)}
            delay={delay}
            // An error stays until it is closed: read at one's own pace (UX-22)
            autohide={variant !== "danger"}
          >
            <Toast.Header>
              <strong className="me-auto">{title}</strong>
            </Toast.Header>
            <Toast.Body>{message}</Toast.Body>
          </Toast>
        ))}
      </ToastContainer>
    </ToastContext.Provider>
  );
};
