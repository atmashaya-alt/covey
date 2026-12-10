import { useEffect, useState, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import type { Session } from '@supabase/supabase-js';
import Login from './pages/Login';
import Activate from './pages/Activate';
import Layout from './components/Layout';

const Dashboard           = lazy(() => import('./pages/Dashboard'));
const CaseStatus            = lazy(() => import('./pages/CaseStatus'));
const Profile                 = lazy(() => import('./pages/Profile'));
const Family                   = lazy(() => import('./pages/Family'));
const Documents                = lazy(() => import('./pages/Documents'));
const Community                 = lazy(() => import('./pages/Community'));
const Claims                    = lazy(() => import('./pages/Claims'));
const Complaints                  = lazy(() => import('./pages/Complaints'));
const Inbox                        = lazy(() => import('./pages/Inbox'));
const Shield                        = lazy(() => import('./pages/Shield'));
const Consent                        = lazy(() => import('./pages/Consent'));
const SignatureRequests                = lazy(() => import('./pages/SignatureRequests'));
const WillsReferral                     = lazy(() => import('./pages/WillsReferral'));
const TaxReferral                       = lazy(() => import('./pages/TaxReferral'));
const Life                               = lazy(() => import('./pages/Life'));
const ShortTerm                           = lazy(() => import('./pages/ShortTerm'));
const GroupBenefits                        = lazy(() => import('./pages/GroupBenefits'));
const Health                                = lazy(() => import('./pages/Health'));
const Investment                             = lazy(() => import('./pages/Investment'));
const Savings                                 = lazy(() => import('./pages/Savings'));
const Wellness                                 = lazy(() => import('./pages/Wellness'));
const Priorities                               = lazy(() => import('./pages/Priorities'));
const RoaAck                                   = lazy(() => import('./pages/RoaAck'));
const Book                                      = lazy(() => import('./pages/Book'));
const ClientTools                                = lazy(() => import('./pages/ClientTools'));
const Acknowledgement                             = lazy(() => import('./pages/Acknowledgement'));
const CompetingQuote                               = lazy(() => import('./pages/CompetingQuote'));
const Disclosures                                   = lazy(() => import('./pages/Disclosures'));
const Rating                                         = lazy(() => import('./pages/Rating'));
const BrokerChange                                    = lazy(() => import('./pages/BrokerChange'));
const AdviserProfile                                   = lazy(() => import('./pages/AdviserProfile'));
const Rewards                                           = lazy(() => import('./pages/Rewards'));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-8 h-8 border-2 border-[#059669] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));

    // Accept session tokens passed via URL hash from the landing page sign-in
    const params = new URLSearchParams(window.location.hash.substring(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (accessToken && refreshToken) {
      supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        .catch(() => supabase.auth.getSession().then(({ data }) => setSession(data.session)))
        .finally(() => {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        });
    } else {
      supabase.auth.getSession().then(({ data }) => setSession(data.session));
    }

    return () => subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-2 border-[#059669] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {!session ? (
            <>
              <Route path="/login" element={<Login />} />
              <Route path="/activate" element={<Activate />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </>
          ) : (
            <Route element={<Layout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/status" element={<CaseStatus />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/family" element={<Family />} />
              <Route path="/documents" element={<Documents />} />
              <Route path="/community" element={<Community />} />
              <Route path="/claims" element={<Claims />} />
              <Route path="/complaints" element={<Complaints />} />
              <Route path="/inbox" element={<Inbox />} />
              <Route path="/shield" element={<Shield />} />
              <Route path="/consent" element={<Consent />} />
              <Route path="/sign" element={<SignatureRequests />} />
              <Route path="/wills" element={<WillsReferral />} />
              <Route path="/tax" element={<TaxReferral />} />
              <Route path="/life" element={<Life />} />
              <Route path="/short-term" element={<ShortTerm />} />
              <Route path="/group-benefits" element={<GroupBenefits />} />
              <Route path="/health" element={<Health />} />
              <Route path="/investment" element={<Investment />} />
              <Route path="/savings" element={<Savings />} />
              <Route path="/wellness" element={<Wellness />} />
              <Route path="/priorities" element={<Priorities />} />
              <Route path="/roa" element={<RoaAck />} />
              <Route path="/book" element={<Book />} />
              <Route path="/tools" element={<ClientTools />} />
              <Route path="/acknowledgement/:fnaId" element={<Acknowledgement />} />
              <Route path="/disclosures" element={<Disclosures />} />
              <Route path="/quote-review" element={<CompetingQuote />} />
              <Route path="/rate" element={<Rating />} />
              <Route path="/broker-change" element={<BrokerChange />} />
              <Route path="/adviser" element={<AdviserProfile />} />
              <Route path="/rewards" element={<Rewards />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          )}
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
