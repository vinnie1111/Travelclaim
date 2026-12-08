import { describe, expect, it } from "vitest";
import { requestEmail } from "./notify-text";

const teamUrl = "https://travelclaimapp.com/team";

describe("request emails to admins", () => {
  it("join request names the person and links to Team", () => {
    const m = requestEmail({ kind: "join", name: "Dan Kelly", email: "dan@example.com" }, teamUrl);
    expect(m.subject).toBe("New join request: Dan Kelly");
    expect(m.text).toContain("Email: dan@example.com");
    expect(m.text).toContain(teamUrl);
    expect(m.html).toContain(`href="${teamUrl}"`);
  });

  it("leg query shows the extra minutes, money and reason", () => {
    const m = requestEmail({ kind: "query", name: "Dan Kelly", day: "Tue 8 Dec 2026", leg: "Yard > Tarneit", legMins: 67, extraMins: 15, moreDollars: "$15.00", reason: "Crash on the Western Ring Rd" }, teamUrl);
    expect(m.subject).toBe("Leg query from Dan Kelly: +15 min");
    expect(m.text).toContain("Asks for: +15 min ($15.00 more)");
    expect(m.text).toContain("Reason: Crash on the Western Ring Rd");
  });

  it("escapes what subbies type", () => {
    const m = requestEmail({ kind: "join", name: "<b>Dan</b>", email: "d@x.com" }, teamUrl);
    expect(m.html).not.toContain("<b>Dan</b>");
    expect(m.html).toContain("&lt;b&gt;Dan&lt;/b&gt;");
  });

  it("never mentions the first company by name", () => {
    const m = requestEmail({ kind: "join", name: "Dan", email: "d@x.com" }, teamUrl);
    expect(m.text + m.html).not.toMatch(/star/i);
  });
});
