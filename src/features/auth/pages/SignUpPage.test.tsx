import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useRouter, useSession } from "@variamosple/variamos-components";
import { MemoryRouter } from "react-router-dom";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { SignUpPage } from "./SignUpPage";

// Mock Subcomponents
vi.mock("../components/SignUpForm", async () => ({
  SignUpForm: ({
    onSignUp,
  }: {
    onSignUp: (data: { email: string }) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-signup-form"
      onClick={() => onSignUp({ email: "test@example.com" })}
    >
      Submit SignUp
    </button>
  ),
}));

vi.mock("../components/GoogleLogin", async () => ({
  GoogleLogin: ({ text }: { text?: string }) => (
    <div data-testid="mock-google-login">Google Login: {text}</div>
  ),
}));

describe("SignUpPage Page Component", () => {
  const mockSignUp = vi.fn();
  const mockNavigate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useSession as import("vitest").Mock).mockReturnValue({
      signUp: mockSignUp,
      user: null,
      isLoading: false,
    });
    (useRouter as import("vitest").Mock).mockReturnValue({
      navigate: mockNavigate,
    });
  });

  // FRS-02: an account already signed in has nothing to sign up for
  it("sends an account already signed in to the home page", () => {
    (useSession as import("vitest").Mock).mockReturnValue({
      signUp: mockSignUp,
      user: { id: "u1", permissions: ["my-account::update"] },
      isLoading: false,
    });

    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
  });

  // FRS-02: a guest may come here to make an account
  it("lets a guest stay to sign up", () => {
    (useSession as import("vitest").Mock).mockReturnValue({
      signUp: mockSignUp,
      user: { id: "guest", permissions: ["projects::query"] },
      isLoading: false,
    });

    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("mock-signup-form")).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("renders SignUpPage components correctly", () => {
    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );
    expect(screen.getByAltText("Variamos logo")).toBeInTheDocument();
    expect(screen.getByTestId("mock-signup-form")).toBeInTheDocument();
    expect(screen.getByTestId("mock-google-login")).toHaveTextContent(
      "signup_with",
    );
    expect(screen.getByText("Sign in")).toBeInTheDocument();
  });

  it("answers a sign up with a text that also fits a taken address", async () => {
    mockSignUp.mockResolvedValueOnce({
      errorCode: null,
      message: "You have successfully signed up!",
    });
    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId("mock-signup-form"));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith({ email: "test@example.com" });
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "If this email address was not registered yet, your account is ready.",
    );
    expect(alert).not.toHaveTextContent("successfully signed up");
    expect(
      screen.getByRole("link", { name: "Reset your password" }),
    ).toHaveAttribute("href", "/forgot-password");
  });

  it("handles failed sign up and displays error message", async () => {
    mockSignUp.mockResolvedValueOnce({
      errorCode: 400,
      message: "Email already exists",
    });
    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId("mock-signup-form"));

    await waitFor(() => {
      expect(screen.getByText("Email already exists")).toBeInTheDocument();
    });

    // Close error alert
    await user.click(screen.getByLabelText("Close alert"));
    expect(screen.queryByText("Email already exists")).not.toBeInTheDocument();
  });
});
