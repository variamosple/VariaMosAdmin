import {
  AuthWrapper,
  NotAuthorized,
  ProtectedRoute,
} from "@variamosple/variamos-components";
import { type ComponentType, type FC, lazy, Suspense } from "react";
import { Spinner } from "react-bootstrap";
import {
  Navigate,
  Outlet,
  type RouteObject,
  useLocation,
} from "react-router-dom";
import {
  DefaultCountry,
  LoginPage,
  MfaInvitationBanner,
} from "@/features/auth";
import { LeaveGuard } from "@/shared/components/LeaveGuard";
import { NotFound } from "@/shared/components/NotFound";
import { PageErrorBoundary } from "@/shared/components/PageErrorBoundary";
import { SecurityWrapper } from "@/shared/components/SecurityWrapper";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { MainLayout } from "@/shared/layouts/MainLayout";
import { SignInLayout } from "@/shared/layouts/SignInLayout";

// Each page behind the sign-in and secondary auth flows loads on its first
// visit, in its own chunk, so the sign-in screen only downloads what it needs.
const lazyPage = <M,>(
  load: () => Promise<M>,
  pick: (module: M) => ComponentType,
) => lazy(() => load().then((module) => ({ default: pick(module) })));

const ForgotPasswordPage = lazyPage(
  () => import("@/features/auth/pages/ForgotPasswordPage"),
  (m) => m.ForgotPasswordPage,
);
const MyAccountPage = lazyPage(
  () => import("@/features/auth/pages/MyAccountPage"),
  (m) => m.MyAccountPage,
);
const ResetPasswordPage = lazyPage(
  () => import("@/features/auth/pages/ResetPasswordPage"),
  (m) => m.ResetPasswordPage,
);
const SignUpPage = lazyPage(
  () => import("@/features/auth/pages/SignUpPage"),
  (m) => m.SignUpPage,
);

const JournalPage = lazyPage(
  () => import("@/features/activity-journal"),
  (m) => m.JournalPage,
);
const BugListPage = lazyPage(
  () => import("@/features/bug-tracker"),
  (m) => m.BugListPage,
);
const ConfigurationListPage = lazyPage(
  () => import("@/features/global-configuration"),
  (m) => m.ConfigurationListPage,
);
const HomePage = lazyPage(
  () => import("@/features/home"),
  (m) => m.HomePage,
);
const LanguageListPage = lazyPage(
  () => import("@/features/language-management"),
  (m) => m.LanguageListPage,
);
const MetricsPage = lazyPage(
  () => import("@/features/metrics-dashboard"),
  (m) => m.MetricsPage,
);
const MicroServiceListPage = lazyPage(
  () => import("@/features/microservices"),
  (m) => m.MicroServiceListPage,
);
const ModelListPage = lazyPage(
  () => import("@/features/model-management"),
  (m) => m.ModelListPage,
);
const NotificationsAdminPage = lazyPage(
  () => import("@/features/notifications-admin"),
  (m) => m.NotificationsAdminPage,
);
const PermissionListPage = lazyPage(
  () => import("@/features/permission-management"),
  (m) => m.PermissionListPage,
);
const ProjectListPage = lazyPage(
  () => import("@/features/project-management"),
  (m) => m.ProjectListPage,
);
const RoleListPage = lazyPage(
  () => import("@/features/role-management"),
  (m) => m.RoleListPage,
);
const RoleDetailsPage = lazyPage(
  () => import("@/features/role-management"),
  (m) => m.RoleDetailsPage,
);
const UserListPage = lazyPage(
  () => import("@/features/user-management"),
  (m) => m.UserListPage,
);
const UserDetailsPage = lazyPage(
  () => import("@/features/user-management"),
  (m) => m.UserDetailsPage,
);

const PageLoading = () => (
  <div className="d-flex justify-content-center py-5">
    <Spinner animation="border" variant="primary" role="status">
      <span className="visually-hidden">Loading...</span>
    </Spinner>
  </div>
);

// The page under the menu: an error while it renders leaves the menu in
// place, and going to another page, or changing the search of this one,
// clears it (ADM-N43, ADM-N53). Leaving a page that holds input asks first.
const PageOutlet: FC = () => {
  const { pathname, search } = useLocation();
  return (
    <>
      <LeaveGuard />
      <PageErrorBoundary resetKey={`${pathname}${search}`}>
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </PageErrorBoundary>
    </>
  );
};

