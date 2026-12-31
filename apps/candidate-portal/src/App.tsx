import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from "react-router-dom";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { RequireAuth } from "@/components/layout/RequireAuth";
import { TenantLayout } from "@/components/layout/TenantContext";
import { PageLoader } from "@/components/ui/feedback";
import { AdminDashboard } from "@/pages/admin/AdminDashboard";
import { AdminResetPasswordPage } from "@/pages/admin/AdminResetPasswordPage";
import { SuperAdminPage } from "@/pages/admin/SuperAdminPage";
import { ApplicationsListPage } from "@/pages/applications/ApplicationsListPage";
import { OverviewPage } from "@/pages/applications/OverviewPage";
import { ApplyEntry } from "@/pages/apply/ApplyEntry";
import { ApplyLayout } from "@/pages/apply/ApplyLayout";
import { DetailsStep } from "@/pages/apply/DetailsStep";
import { QuestionsStep } from "@/pages/apply/QuestionsStep";
import { ResumeStep } from "@/pages/apply/ResumeStep";
import { ReviewStep } from "@/pages/apply/ReviewStep";
import { SubmittedPage } from "@/pages/apply/SubmittedPage";
import { AssessmentPage } from "@/pages/assessment/AssessmentPage";
import { AssessmentsPage } from "@/pages/assessment/AssessmentsPage";
import { AuthErrorPage } from "@/pages/auth/AuthErrorPage";
import { LinkAccountPage } from "@/pages/auth/LinkAccountPage";
import { SignInPage } from "@/pages/auth/SignInPage";
import { ChooseAccessPage } from "@/pages/auth/ChooseAccessPage";
import { CandidateResetPasswordPage } from "@/pages/auth/CandidateResetPasswordPage";
import { VerifyEmailPage } from "@/pages/auth/VerifyEmailPage";
import { InterviewPage } from "@/pages/interviews/InterviewPage";
import { InterviewsPage } from "@/pages/interviews/InterviewsPage";
import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { OfferPage } from "@/pages/offer/OfferPage";
import { OnboardingPage } from "@/pages/onboarding/OnboardingPage";
import { ProfilePage } from "@/pages/profile/ProfilePage";
import { LandingPage } from "@/pages/LandingPage";
import { LegalPage } from "@/pages/LegalPage";
import { NotFoundPage } from "@/pages/RootPages";

// The video room pulls in LiveKit; load it only when someone joins.
const JoinPage = lazy(() => import("@/pages/interviews/JoinPage").then((m) => ({ default: m.JoinPage })));
const AdminInterviewRoomPage = lazy(() =>
  import("@/pages/admin/AdminInterviewRoomPage").then((m) => ({ default: m.AdminInterviewRoomPage }))
);

function RedirectLegacyTenantAdmin() {
  const location = useLocation();
  // Company-specific admin URLs (e.g. /netopsys-ai/admin) -> common /admin URL.
  if (location.pathname.endsWith("/admin/reset-password")) {
    return <Navigate to={`/admin/reset-password${location.search}${location.hash}`} replace />;
  }
  return <Navigate to={`/admin${location.search}${location.hash}`} replace />;
}

