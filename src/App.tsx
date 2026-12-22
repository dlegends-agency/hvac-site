import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthLinkErrorHandler } from "@/components/AuthLinkErrorHandler";
import { PageViewTracker } from "@/components/PageViewTracker";
import { CookieBanner } from "@/components/CookieBanner";
import { ScrollManager } from "@/components/ScrollManager";
import { RevealManager } from "@/components/RevealManager";
import HomePage from "@/pages/HomePage";
import AboutPage from "@/pages/AboutPage";
import BlogIndexPage from "@/pages/BlogIndexPage";
import BlogPostPage from "@/pages/BlogPostPage";
import NotFoundPage from "@/pages/NotFoundPage";
import DirectoryPage from "@/pages/DirectoryPage";
import ListingPage from "@/pages/ListingPage";
import AddBusinessPage from "@/pages/AddBusinessPage";
import LocationPage from "@/pages/LocationPage";
import ContactPage from "@/pages/ContactPage";
import PrivacyPage from "@/pages/PrivacyPage";
import TermsPage from "@/pages/TermsPage";
import ServicePage from "@/pages/ServicePage";
import ServicesIndexPage from "@/pages/ServicesIndexPage";
import PricingPage from "@/pages/PricingPage";
import { locations } from "@/config/locations";
import { servicePages } from "@/config/serviceContent";

// The admin area is split into its own chunk so public visitors never download it.
const AdminLoginPage = lazy(() => import("@/pages/AdminLoginPage"));
const CampaignAdmin = lazy(() => import("@/components/admin/CampaignAdmin").then((m) => ({ default: m.CampaignAdmin })));
const UnsubscribePage = lazy(() => import("@/pages/UnsubscribePage"));
const TeamAdmin = lazy(() => import("@/components/admin/TeamAdmin").then((m) => ({ default: m.TeamAdmin })));
const PanelLayout = lazy(() => import("@/components/admin/PanelLayout"));
const OverviewDashboard = lazy(() => import("@/components/admin/OverviewDashboard").then((m) => ({ default: m.OverviewDashboard })));
const LeadsList = lazy(() => import("@/components/admin/LeadsList").then((m) => ({ default: m.LeadsList })));
const LeadDetail = lazy(() => import("@/components/admin/LeadDetail").then((m) => ({ default: m.LeadDetail })));
const PostsList = lazy(() => import("@/components/admin/PostsList").then((m) => ({ default: m.PostsList })));
const PostEditor = lazy(() => import("@/components/admin/PostEditor").then((m) => ({ default: m.PostEditor })));
const ListingsAdmin = lazy(() => import("@/components/admin/ListingsAdmin").then((m) => ({ default: m.ListingsAdmin })));
const DiscoveryAdmin = lazy(() => import("@/components/admin/DiscoveryAdmin").then((m) => ({ default: m.DiscoveryAdmin })));
const ListingEditor = lazy(() => import("@/components/admin/ListingEditor").then((m) => ({ default: m.ListingEditor })));
const MessagesAdmin = lazy(() => import("@/components/admin/MessagesAdmin").then((m) => ({ default: m.MessagesAdmin })));
const SeoAudit = lazy(() => import("@/components/admin/SeoAudit").then((m) => ({ default: m.SeoAudit })));
// The contractor dashboard is its own chunk too.
const ContractorLoginPage = lazy(() => import("@/components/contractor/ContractorLoginPage"));
const CustomerLoginPage = lazy(() => import("@/components/account/CustomerLoginPage"));
const AccountLayout = lazy(() => import("@/components/account/AccountLayout"));
const AccountPage = lazy(() => import("@/components/account/AccountPage"));
const AccountMessages = lazy(() => import("@/components/account/AccountMessages"));
const AccountSettings = lazy(() => import("@/components/account/AccountSettings"));
const ContractorMessages = lazy(() => import("@/components/contractor/ContractorMessages"));
const ContractorLayout = lazy(() => import("@/components/contractor/ContractorLayout"));
const ContractorHome = lazy(() => import("@/components/contractor/ContractorHome"));
const ContractorLeadHub = lazy(() => import("@/components/contractor/ContractorLeadHub"));
const ContractorMyLeads = lazy(() => import("@/components/contractor/ContractorMyLeads"));
const ContractorProjects = lazy(() => import("@/components/contractor/ContractorProjects"));
const ContractorProjectDetail = lazy(() => import("@/components/contractor/ContractorProjectDetail"));
const ContractorBidDetail = lazy(() => import("@/components/contractor/ContractorBidDetail"));
const ContractorBidPreparation = lazy(() => import("@/components/contractor/ContractorBidPreparation"));
const ContractorAnalytics = lazy(() => import("@/components/contractor/ContractorAnalytics"));
const ContractorBusiness = lazy(() => import("@/components/contractor/ContractorBusiness"));
const ContractorBilling = lazy(() => import("@/components/contractor/ContractorBilling"));
const ContractorAccount = lazy(() => import("@/components/contractor/ContractorAccount"));
const ContractorReviews = lazy(() => import("@/components/contractor/ContractorReviews"));
const ContractorCustomers = lazy(() => import("@/components/contractor/ContractorCustomers"));
const ClaimsAdmin = lazy(() => import("@/components/admin/ClaimsAdmin").then((m) => ({ default: m.ClaimsAdmin })));
const OpportunityMatches = lazy(() => import("@/components/admin/OpportunityMatches").then((m) => ({ default: m.OpportunityMatches })));
const VendorsAdmin = lazy(() => import("@/components/admin/VendorsAdmin").then((m) => ({ default: m.VendorsAdmin })));
const RecommendationsAdmin = lazy(() => import("@/components/admin/RecommendationsAdmin").then((m) => ({ default: m.RecommendationsAdmin })));
const FlowLogs = lazy(() => import("@/components/admin/FlowLogs").then((m) => ({ default: m.FlowLogs })));
const PermitsAdmin = lazy(() => import("@/components/admin/PermitsAdmin").then((m) => ({ default: m.PermitsAdmin })));
const AdminAccount = lazy(() => import("@/components/admin/AdminAccount").then((m) => ({ default: m.AdminAccount })));
const ScheduleAdmin = lazy(() => import("@/components/admin/ScheduleAdmin").then((m) => ({ default: m.ScheduleAdmin })));
const BidsAdmin = lazy(() => import("@/components/admin/BidsAdmin").then((m) => ({ default: m.BidsAdmin })));

