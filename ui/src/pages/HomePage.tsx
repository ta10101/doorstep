import { Footer } from "../components/footer";
import { Navigation } from "../components/navigation";
import { CtaSection } from "../components/home/cta-section";
import { FeaturesSection } from "../components/home/features-section";
import { HeroSection } from "../components/home/hero-section";
import { HowItWorksSection } from "../components/home/how-it-works-section";
import { PrivacySection } from "../components/home/privacy-section";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main className="flex-1">
        <HeroSection />
        <HowItWorksSection />
        <FeaturesSection />
        <PrivacySection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
