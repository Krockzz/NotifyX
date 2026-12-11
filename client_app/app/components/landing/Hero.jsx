import { ArrowRight, Code2 } from "lucide-react";
import DashboardPreview from "./DashboardPreview.jsx";
import { Link } from "react-router";

export default function Hero({ previewHighlight }) {
  return (
    <section className="reference-hero section-shell" id="top">
      <div className="hero-copy reference-hero-copy">
        <div className="announcement">
          <span className="announcement-dot" />
          RELIABLE · EVENT-DRIVEN · DEVELOPER-FIRST
        </div>
        <h1>
          <span className="hero-headline-primary">Powerful notifications for</span>
          <br />
          <span className="headline-highlight">modern applications.</span>
        </h1>
        <p className="hero-description">
          NotifyX helps your product send, manage, and track notifications across
          multiple channels—through one event-driven workflow.
        </p>
        <div className="hero-actions">
          <Link to="/signup" className="button button-primary button-large">
            Getting started <ArrowRight size={16} />
          </Link>
          <a className="button button-quiet button-large" href="#developers">
            <Code2 size={16} /> View developer overview
          </a>
        </div>
        <ul className="hero-trust-points" aria-label="NotifyX capabilities">
          <li>Event ingestion API</li>
          <li>Email · SMS · Push</li>
          <li>Delivery attempt history</li>
        </ul>
      </div>
      <DashboardPreview highlightedFeature={previewHighlight} />
    </section>
  );
}
