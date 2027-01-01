import { ContactForm } from "@/components/contact/contact-form";
import { CopyEmail } from "@/components/site/copy-email";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { profile, profileEmailUrl } from "@/content/profile";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Contact",
  description: "Write to Arvind M about frontend, product or automation work, or find the email address, LinkedIn and GitHub.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <InnerPage title="Contact" intro="Send a message here, or write to me directly." view="shore" viewAt="end">
      <div className="contact-page">
        <ContactForm heading="h2" />
        <aside aria-label="Direct contact">
          <dl>
            <div><dt>Email</dt><dd><a href={profileEmailUrl}>mangalarapuarvind<wbr />@gmail.com</a></dd></div>
            <div><dt>LinkedIn</dt><dd><a href={profile.socials.linkedin} target="_blank" rel="noreferrer">mangalarapu-arvind-dev<span className="sr-only"> (opens in new tab)</span></a></dd></div>
            <div><dt>GitHub</dt><dd><a href={profile.socials.github} target="_blank" rel="noreferrer">pubbgg92000-byte<span className="sr-only"> (opens in new tab)</span></a></dd></div>
            <div><dt>Based in</dt><dd>{profile.location}</dd></div>
          </dl>
          <CopyEmail email={profile.email} />
        </aside>
      </div>
    </InnerPage>
  );
}
