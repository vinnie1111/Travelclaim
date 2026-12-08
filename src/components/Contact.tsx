import { CONTACT_EMAIL } from "@/lib/legal";

/** How to reach us: the contact email if set, otherwise through the team admin. */
export default function Contact() {
  return CONTACT_EMAIL
    ? <>email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>
    : <>ask your team admin (the person who invited you) and they will pass it on to us</>;
}