const router = createBrowserRouter([
  { path: "/", element: <LandingPage /> },
  { path: "/about", element: <LandingPage /> },
  { path: "/features", element: <LandingPage /> },
  { path: "/how", element: <LandingPage /> },
  { path: "/why", element: <LandingPage /> },
  { path: "/contact", element: <LandingPage /> },
  { path: "/privacy-policy", element: <LegalPage doc="privacy" /> },
  { path: "/terms-and-conditions", element: <LegalPage doc="terms" /> },
  { path: "/terms-of-service", element: <LegalPage doc="service" /> },
  { path: "/signin", element: <SignInPage /> },
  { path: "/choose-access", element: <ChooseAccessPage /> },
  { path: "/register", element: <Navigate to="/signin?mode=register" replace /> },
  { path: "/reset-password", element: <CandidateResetPasswordPage /> },
  { path: "/apply/:jobRef", element: <ApplyEntry /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/applications/:appId/apply",
        element: <ApplyLayout />,
        children: [
          { index: true, element: <Navigate to="details" replace /> },
          { path: "details", element: <DetailsStep /> },
          { path: "resume", element: <ResumeStep /> },
          { path: "questions", element: <QuestionsStep /> },
          { path: "review", element: <ReviewStep /> },
        ],
      },
      { path: "/applications/:appId/submitted", element: <SubmittedPage /> },
      {
        element: <PortalLayout />,
        children: [
          { path: "/applications", element: <ApplicationsListPage /> },
          { path: "/applications/:appId", element: <OverviewPage /> },
          { path: "/applications/:appId/screening", element: <Navigate to="../" replace /> },
          { path: "/applications/:appId/assessments", element: <AssessmentsPage /> },
          { path: "/applications/:appId/assessments/:inviteId", element: <AssessmentPage /> },
          { path: "/applications/:appId/assessment/:inviteId", element: <AssessmentPage /> },
          { path: "/applications/:appId/interviews", element: <InterviewsPage /> },
          { path: "/applications/:appId/interviews/:roundId", element: <InterviewPage /> },
          { path: "/applications/:appId/interviews/:roundId/join", element: <JoinPage /> },
          { path: "/applications/:appId/offer", element: <OfferPage /> },
          { path: "/applications/:appId/onboarding", element: <OnboardingPage /> },
          { path: "/notifications", element: <NotificationsPage /> },
          { path: "/profile", element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: "/admin/login", element: <Navigate to="/admin" replace /> },
  { path: "/admin/reset-password", element: <AdminResetPasswordPage /> },
  {
    path: "/admin/interview-room",
    element: (
      <Suspense fallback={<PageLoader />}>
        <AdminInterviewRoomPage />
      </Suspense>
    ),
  },
  { path: "/super-admin", element: <SuperAdminPage /> },
  { path: "/admin", element: <AdminDashboard /> },
  { path: "/admin/*", element: <Navigate to="/admin" replace /> },
  { path: "/dashboard", element: <Navigate to="/admin" replace /> },
  { path: "/auth/error", element: <AuthErrorPage /> },
  { path: "/auth/link/:intentId", element: <LinkAccountPage /> },
  { path: "/auth/verify-email/:intentId", element: <VerifyEmailPage /> },
  {
    path: "/:tenant",
    element: <TenantLayout />,
    children: [
      { index: true, element: <Navigate to="applications" replace /> },
      { path: "careers", element: <Navigate to="../applications" replace /> },
      // Remove dependency on company-specific admin URLs.
      { path: "admin/login", element: <RedirectLegacyTenantAdmin /> },
      { path: "admin/reset-password", element: <RedirectLegacyTenantAdmin /> },
      { path: "admin/*", element: <RedirectLegacyTenantAdmin /> },
      { path: "admin", element: <RedirectLegacyTenantAdmin /> },
      { path: "dashboard/*", element: <RedirectLegacyTenantAdmin /> },
      { path: "dashboard", element: <RedirectLegacyTenantAdmin /> },
      { path: "apply/:jobRef", element: <ApplyEntry /> },
      { path: "assessment/:inviteId", element: <AssessmentPage /> },
      { path: "assessments/:inviteId", element: <AssessmentPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            path: "applications/:appId/apply",
            element: <ApplyLayout />,
            children: [
              { index: true, element: <Navigate to="details" replace /> },
              { path: "details", element: <DetailsStep /> },
              { path: "resume", element: <ResumeStep /> },
              { path: "questions", element: <QuestionsStep /> },
              { path: "review", element: <ReviewStep /> },
            ],
          },
          { path: "applications/:appId/submitted", element: <SubmittedPage /> },
          {
            element: <PortalLayout />,
            children: [
              { path: "applications", element: <ApplicationsListPage /> },
              { path: "applications/:appId", element: <OverviewPage /> },
              { path: "applications/:appId/screening", element: <Navigate to="../" replace /> },
              { path: "assessment/:inviteId", element: <AssessmentPage /> },
              { path: "assessments/:inviteId", element: <AssessmentPage /> },
              { path: "applications/:appId/assessments", element: <AssessmentsPage /> },
              { path: "applications/:appId/assessments/:inviteId", element: <AssessmentPage /> },
              { path: "applications/:appId/assessment/:inviteId", element: <AssessmentPage /> },
              // Pages that need an application id: without one, send the candidate to their list.
              { path: "interviews/*", element: <Navigate to="../applications" replace /> },
              { path: "interviews", element: <Navigate to="../applications" replace /> },
              { path: "applications/:appId/interviews", element: <InterviewsPage /> },
              { path: "applications/:appId/interviews/:roundId", element: <InterviewPage /> },
              {
                path: "applications/:appId/interviews/:roundId/join",
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <JoinPage />
                  </Suspense>
                ),
              },
              { path: "offer", element: <Navigate to="../applications" replace /> },
              { path: "onboarding", element: <Navigate to="../applications" replace /> },
              { path: "applications/:appId/offer", element: <OfferPage /> },
              { path: "applications/:appId/onboarding", element: <OnboardingPage /> },
              { path: "notifications", element: <NotificationsPage /> },
              { path: "profile", element: <ProfilePage /> },
              { path: "*", element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}
