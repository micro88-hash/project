/** The front page of the web site, for people who have not started the app in this browser yet. The PC version has none. */
import { useEffect } from 'react';
import { lookForServer, useServer } from '../server.ts';
import './landing.css';

const image = (name: string) => `/landing/${name}`;

const features = [
  { title: 'Personal AI tutor', image: 'PersonalAiTutor.webp' },
  { title: 'Speak & get real-time feedback', image: 'Speakget.webp' },
  { title: 'Expand your vocabulary', image: 'Expand.webp' },
  { title: 'Improve your pronunciation', image: 'Improve.webp' },
  { title: 'Master grammar', image: 'Master.webp' },
  { title: 'Become a confident speaker', image: 'Bcome.webp' },
];
const steps = [
  { title: 'AI-powered speaking practice', image: 'AISpeakingPractice.webp' },
  { title: 'Get feedback & improve', image: 'GetFeedback.webp' },
  { title: 'Learn new words', image: 'LearnWords.webp' },
  { title: 'Improve your pronunciation', image: 'ImprovePronunciation.webp' },
  { title: 'Progress & grow', image: 'ProgressGrow.webp' },
  { title: 'Exercise your brain', image: 'ExerciseBrain.webp' },
];
const reviews = [
  { name: 'Antonina', image: 'antonina.webp', quote: 'A welcoming way to practice conversations for everyday life.' },
  { name: 'Ekaterina', image: 'ekaterina.webp', quote: 'Flexible speaking practice that fits into my own schedule.' },
  { name: 'Lubov', image: 'lubov.webp', quote: 'A gentle, encouraging way to become more comfortable speaking.' },
  { name: 'Elena', image: 'elena.webp', quote: "A helpful way to keep practicing when a conversation partner isn't nearby." },
  { name: 'Maria', image: 'maria.webp', quote: 'Interactive lessons make learning feel lively and personal.' },
];
const metrics = [['2million.webp', '2+ million users'], ['125000.webp', '125,000+ ratings'], ['48AverageRating.webp', '4.8 average rating']] as const;

export function LandingPage({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  const server = useServer();
  useEffect(() => { void lookForServer(); }, []);
  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-brand"><img src={image('logo-icon.webp')} alt="" /><span>Lola Speak</span></div>
        <div className="landing-actions">{(server === 'ok' || server === 'down') && <button className="landing-login" onClick={onSignIn}>Sign in</button>}<button className="landing-signup" onClick={onStart}>Start learning</button></div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <h1>Learn to speak<br />English with<br /><span>confidence</span></h1>
            <p>Improve faster with personalized learning</p>
            <button className="landing-cta" onClick={onStart}>Test Your English (Quiz)</button>
          </div>
          <div className="landing-hero-art"><img src={image('newCover.webp')} alt="An AI speaking partner greeting a learner" /></div>
          <div className="landing-metrics" aria-label="Lola Speak ratings">{metrics.map(([file, text]) => <img key={file} src={image(file)} alt={text} />)}</div>
        </section>

        <section className="landing-section landing-benefits">
          <h2>What you get</h2>
          <div className="landing-benefit-grid">
            {features.map((x) => <article className="landing-benefit" key={x.title}><img src={image(x.image)} alt="" loading="lazy" /><h3>{x.title}</h3></article>)}
          </div>
        </section>

        <section className="landing-section landing-how">
          <h2>How it works</h2>
          <div className="landing-steps-grid">
            {steps.map((x, i) => <article className="landing-step" key={x.title}><img src={image(x.image)} alt="" loading="lazy" /><h3><span>{String(i + 1).padStart(2, '0')}</span>{x.title}</h3></article>)}
          </div>
        </section>

        <section className="landing-section landing-reviews">
          <p className="landing-eyebrow">Learners love Lola Speak</p>
          <h2><span className="landing-reviews-highlight">125K+</span> 5-star ratings</h2>
          <div className="landing-reviews-marquee" aria-label="Learner reviews">
            <div className="landing-review-track">
              {[0, 1].map((copy) => (
                <div className="landing-review-group" key={copy} aria-hidden={copy === 1}>
                  {reviews.map((x) => (
                    <article className="landing-review" key={x.name}>
                      <p>“{x.quote}”</p>
                      <div className="landing-review-author"><img src={image(x.image)} alt="" loading="lazy" /><div><strong>{x.name}</strong><span aria-label="5 out of 5 stars">★★★★★</span></div></div>
                    </article>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-section landing-download">
          <h2>Try now</h2>
          <div className="landing-store-links">
            <a href="https://apps.apple.com/app/apple-store/id1604386676?pt=123982256&amp;ct=WebsiteHome&amp;mt=8" target="_blank" rel="noreferrer"><img src={image('DownloadAppStore.svg')} alt="Download on the App Store" /></a>
            <a href="https://play.google.com/store/apps/details?id=com.lolaspeak.lolaspeak&amp;hl=en" target="_blank" rel="noreferrer"><img src={image('DownloadGooglePlay.svg')} alt="Get it on Google Play" /></a>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-socials">
          <a href="https://www.instagram.com/lola_speak/" aria-label="Instagram"><img src={image('Instagramicon.svg')} alt="" /></a>
          <a href="https://www.tiktok.com/@lolaspeak_app" aria-label="TikTok"><img src={image('tiktok.svg')} alt="" /></a>
          <a href="https://www.youtube.com/@LolaSpeak" aria-label="YouTube"><img src={image('Youtubeicon.svg')} alt="" /></a>
        </div>
        <nav aria-label="Footer"><a href="mailto:help@lolaspeak.com">Email</a><a href="https://lolaspeak.com/privacy">Privacy</a><a href="https://lolaspeak.com/terms">Terms</a></nav>
        <p>© 2026 Lola Speak. All rights reserved.</p>
      </footer>
    </div>
  );
}
