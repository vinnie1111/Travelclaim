import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import Contact from "@/components/Contact";
import { OPERATOR, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Use · TravelClaim" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated={LEGAL_UPDATED}
      intro="These are the rules for using TravelClaim. By making a login and using the app, you agree to them. Please read them, they're short.">
      <h2>1. About these terms</h2>
      <p>TravelClaim is run by <b>{OPERATOR}</b> (&ldquo;we&rdquo;, &ldquo;us&rdquo;). &ldquo;You&rdquo; means the contractor or person using the app. Your use of the app is also covered by our <a href="/privacy">Privacy Policy</a>.</p>

      <h2>2. TravelClaim is a helper</h2>
      <p>TravelClaim helps you prepare a travel claim from your run sheet. It reads your screenshot or photo, works out the legs using your company&apos;s saved routes and real road and traffic data, and fills in the claim form for you. It does not make decisions about your pay.</p>

      <h2>3. Check every claim before you send it</h2>
      <p>Reading screenshots or photos and estimating drive times can make mistakes. <b>You are responsible for checking each claim</b> (date, jobs, stops, legs and amount) before you send it, and for only claiming travel you actually did. Don&apos;t send a claim you know is wrong.</p>

      <h2>4. No guarantee of payment</h2>
      <p>A claim made in TravelClaim is a request, not a promise to pay. Your company decides whether to approve and pay each claim, and how much. We are not responsible for whether, when or how much you are paid.</p>

      <h2>5. Your company&apos;s rules apply</h2>
      <p>Claims are worked out using the rules and routes your company has set up, such as free minutes per leg, the rate per minute, which jobs are billed and the drive times for each route. Your company can change those rules. Where your company&apos;s rules or your agreement with them say something different to the app, your company&apos;s rules and agreement win.</p>

      <h2>6. Your login</h2>
      <ul>
        <li>Give your real name and an email address you use.</li>
        <li>Keep your password to yourself. Don&apos;t share your login or make claims for anyone else.</li>
        <li>Tell your team admin or us straight away if you think someone else has used your login.</li>
      </ul>

      <h2>7. Your signature</h2>
      <p>By adding your signature, you allow TravelClaim to place it on <b>your own</b> claim forms when you make a claim. It is not used for anything else. You can replace it at any time on your Profile page.</p>

      <h2>8. What you upload</h2>
      <p>Only upload your own run sheets and information you are allowed to share. You keep ownership of what you upload, and you let us process it to provide the app, as explained in the <a href="/privacy">Privacy Policy</a>.</p>
      <p><b>Run sheet screenshots and photos are read and then deleted straight away. They are never stored.</b> We keep only what the claim needs: the work date, and each job&apos;s number, builder, site address, suburb, products, install or dismantle, and whether it is a rectification. Contact names, phone numbers and any other details on the run sheet are never saved.</p>

      <h2>9. Fair use</h2>
      <p>Don&apos;t misuse the app: no fake or altered run sheets, no false claims, no trying to see other people&apos;s information, and no trying to break, overload or copy the app.</p>

      <h2>10. Removing access</h2>
      <p>Your company&apos;s team admin, or we, can suspend or remove your login at any time, for example if you stop working with the company, break these terms or the trial ends. You can stop using the app at any time and delete your account on your Profile page, or ask us to delete your information.</p>

      <h2>11. Changes and downtime</h2>
      <p>TravelClaim is currently in a trial. We may change, pause or stop the app, or change these terms. We&apos;ll show the new date at the top when we do, and tell you in the app about big changes. The app may sometimes be unavailable, so keep your run sheets until your claim is sent.</p>

      <h2>12. Our responsibility</h2>
      <p>We work hard to make the app accurate and reliable, but we provide it &ldquo;as is&rdquo;. To the extent the law allows, we are not liable for any loss from using the app, including unpaid or wrong claims, or lost data. Nothing in these terms takes away your rights under the Australian Consumer Law that can&apos;t be excluded.</p>

      <h2>13. Law</h2>
      <p>These terms are governed by the law of Victoria, Australia.</p>

      <h2>14. Questions</h2>
      <p>For any question about these terms, <Contact />.</p>
    </LegalPage>
  );
}
