import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./landing.css";

const assets = "/assets/lolaspeak/";

const features = [
  { title: "Personal AI tutor", image: "PersonalAiTutor.webp" },
  { title: "Speak & get real-time feedback", image: "Speakget.webp" },
  { title: "Expand your vocabulary", image: "Expand.webp" },
  { title: "Improve your pronunciation", image: "Improve.webp" },
  { title: "Master grammar", image: "Master.webp" },
  { title: "Become a confident speaker", image: "Bcome.webp" },
];

const steps = [
  { title: "AI-powered speaking practice", image: "AISpeakingPractice.webp" },
  { title: "Get feedback & improve", image: "GetFeedback.webp" },
  { title: "Learn new words", image: "LearnWords.webp" },
  { title: "Improve your pronunciation", image: "ImprovePronunciation.webp" },
  { title: "Progress & grow", image: "ProgressGrow.webp" },
  { title: "Exercise your brain", image: "ExerciseBrain.webp" },
];

const reviews = [
  { name: "Antonina", image: "antonina.webp", quote: "A welcoming way to practice conversations for everyday life." },
  { name: "Ekaterina", image: "ekaterina.webp", quote: "Flexible speaking practice that fits into my own schedule." },
  { name: "Lubov", image: "lubov.webp", quote: "A gentle, encouraging way to become more comfortable speaking." },
  { name: "Elena", image: "elena.webp", quote: "A helpful way to keep practicing when a conversation partner isn't nearby." },
  { name: "Maria", image: "maria.webp", quote: "Interactive lessons make learning feel lively and personal." },
];

export default function LandingPage() {
  const [showCookieNotice, setShowCookieNotice] = useState(false);

  useEffect(() => {
    setShowCookieNotice(localStorage.getItem("lola-cookie-choice") === null);
  }, []);

  function chooseCookie(value: "accepted" | "rejected") {
    localStorage.setItem("lola-cookie-choice", value);
    setShowCookieNotice(false);
  }

  return (
    <div className="landing-page">
      <header className="landing-header">
        <Link className="landing-brand" to="/" aria-label="Lola Speak home">
          <img src={`${assets}logo-icon.webp`} alt="" />
          <span>Lola Speak</span>
        </Link>
        <nav className="landing-actions" aria-label="Account">
          <Link className="landing-login" to="/login">Log In</Link>
          <Link className="landing-signup" to="/register">Sign Up</Link>
        </nav>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <h1>Learn to speak<br />English with<br /><span>confidence</span></h1>
            <p>Improve faster with personalized learning</p>
            <Link className="landing-cta" to="/start">Test Your English (Quiz)</Link>
          </div>
          <div className="landing-hero-art">
            <img src={`${assets}newCover.webp`} alt="An AI speaking partner greeting a learner" />
          </div>
          <div className="landing-metrics" aria-label="Lola Speak ratings">
            {["2million.webp", "125000.webp", "48AverageRating.webp"].map((image) => (
              <img key={image} src={`${assets}${image}`} alt={image === "2million.webp" ? "2+ million users" : image === "125000.webp" ? "125,000+ ratings" : "4.8 average rating"} />
            ))}
          </div>
        </section>

        <section className="landing-section landing-benefits" id="what-you-get">
          <h2>What you get</h2>
          <div className="landing-benefit-grid">
            {features.map((feature) => (
              <article className="landing-benefit" key={feature.title}>
                <img src={`${assets}${feature.image}`} alt="" loading="lazy" />
                <h3>{feature.title}</h3>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-how" id="how-it-works">
          <h2>How it works</h2>
          <div className="landing-steps-grid">
            {steps.map((step, index) => (
              <article className="landing-step" key={step.title}>
                <img src={`${assets}${step.image}`} alt="" loading="lazy" />
                <h3><span>{String(index + 1).padStart(2, "0")}</span>{step.title}</h3>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-reviews">
          <p className="landing-eyebrow">Learners love Lola Speak</p>
          <h2><span className="landing-reviews-highlight">125K+</span> 5-star ratings</h2>
          <div className="landing-reviews-marquee" aria-label="Learner reviews">
            <div className="landing-review-track">
              {[0, 1].map((copy) => (
                <div className="landing-review-group" key={copy} aria-hidden={copy === 1}>
                  {reviews.map((review) => (
                    <article className="landing-review" key={review.name}>
                      <p>“{review.quote}”</p>
                      <div className="landing-review-author">
                        <img src={`${assets}${review.image}`} alt="" loading="lazy" />
                        <div><strong>{review.name}</strong><span aria-label="5 out of 5 stars">★★★★★</span></div>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-section landing-download" id="try-now">
          <h2>Try now</h2>
          <div className="landing-store-links">
            <a href="https://apps.apple.com/app/apple-store/id1604386676?pt=123982256&amp;ct=WebsiteHome&amp;mt=8" target="_blank" rel="noreferrer">
              <img src={`${assets}DownloadAppStore.svg`} alt="Download on the App Store" />
            </a>
            <a href="https://play.google.com/store/apps/details?id=com.lolaspeak.lolaspeak&amp;hl=en" target="_blank" rel="noreferrer">
              <img src={`${assets}DownloadGooglePlay.svg`} alt="Get it on Google Play" />
            </a>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-socials">
          <a href="https://www.instagram.com/lola_speak/" aria-label="Instagram"><img src={`${assets}Instagramicon.svg`} alt="" /></a>
          <a href="https://www.tiktok.com/@lolaspeak_app" aria-label="TikTok"><img src={`${assets}tiktok.svg`} alt="" /></a>
          <a href="https://www.youtube.com/@LolaSpeak" aria-label="YouTube"><img src={`${assets}Youtubeicon.svg`} alt="" /></a>
        </div>
        <nav aria-label="Footer">
          <a href="mailto:help@lolaspeak.com">Email</a>
          <a href="https://lolaspeak.com/privacy">Privacy</a>
          <a href="https://lolaspeak.com/terms">Terms</a>
          <Link to="/login">Log In</Link>
        </nav>
        <p>© 2026 Lola Speak. All rights reserved.</p>
      </footer>

      {showCookieNotice && (
        <aside className="landing-cookie" aria-label="Cookie consent">
          <p>We use cookies to improve your experience. See our <a href="https://lolaspeak.com/privacy">privacy policy</a>.</p>
          <div>
            <button type="button" onClick={() => chooseCookie("rejected")}>Reject</button>
            <button type="button" onClick={() => chooseCookie("accepted")}>Accept</button>
          </div>
        </aside>
      )}
    </div>
  );
}
