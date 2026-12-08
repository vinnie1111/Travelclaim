import { describe, expect, it } from "vitest";
import { pickSiteUrl } from "./site";

describe("invite link address", () => {
  it("live site uses travelclaimapp.com even when opened on the old vercel.app address", () => {
    expect(pickSiteUrl("https://travelclaim.vercel.app", { VERCEL_ENV: "production" })).toBe("https://travelclaimapp.com");
  });
  it("SITE_URL wins and loses a trailing slash", () => {
    expect(pickSiteUrl("https://travelclaim.vercel.app", { VERCEL_ENV: "production", SITE_URL: "https://example.com/" })).toBe("https://example.com");
  });
  it("local testing and previews keep their own address", () => {
    expect(pickSiteUrl("http://localhost:3000", {})).toBe("http://localhost:3000");
    expect(pickSiteUrl("https://travelclaim-git-x.vercel.app", { VERCEL_ENV: "preview" })).toBe("https://travelclaim-git-x.vercel.app");
  });
});
