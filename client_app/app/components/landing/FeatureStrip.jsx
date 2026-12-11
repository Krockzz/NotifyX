import { featureCards } from "./data.js";

function getPreviewHighlight(title) {
  if (title === "Multi-channel delivery") return "channels";
  if (title === "Delivery tracking") return "tracking";
  return null;
}

export default function FeatureStrip({ previewHighlight, onPreviewHighlightChange }) {
  return (
    <section className="feature-strip section-shell" aria-label="NotifyX capabilities">
      {featureCards.map(({ icon: Icon, title, description }) => {
        const highlight = getPreviewHighlight(title);
        const content = (
          <>
            <span className="strip-icon"><Icon size={18} strokeWidth={1.8} /></span>
            <span className="strip-copy">
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
          </>
        );

        if (!highlight) {
          return <article className="strip-item" key={title} data-reveal>{content}</article>;
        }

        return (
          <button
            className="strip-item strip-item-interactive"
            key={title}
            type="button"
            data-reveal
            aria-pressed={previewHighlight === highlight}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") onPreviewHighlightChange(highlight);
            }}
            onPointerLeave={(event) => {
              if (
                event.pointerType === "mouse" &&
                document.activeElement !== event.currentTarget
              ) {
                onPreviewHighlightChange(null);
              }
            }}
            onFocus={() => onPreviewHighlightChange(highlight)}
            onBlur={() => onPreviewHighlightChange(null)}
            onClick={(event) => {
              if (
                event.nativeEvent.pointerType === "touch" ||
                event.detail === 0
              ) {
                onPreviewHighlightChange(highlight);
              }
            }}
          >
            {content}
          </button>
        );
      })}
    </section>
  );
}
