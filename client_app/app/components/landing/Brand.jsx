import NotifyXMark from "../NotifyXMark.jsx";

export default function Brand({ footer = false, href = "#top" }) {
  return (
    <a className={`brand${footer ? " brand-footer" : ""}`} href={href} aria-label="NotifyX home">
      <span className="brand-mark"><NotifyXMark size={19} /></span>
      <span>Notify<span className="brand-accent">X</span></span>
    </a>
  );
}
