import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { GenieChatProvider } from './lib/genieChat';
import { LoginPage, OnboardingPage, SignupPage } from './pages/AuthPages';
import { CartPage, ConfirmPage, RestaurantPage, SearchPage } from './pages/BrowsePages';
import { GeniePage } from './pages/GeniePage';
import { GroupOrderPage } from './pages/GroupOrderPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { OrderDetailPage, OrdersPage } from './pages/OrderPages';
import { ConnectPage, ProfilePage } from './pages/SettingsPages';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFF8F1] flex items-center justify-center text-sm text-[#75665F]">
        Loading Twiggy Genie...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RootRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFF8F1] flex items-center justify-center text-sm text-[#75665F]">
        Loading Twiggy Genie...
      </div>
    );
  }
  return user ? <HomePage /> : <LandingPage />;
}

export function App() {
  return (
    <AuthProvider>
      <GenieChatProvider>
        <BrowserRouter>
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
      </BrowserRouter>
      </GenieChatProvider>
    </AuthProvider>
  );
}