const NOT_AUTHORIZED_PATH = "/403";

export const ROUTES: RouteObject[] = [
  {
    path: "/",
    element: (
      <SecurityWrapper>
        <AuthWrapper redirectPath={AppConfig.LOGIN_URL}>
          <MainLayout>
            <MfaInvitationBanner />
            <DefaultCountry />
            <PageOutlet />
          </MainLayout>
        </AuthWrapper>
      </SecurityWrapper>
    ),
    children: [
      {
        path: "",
        index: true,
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={[]}
          >
            <HomePage />
          </ProtectedRoute>
        ),
      },
      {
        path: "my-account",
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={[]}
          >
            <MyAccountPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "users",
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={["users::query"]}
          >
            <Outlet />
          </ProtectedRoute>
        ),
        children: [
          {
            index: true,
            element: <UserListPage />,
          },
          {
            path: ":userId",
            children: [
              {
                index: true,
                element: (
                  <ProtectedRoute
                    notAuthorizedPath={NOT_AUTHORIZED_PATH}
                    allowedPermissions={["users::query"]}
                  >
                    {/* Read with users::query, as the server serves it;
                        its actions follow their own rights (FEB-04) */}
                    <UserDetailsPage />
                  </ProtectedRoute>
                ),
              },
            ],
          },
        ],
      },
      {
        path: "roles",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["roles::query"]}
              >
                <RoleListPage />
              </ProtectedRoute>
            ),
          },
          {
            path: ":roleId",
            children: [
              {
                index: true,
                element: (
                  <ProtectedRoute
                    notAuthorizedPath={NOT_AUTHORIZED_PATH}
                    allowedPermissions={["roles::query"]}
                  >
                    {/* Read with roles::query, as the server serves it;
                        its actions follow roles::update (FEB-04) */}
                    <RoleDetailsPage />
                  </ProtectedRoute>
                ),
              },
            ],
          },
        ],
      },
      {
        path: "permissions",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["permissions::query"]}
              >
                <PermissionListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "languages",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["admin::languages::query"]}
              >
                <LanguageListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "projects",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["admin::projects::query"]}
              >
                <ProjectListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "models",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["admin::models::query"]}
              >
                <ModelListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "metrics",

        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["metrics::query"]}
              >
                <MetricsPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "monitoring",

        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["micro-services::query"]}
              >
                <MicroServiceListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "bugs",
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={["bugs::query"]}
          >
            <Outlet />
          </ProtectedRoute>
        ),
        children: [
          {
            index: true,
            element: <BugListPage />,
          },
        ],
      },
      {
        path: "configurations",
        children: [
          {
            index: true,
            element: (
              <ProtectedRoute
                notAuthorizedPath={NOT_AUTHORIZED_PATH}
                allowedPermissions={["configurations::query"]}
              >
                <ConfigurationListPage />
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: "journal",
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={["activity-logs::query"]}
          >
            <JournalPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "admin/notifications",
        element: (
          <ProtectedRoute
            notAuthorizedPath={NOT_AUTHORIZED_PATH}
            allowedPermissions={["admin::notifications::dispatch"]}
          >
            <NotificationsAdminPage />
          </ProtectedRoute>
        ),
      },
    ],
  },
  {
    path: "/login",
    element: (
      <SignInLayout>
        <LoginPage />
      </SignInLayout>
    ),
  },
  {
    path: "/forgot-password",
    element: (
      <SignInLayout>
        <Suspense fallback={<PageLoading />}>
          <ForgotPasswordPage />
        </Suspense>
      </SignInLayout>
    ),
  },
  {
    path: "/reset-password",
    element: (
      <SignInLayout>
        <Suspense fallback={<PageLoading />}>
          <ResetPasswordPage />
        </Suspense>
      </SignInLayout>
    ),
  },

  {
    path: "/sign-up",
    element: (
      <SignInLayout>
        <Suspense fallback={<PageLoading />}>
          <SignUpPage />
        </Suspense>
      </SignInLayout>
    ),
  },
  {
    path: "/403",
    element: (
      <MainLayout>
        <NotAuthorized homePath="/" />
      </MainLayout>
    ),
  },
  // Former address of the application, kept for old links and bookmarks
  {
    path: "/variamos_admin",
    element: <Navigate to="/" replace />,
  },
  {
    path: "*",
    element: (
      <MainLayout>
        <NotFound />
      </MainLayout>
    ),
  },
];
