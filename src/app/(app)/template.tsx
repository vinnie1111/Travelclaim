/** Each screen fades in quickly when you move between them, so it feels like an app, not page loads. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="tc-enter">{children}</div>;
}
