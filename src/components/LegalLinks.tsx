/** Small "Privacy · Terms" links for the bottom of every screen. */
export default function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs text-ink-soft ${className}`}>
      <a href="/privacy" className="hover:text-accent hover:underline">Privacy Policy</a>
      <span className="mx-2" aria-hidden="true">·</span>
      <a href="/terms" className="hover:text-accent hover:underline">Terms of Use</a>
    </p>
  );
}
