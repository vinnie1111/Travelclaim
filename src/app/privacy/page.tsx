import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import Contact from "@/components/Contact";
import { OPERATOR, OPERATOR_PLACE, LEGAL_UPDATED, CONTACT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy · TravelClaim" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated={LEGAL_UPDATED}
      intro={`TravelClaim turns your run sheet into a signed travel claim. This page explains, in plain English, what information we keep, why, where it lives and how you can have it deleted.`}>
      <h2>Who we are</h2>
      <p>TravelClaim is run by <b>{OPERATOR}</b>, {OPERATOR_PLACE} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). We follow the Australian Privacy Principles in the <i>Privacy Act 1988</i> (Cth) in how we handle your information.{CONTACT_EMAIL && <> You can reach us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</>}</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Your login:</b> your name, email address and password. Passwords are stored scrambled (hashed), so nobody can read them, including us.</li>
        <li><b>Your claim details:</b> the name and company you put on your forms, your sales manager&apos;s name, and your yard address.</li>
        <li><b>Your signature:</b> the picture of your signature you upload or draw.</li>
        <li><b>Job details from your run sheet:</b> the work date, and for each job its job number, builder, site address, suburb, products, install or dismantle, and whether it is a rectification. The screenshot or photo itself is <b>not</b> kept (see below).</li>
        <li><b>Leg queries:</b> if you query a leg, the extra minutes, what you wrote about the delay and the proof picture you add (for example a Google Maps Timeline or traffic report screenshot). Only you and your company admin can see them. They are deleted with the claim.</li>
        <li><b>Your claims:</b> each claim&apos;s date, stops, legs, minutes, amount, whether it has been paid, and the filled-in claim form.</li>
        <li><b>Basic technical information:</b> a sign-in cookie that keeps you logged in, and standard server logs (such as the time of a request and your device&apos;s internet address) kept by our hosting providers for security and fixing faults.</li>
      </ul>
      <p>We don&apos;t use advertising or tracking cookies, we don&apos;t sell your information, and we don&apos;t send you marketing emails.</p>

      <h2>Why we collect it</h2>
      <ul>
        <li>To read your run sheet and work out your travel claim using your company&apos;s rules.</li>
        <li>To fill in and sign your claim form, and keep a history of your claims.</li>
        <li>To let your company&apos;s team admin approve your login and manage the team.</li>
        <li>To keep the service secure, fix problems and improve how well it reads run sheets.</li>
      </ul>

      <h2>Your signature</h2>
      <p>Your signature is <b>only</b> used to sign your own claim forms in TravelClaim. We never use it for anything else, never put it on anyone else&apos;s form and never share it on its own. You can replace it any time on your Profile page.</p>

      <h2>Run sheet screenshots and photos are read, then deleted</h2>
      <p>We do <b>not</b> keep your run sheet screenshots or photos. When you upload one:</p>
      <ul>
        <li>It goes over an encrypted connection to our server, which holds it in memory only while it is being read. It is never saved to our storage or database.</li>
        <li>Our server sends it to Claude, an AI service made by Anthropic, which reads the jobs off the picture.</li>
        <li>We save only the job details listed above. <b>Contact names, phone numbers, notes and anything else on the screenshot or photo are never stored.</b></li>
        <li>The picture is then thrown away.</li>
      </ul>
      <p>Anthropic handles the picture for us under its commercial terms, which say it does not use it to train its AI models. Anthropic may keep a copy for a limited time, for example to check for misuse, and then deletes it. Drive times for new routes come from TomTom (see below), or from Claude if TomTom can&apos;t find an address, using site addresses only.</p>

      <h2>Where your information is stored</h2>
      <ul>
        <li><b>Supabase</b> stores your login, details, signature, job details and claims in its Sydney, Australia data centre.</li>
        <li><b>Vercel</b> runs the website, from its Sydney servers where possible.</li>
        <li><b>Anthropic</b> reads run sheet screenshots and photos, as explained above. It does not store them for us.</li>
        <li><b>TomTom</b> turns site addresses into real road distances and usual traffic times for new routes. It gets addresses only, never names or claims.</li>
        <li><b>Resend</b> delivers the email when you tap Send: your claim form, your name and email, and the address you send it to.</li>
      </ul>
      <p>Vercel, Anthropic and Resend are based in the United States and TomTom in the Netherlands, so some information (such as a screenshot being read, or server logs) may be handled overseas. We choose providers that protect information to a standard similar to Australian law.</p>

      <h2>Who can see your information</h2>
      <ul>
        <li><b>You</b> can see all of your own claims and details.</li>
        <li><b>Your company&apos;s team admin</b> can see your name, email, login status and claims, so they can approve your login and check claims.</li>
        <li><b>Our team</b> can access it only when needed to run, support or fix the service.</li>
        <li><b>The providers above</b>, only to provide their service to us.</li>
        <li><b>Anyone you send a claim to</b>, such as your company&apos;s accounts team, when you choose to send it.</li>
      </ul>
      <p>Other contractors can never see your claims, details or signature. We will only share your information with anyone else if the law requires it.</p>

      <h2>If TravelClaim changes hands</h2>
      <p>If TravelClaim, or the running of it for your company, is sold or handed over to another business (for example, the company you work with), your information may be transferred to that business so the service can keep running. They will have to look after it in line with this policy, and we will let you know before it happens.</p>

      <h2>How long we keep it</h2>
      <p>We keep your information while you have a login, so you have your claim history. If you use <b>Delete my account</b> on your Profile page, your login, details, signature, job details, claims, claim forms and leg query pictures are deleted straight away. If your company admin removes your login, or you ask us to delete your information, we delete your details, signature, job details and claims within 30 days, unless the law requires us to keep something longer. Keep your own copy of any claim you need before asking for deletion.</p>

      <h2>Keeping it safe</h2>
      <p>Your information is sent over encrypted connections and stored in private storage. Database rules mean each person only sees their own claims, and only admins see their own company&apos;s team. No system is perfectly secure, but if a data breach is likely to cause you serious harm, we will tell you and do what the law requires.</p>

      <h2>Seeing, fixing or deleting your information</h2>
      <p>You can see and change most of your details yourself in the app, delete your own claims, and delete your whole account on the Profile page. To get a copy of everything we hold about you, correct something, delete your login and information, or make a privacy complaint, <Contact />. We will reply within 30 days.</p>
      <p>If you are not happy with our answer to a complaint, you can contact the Office of the Australian Information Commissioner at <a href="https://www.oaic.gov.au" target="_blank" rel="noreferrer">oaic.gov.au</a>.</p>

      <h2>Changes to this policy</h2>
      <p>We may update this policy. The date at the top shows when it last changed. If we make a big change, we will tell you in the app.</p>
    </LegalPage>
  );
}
