import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/sections/HeroSection";
import { LeadSection } from "@/components/sections/LeadSection";
import { ServiceGrid } from "@/components/sections/ServiceGrid";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { BenefitsSection } from "@/components/sections/BenefitsSection";
import { EmergencySituations } from "@/components/sections/EmergencySituations";
import { ServiceAreaSection } from "@/components/sections/ServiceAreaSection";
import { FAQAccordion } from "@/components/sections/FAQAccordion";
import { FinalCTA } from "@/components/sections/FinalCTA";
import { DirectoryPromo } from "@/components/sections/DirectoryPromo";
import { LocalContractors } from "@/components/sections/LocalContractors";
import { siteConfig } from "@/config/site";
import { faqs } from "@/config/faq";
import { faqLd, webPageLd } from "@/lib/schema";
import { usePageMeta } from "@/lib/use-page-meta";

const title = `About Us | ${siteConfig.brand.name}`;
const description = "Texas HVAC Network helps people with heating and cooling problems find independent local HVAC contractors. See how it works, the services covered and answers to common questions.";

export default function AboutPage() {
  usePageMeta({
    title,
    description,
    path: "/about",
    jsonLd: [webPageLd(title, description, "/about"), faqLd(faqs)],
  });
  return (
    <>
      <Header />
      <main>
        <HeroSection />
        <LocalContractors />
        <LeadSection />
        <ServiceGrid />
        <DirectoryPromo />
        <HowItWorks />
        <BenefitsSection />
        <EmergencySituations />
        <ServiceAreaSection />
        <FAQAccordion />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}
