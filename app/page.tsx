import { Suspense } from "react";
import NavBar from "@/components/NavBar";
import InfoSection from "@/components/HomePage/InfoSection";
import QuizPreview from "@/components/HomePage/QuizPreview";
import Benefits from "@/components/HomePage/Benefits";
import JoinHost from "@/components/HomePage/JoinHost";
import HowItWorks from "@/components/HomePage/HowItWorks";
import Features from "@/components/HomePage/Features";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <main className="site-shell">
      <Suspense fallback={<header className="topbar" />}>
        <NavBar />
      </Suspense>

      <section className="hero">
        <InfoSection />
        <QuizPreview />
      </section>

      <Benefits />
      <JoinHost />
      <HowItWorks />
      <Features />
      <Footer />
    </main>
  );
}