const AnalyticsReport = lazy(() => import("@/components/admin/AnalyticsReport").then((m) => ({ default: m.AnalyticsReport })));

export default function App() {
  return (
    <>
      <ScrollManager />
      <RevealManager />
      <PageViewTracker />
      <AuthLinkErrorHandler />
      <CookieBanner />
      <Suspense fallback={<p className="p-8 text-slate-600">Loading…</p>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/find-a-contractor" element={<Navigate to="/" replace />} />
          <Route path="/home-map" element={<Navigate to="/" replace />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/blog" element={<BlogIndexPage />} />
          <Route path="/blog/:slug" element={<BlogPostPage />} />
          {locations.map((l) => <Route key={l.slug} path={l.path} element={<LocationPage slug={l.slug} />} />)}
          <Route path="/services" element={<ServicesIndexPage />} />
          {servicePages.map((p) => <Route key={p.slug} path={`/services/${p.slug}`} element={<ServicePage slug={p.slug} />} />)}
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy-policy" element={<PrivacyPage />} />
          <Route path="/terms-of-use" element={<TermsPage />} />
          <Route path="/directory" element={<DirectoryPage />} />
          <Route path="/directory/add" element={<AddBusinessPage />} />
          <Route path="/directory/:slug" element={<ListingPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/contractor/login" element={<ContractorLoginPage />} />
          <Route path="/account/login" element={<CustomerLoginPage />} />
          <Route path="/account" element={<AccountLayout />}>
            <Route index element={<AccountPage />} />
            <Route path="messages" element={<AccountMessages />} />
            <Route path="settings" element={<AccountSettings />} />
          </Route>
          <Route path="/contractor" element={<ContractorLayout />}>
            <Route index element={<ContractorHome />} />
            <Route path="leads" element={<ContractorLeadHub />} />
            <Route path="my-leads" element={<ContractorMyLeads />} />
            <Route path="projects" element={<ContractorProjects />} />
            <Route path="projects/:id" element={<ContractorProjectDetail />} />
            <Route path="bid-preparation" element={<ContractorBidPreparation />} />
            <Route path="bid-preparation/:id" element={<ContractorBidDetail />} />
            <Route path="analytics" element={<ContractorAnalytics />} />
            <Route path="messages" element={<ContractorMessages />} />
            <Route path="opportunities" element={<Navigate to="/contractor/leads" replace />} />
            <Route path="business" element={<ContractorBusiness />} />
            <Route path="reviews" element={<ContractorReviews />} />
            <Route path="customers" element={<ContractorCustomers />} />
            <Route path="recommendations" element={<Navigate to="/contractor/reviews" replace />} />
            <Route path="profile" element={<Navigate to="/contractor/business" replace />} />
            <Route path="billing" element={<ContractorBilling />} />
            <Route path="account" element={<ContractorAccount />} />
          </Route>
          <Route path="/unsubscribe" element={<UnsubscribePage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<PanelLayout />}>
            <Route index element={<OverviewDashboard />} />
            <Route path="campaigns" element={<CampaignAdmin />} />
            <Route path="team" element={<TeamAdmin />} />
            <Route path="leads" element={<LeadsList />} />
            <Route path="leads/:id" element={<LeadDetail />} />
            <Route path="blog" element={<PostsList />} />
            <Route path="blog/new" element={<PostEditor />} />
            <Route path="blog/:id" element={<PostEditor />} />
            <Route path="listings" element={<ListingsAdmin />} />
            <Route path="listings/discover" element={<DiscoveryAdmin />} />
            <Route path="listings/vendors" element={<VendorsAdmin />} />
            <Route path="listings/opportunities" element={<OpportunityMatches />} />
            <Route path="listings/claims" element={<ClaimsAdmin />} />
            <Route path="listings/recommendations" element={<RecommendationsAdmin />} />
            <Route path="listings/new" element={<ListingEditor />} />
            <Route path="listings/:id" element={<ListingEditor />} />
            <Route path="messages" element={<MessagesAdmin />} />
            <Route path="logs" element={<FlowLogs />} />
            <Route path="permits" element={<PermitsAdmin />} />
            <Route path="bids" element={<BidsAdmin />} />
            <Route path="schedule" element={<ScheduleAdmin />} />
            <Route path="seo-audit" element={<SeoAudit />} />
            <Route path="account" element={<AdminAccount />} />
            <Route path="analytics" element={<AnalyticsReport />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
