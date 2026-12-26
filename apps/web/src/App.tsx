import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { GenieChatProvider } from './lib/genieChat';
import { LoginPage, OnboardingPage, SignupPage } from './pages/AuthPages';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';

const GeniePage = lazy(() => import('./pages/GeniePage').then((m) => ({ default: m.GeniePage })));
const GroupOrderPage = lazy(() =>
  import('./pages/GroupOrderPage').then((m) => ({ default: m.GroupOrderPage })),
);
const SearchPage = lazy(() =>
  import('./pages/BrowsePages').then((m) => ({ default: m.SearchPage })),
);
const RestaurantPage = lazy(() =>
  import('./pages/BrowsePages').then((m) => ({ default: m.RestaurantPage })),
);
const CartPage = lazy(() => import('./pages/BrowsePages').then((m) => ({ default: m.CartPage })));
const ConfirmPage = lazy(() =>
  import('./pages/BrowsePages').then((m) => ({ default: m.ConfirmPage })),
);
const OrdersPage = lazy(() =>
  import('./pages/OrderPages').then((m) => ({ default: m.OrdersPage })),
);
const OrderDetailPage = lazy(() =>
  import('./pages/OrderPages').then((m) => ({ default: m.OrderDetailPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/SettingsPages').then((m) => ({ default: m.ProfilePage })),
);
const ConnectPage = lazy(() =>
  import('./pages/SettingsPages').then((m) => ({ default: m.ConnectPage })),
);

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return null;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RootRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return null;
  }
  return user ? <HomePage /> : <LandingPage />;
}

export function App() {
  return (
    <AuthProvider>
      <GenieChatProvider>
        <BrowserRouter>
        <Suspense fallback={<div className="min-h-screen bg-[#FFF8F1]" />}>
        <Routes>
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/onboarding"
            element={
              <Protected>
                <OnboardingPage />
              </Protected>
            }
          />
          <Route path="/" element={<RootRoute />} />
          <Route
            path="/genie"
            element={
              <Protected>
                <GeniePage />
              </Protected>
            }
          />
          <Route
            path="/search"
            element={
              <Protected>
                <SearchPage />
              </Protected>
            }
          />
          <Route
            path="/restaurants/:id"
            element={
              <Protected>
                <RestaurantPage />
              </Protected>
            }
          />
          <Route
            path="/cart"
            element={
              <Protected>
                <CartPage />
              </Protected>
            }
          />
          <Route
            path="/confirm"
            element={
              <Protected>
                <ConfirmPage />
              </Protected>
            }
          />
          <Route path="/group/:code" element={<GroupOrderPage />} />
          <Route
            path="/orders"
            element={
              <Protected>
                <OrdersPage />
              </Protected>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <Protected>
                <OrderDetailPage />
              </Protected>
            }
          />
          <Route
            path="/profile"
            element={
              <Protected>
                <ProfilePage />
              </Protected>
            }
          />
          <Route
            path="/connect"
            element={
              <Protected>
                <ConnectPage />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      </GenieChatProvider>
    </AuthProvider>
  );
}
