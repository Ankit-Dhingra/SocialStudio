// Public pages anyone can open, signed in or not: /pricing, /terms, /privacy, /refund-policy, /shipping-policy, /data-deletion, /contact.
// Business details come from lib/business.js. Legal text is written for an Indian online service selling digital credits.
import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Mail, MapPin, Send } from 'lucide-react';
import { Faq, Footer, Nav, Pricing } from './Landing.jsx';
import { business } from '../lib/business.js';
import '../styles/landing.css';
import '../styles/public-pages.css';
import { siteOnly } from '../lib/site-mode.js';

export const publicPaths = ['/pricing', '/terms', '/privacy', '/refund-policy', '/shipping-policy', '/data-deletion', '/contact'];

function Shell({ title, signedIn, children }) {
  useEffect(() => { document.title = `${title} — SocialStudio`; window.scrollTo(0, 0); }, [title]);
  return (
    <div className="lp">
      <Nav home={false} signedIn={signedIn} />
      <main className="pp-main">{children}</main>
      <Footer />
    </div>
  );
}

function LegalPage({ title, intro, signedIn, children }) {
  return (
    <Shell title={title} signedIn={signedIn}>
      <article className="lp-container pp-legal">
        <header className="pp-head">
          <span className="lp-eyebrow">Legal</span>
          <h1>{title}</h1>
          <p className="pp-updated">Last updated {business.updated}</p>
          {intro && <p className="pp-intro">{intro}</p>}
        </header>
        <div className="pp-body">{children}</div>
        <ContactBox />
      </article>
    </Shell>
  );
}

function ContactBox() {
  return (
    <aside className="pp-contact-box">
      <h3>Questions about this page?</h3>
      <p>Write to us at <a href={`mailto:${business.email}`}>{business.email}</a> or use the <a href="/contact">contact form</a>. We reply within 2 working days.</p>
      <p className="pp-faint">{business.legalName} · {business.address}</p>
    </aside>
  );
}

// ─────────────────────────────── Pricing ───────────────────────────────
function PricingPage({ signedIn }) {
  const credits = [
    ['1 credit = 1 finished reel', 'Script, Hindi voice, animation, captions and the rendered 1080×1920 MP4.'],
    ['Credits never expire', 'Packs are one-time purchases, not subscriptions. Use them whenever you like.'],
    ['Publishing is free', 'Posting or scheduling a finished reel to Instagram costs no credits.'],
    ['Fair credit-backs', 'If we can’t finish a reel because its pictures fail for about a day, the credit comes back automatically.'],
  ];
  return (
    <Shell title="Pricing" signedIn={signedIn}>
      <div className="pp-pricing">
        <Pricing />
        <section className="lp-container pp-credits">
          {credits.map(([title, text]) => (
            <div key={title}><span className="lp-tick"><Check size={11} strokeWidth={3} /></span><b>{title}</b><p>{text}</p></div>
          ))}
        </section>
        <Faq />
      </div>
    </Shell>
  );
}

// ─────────────────────────────── Terms ───────────────────────────────
function TermsPage({ signedIn }) {
  return (
    <LegalPage title="Terms of service" signedIn={signedIn}
      intro={`These terms are an agreement between you and ${business.legalName} (“we”, “us”). By creating an account or using SocialStudio you agree to them. If you don’t agree, please don’t use the service.`}>
      <h2>1. The service</h2>
      <p>SocialStudio is an online tool that writes scripts, creates Hindi and Hinglish voice-overs, animates scenes and renders short vertical videos (“reels”). It can also publish or schedule your reels to an Instagram account you connect.</p>
      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 18 years old, or have a parent or guardian’s consent, and able to enter a binding contract under Indian law.</li>
        <li>Give accurate details and keep your login secure. You are responsible for everything done through your account.</li>
        <li>One person or business per account. Don’t share, sell or transfer accounts.</li>
      </ul>
      <h2>3. Credits and payments</h2>
      <ul>
        <li>Reels are made with credits. One credit makes one finished reel. New accounts get 2 free credits, which have no cash value.</li>
        <li>Credit packs are one-time purchases at the price shown at checkout, including GST. Payments are processed by Razorpay; we never see or store your card or bank details.</li>
        <li>Credits never expire and can’t be exchanged for cash or transferred to another account.</li>
        <li>A credit is used when the script for a reel is created. Deleting a reel doesn’t return its credit. Refunds are covered by our <a href="/refund-policy">refund policy</a>.</li>
        <li>We may change prices for future purchases. Credits you already bought keep working.</li>
      </ul>
      <h2>4. Your content</h2>
      <ul>
        <li>You own the topics, scripts, pictures and logos you provide, and the reels made for you. You may use your reels for personal or commercial purposes.</li>
        <li>You give us a limited licence to store and process your content only to run the service for you (for example to render, store and publish your reels).</li>
        <li>AI-generated scripts, voices and pictures can contain mistakes. Check every reel before you publish it; you are responsible for what you post.</li>
      </ul>
      <h2>5. Acceptable use</h2>
      <p>Don’t use SocialStudio to create or publish content that:</p>
      <ul>
        <li>is unlawful, defamatory, obscene, hateful, harassing or promotes violence;</li>
        <li>infringes someone else’s copyright, trademark or privacy, or impersonates a real person or business;</li>
        <li>is misleading financial or medical advice, a scam, or political misinformation;</li>
        <li>breaks Instagram’s or Meta’s terms and community guidelines.</li>
      </ul>
      <p>Don’t try to break, overload, scrape or reverse-engineer the service. We may suspend or close accounts that break these rules, without refund of used credits.</p>
      <h2>6. Instagram publishing</h2>
      <p>When you connect Instagram, you authorise SocialStudio to publish the reels you approve to that account, at the time you choose. You can disconnect at any time from the Instagram page in the studio or from your Instagram settings. Your use of Instagram remains subject to Meta’s terms. We are not responsible for Instagram refusing, delaying or removing a post.</p>
      <h2>7. Availability and changes</h2>
      <p>We work to keep SocialStudio available but can’t promise it will always be uninterrupted or error-free. We may add, change or remove features. If we make a material change to these terms, we’ll tell you in the app or by email before it takes effect.</p>
      <h2>8. Liability</h2>
      <p>The service is provided “as is”. To the extent the law allows, we are not liable for indirect or consequential losses (such as lost profits or followers), and our total liability for any claim is limited to the amount you paid us in the 3 months before the claim.</p>
      <h2>9. Ending your account</h2>
      <p>You can stop using SocialStudio and ask us to delete your account at any time (see <a href="/data-deletion">data deletion</a>). Unused credits are lost when an account is deleted.</p>
      <h2>10. Governing law and disputes</h2>
      <p>These terms are governed by the laws of India. Courts in {business.city} have exclusive jurisdiction. Before going to court, please contact us so we can try to resolve the issue.</p>
      <h2>11. Grievance officer</h2>
      <p>Under the Information Technology Act, 2000 and the Consumer Protection (E-Commerce) Rules, 2020, you can reach our Grievance Officer at <a href={`mailto:${business.email}`}>{business.email}</a> or by post at {business.legalName}, {business.address}. We acknowledge complaints within 48 hours and resolve them within 30 days.</p>
    </LegalPage>
  );
}

// ─────────────────────────────── Privacy ───────────────────────────────
function PrivacyPage({ signedIn }) {
  return (
    <LegalPage title="Privacy policy" signedIn={signedIn}
      intro={`This policy explains what personal data ${business.legalName} (“we”) collects, why, who we share it with and the choices you have. It follows the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.`}>
      <h2>1. What we collect</h2>
      <ul>
        <li><b>Account details</b> — your name, email address and profile picture, through our sign-in provider (Clerk).</li>
        <li><b>Your content</b> — topics, scripts, captions, pictures and logos you add, and the voices, pictures and videos made for you.</li>
        <li><b>Payments</b> — what you bought, the amount and Razorpay’s payment and order IDs. Card, UPI and bank details are handled by Razorpay and never reach us.</li>
        <li><b>Instagram</b> — only if you connect it (see section 3).</li>
        <li><b>Messages</b> — what you send through the contact form: your name, email and message.</li>
        <li><b>Technical data</b> — basic logs such as the time of a request and errors, to keep the service secure and working. We don’t use advertising trackers.</li>
      </ul>
      <h2>2. How we use it</h2>
      <ul>
        <li>To make, store and deliver your reels, and publish them when you ask.</li>
        <li>To manage your credits, process payments and send receipts.</li>
        <li>To answer your messages and support requests.</li>
        <li>To keep the service secure, prevent abuse and fix problems.</li>
      </ul>
      <p>We don’t sell your personal data, and we don’t use your content to train our own AI models.</p>
      <h2>3. Instagram data</h2>
      <p>When you choose <b>Connect Instagram</b> and log in through Meta, we receive and store:</p>
      <ul>
        <li>your Instagram account ID, username, display name, account type and profile picture link;</li>
        <li>an access token that lets SocialStudio publish for you. It is stored encrypted (AES-256) and used only to publish the reels you approve and to check that the connection still works;</li>
        <li>details of posts you publish or schedule through SocialStudio: the reel, caption, time, status and the link to the published post.</li>
      </ul>
      <p>We use the permissions <i>instagram_business_basic</i> (to show which account is connected) and <i>instagram_business_content_publish</i> (to publish your reels). We don’t read your messages, followers, comments or other posts, and we never post anything you haven’t approved.</p>
      <p>You can disconnect at any time from the Instagram page in the studio, or by removing SocialStudio in Instagram under <i>Settings → Apps and websites</i>. When you disconnect, we delete the token and account details at once and cancel any scheduled posts. See <a href="/data-deletion">data deletion</a>.</p>
      <h2>4. Who we share it with</h2>
      <p>We share data only with service providers who help us run SocialStudio, and only what each needs:</p>
      <ul>
        <li><b>Clerk</b> — sign-in and account security.</li>
        <li><b>Razorpay</b> — payments.</li>
        <li><b>Cloudinary</b> — storing your videos and pictures.</li>
        <li><b>AI providers</b> (for example Groq, Google Gemini, OpenAI, Sarvam AI, ElevenLabs, Cloudflare) — your script text or picture descriptions are sent to them to write scripts, create voices and draw pictures.</li>
        <li><b>Meta (Instagram)</b> — the reel and caption you choose to publish.</li>
      </ul>
      <p>Some of these providers process data outside India; they are bound by their own security and privacy commitments. We may also disclose data if the law requires it.</p>
      <h2>5. How long we keep it</h2>
      <ul>
        <li>Account and content — while your account is open. Older versions of a reel are removed automatically (we keep the latest three).</li>
        <li>Instagram token — until you disconnect.</li>
        <li>Payment records — for 8 years, as Indian tax law requires.</li>
        <li>Contact messages — up to 2 years.</li>
      </ul>
      <h2>6. Security</h2>
      <p>Data is sent over HTTPS, access tokens are encrypted, stored videos use private links that expire, and only people who need access to run the service have it.</p>
      <h2>7. Your rights</h2>
      <p>You can ask to access, correct or delete your personal data, withdraw consent (for example by disconnecting Instagram), or nominate someone to act for you. Write to <a href={`mailto:${business.email}`}>{business.email}</a>; we reply within 30 days.</p>
      <h2>8. Children</h2>
      <p>SocialStudio is not meant for children under 18 without a parent or guardian’s consent, and we don’t knowingly collect their data.</p>
      <h2>9. Changes</h2>
      <p>If we change this policy in a meaningful way, we’ll tell you in the app or by email. The date at the top shows the latest version.</p>
      <h2>10. Grievance officer</h2>
      <p>Grievance Officer, {business.legalName} · <a href={`mailto:${business.email}`}>{business.email}</a> · {business.address}</p>
    </LegalPage>
  );
}

// ─────────────────────────────── Refunds ───────────────────────────────
function ShippingPage({ signedIn }) {
  return (
    <LegalPage title="Shipping and delivery policy" signedIn={signedIn}
      intro="SocialStudio is an online software service. Nothing physical is shipped.">
      <h2>1. No physical shipping</h2>
      <p>We sell digital credit packs for an online video tool. There are no physical goods, so there are no shipping charges, couriers or delivery addresses.</p>
      <h2>2. How you receive what you buy</h2>
      <ul>
        <li><b>Credits</b> are added to your SocialStudio account as soon as your payment succeeds, usually within a few seconds. You can see them in the studio under <b>Credits</b>.</li>
        <li><b>Reels</b> you make are delivered inside your account: you can download each finished reel as an MP4 file, or publish or schedule it to your connected Instagram account.</li>
        <li>A payment receipt is shown in <b>Credits → Payments</b> and sent to your email by Razorpay.</li>
      </ul>
      <h2>3. Delivery timelines</h2>
      <p>Credits are delivered instantly after a successful payment. A reel usually finishes within a few minutes of you starting it; at busy times it can take longer.</p>
      <h2>4. If something doesn’t arrive</h2>
      <p>If your payment succeeded but credits didn’t appear within 1 hour, write to <a href={`mailto:${business.email}`}>{business.email}</a> with the Razorpay payment ID. We’ll add the credits or refund the payment as described in our <a href="/refund-policy">refund policy</a>.</p>
    </LegalPage>
  );
}

function RefundPage({ signedIn }) {
  return (
    <LegalPage title="Refund and cancellation policy" signedIn={signedIn}
      intro="SocialStudio sells one-time credit packs for a digital service. Please read this before you buy.">
      <h2>1. Credit packs are not refundable</h2>
      <p>All credit pack purchases are final. Once a payment succeeds, the credits are added to your account straight away, and we don’t offer refunds or exchanges for packs — whether the credits are used or unused. Credits never expire, so you can use them whenever you like. Try the 2 free credits first to see if SocialStudio is right for you.</p>
      <h2>2. Credits returned for failed reels</h2>
      <p>If SocialStudio can’t finish a reel because its pictures keep failing for about 24 hours, the credit for that reel is returned to your account automatically. Credits used for reels you delete, edit, or aren’t happy with are not returned.</p>
      <h2>3. Failed or double payments</h2>
      <ul>
        <li>If your payment fails, no money is taken. If money is debited but the payment fails, Razorpay or your bank returns it automatically, usually within 5–7 working days.</li>
        <li>If you were charged but didn’t receive credits, or were charged twice for one purchase, write to us within 30 days with the Razorpay payment ID (shown in <i>Credits → Payments</i> and in your receipt). We’ll add the credits or refund the extra charge to the original payment method within 5–7 working days after we confirm it.</li>
      </ul>
      <h2>4. Cancellation</h2>
      <p>There are no subscriptions and nothing renews automatically, so there is nothing to cancel. You can stop using SocialStudio at any time. Scheduled Instagram posts can be cancelled from the Instagram page before they go out.</p>
      <h2>5. Delivery</h2>
      <p>SocialStudio is a fully online service; nothing is shipped. Credits are delivered to your account immediately after a successful payment, and reels are delivered in the studio for you to download or publish, usually within a few minutes.</p>
      <h2>6. Account closure</h2>
      <p>If you delete your account, or we close it for breaking our <a href="/terms">terms</a>, unused credits are not refunded.</p>
    </LegalPage>
  );
}

// ─────────────────────────────── Data deletion ───────────────────────────────
function DataDeletionPage({ signedIn }) {
  const code = new URLSearchParams(window.location.search).get('code')?.replace(/[^a-f0-9]/gi, '').slice(0, 16);
  return (
    <LegalPage title="Data deletion" signedIn={signedIn}
      intro="How to remove your Instagram connection or delete all your SocialStudio data.">
      {code && (
        <div className="pp-confirm" role="status">
          <Check size={18} /><div><b>Deletion request received</b><span>Confirmation code <code>{code}</code>. Your Instagram login and scheduled posts were removed from SocialStudio.</span></div>
        </div>
      )}
      <h2>1. Remove your Instagram connection</h2>
      <p>Any one of these deletes your Instagram access token and account details from SocialStudio immediately, and cancels posts that were still scheduled:</p>
      <ol>
        <li>In the studio, open <b>Instagram</b> (under Account) and click <b>Disconnect</b>.</li>
        <li>Or in the Instagram app, go to <i>Settings → Apps and websites</i>, find SocialStudio and remove it. Instagram tells us and we delete the data automatically.</li>
      </ol>
      <p>Reels already published stay on your Instagram account; delete them in Instagram if you want them gone.</p>
      <h2>2. Delete your whole SocialStudio account</h2>
      <p>To delete everything — your account, reels, scripts, voices, pictures, credits and Instagram connection:</p>
      <ol>
        <li>Send a request through the <a href="/contact">contact form</a> with the topic <b>Delete my data</b>, or email <a href={`mailto:${business.email}`}>{business.email}</a> from the email address you sign in with.</li>
        <li>We confirm it’s you, then delete your data within 30 days and email you when it’s done.</li>
      </ol>
      <p>We keep payment records for 8 years because Indian tax law requires it. Unused credits are lost when an account is deleted.</p>
    </LegalPage>
  );
}

// ─────────────────────────────── Contact ───────────────────────────────
function ContactPage({ signedIn }) {
  const [topics, setTopics] = useState(['General question']);
  const [form, setForm] = useState({ name: '', email: '', topic: 'General question', message: '', website: '' });
  const [state, setState] = useState({ busy: false, error: '', sent: false });
  useEffect(() => {
    if (!siteOnly) fetch('/api/contact/topics').then(r => (r.ok ? r.json() : null)).then(data => data?.topics && setTopics(data.topics)).catch(() => {});
    const preset = new URLSearchParams(window.location.search).get('topic');
    if (preset) setForm(value => ({ ...value, topic: preset }));
  }, []);
  const set = key => event => setForm(value => ({ ...value, [key]: event.target.value }));
  async function send(event) {
    event.preventDefault();
    setState({ busy: true, error: '', sent: false });
    try {
      const response = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not send your message. Please try again.');
      setState({ busy: false, error: '', sent: true });
    } catch (failure) { setState({ busy: false, error: failure.message, sent: false }); }
  }
  return (
    <Shell title="Contact us" signedIn={signedIn}>
      <section className="lp-container pp-contact">
        <div className="pp-contact-copy">
          <span className="lp-eyebrow">Contact</span>
          <h1>We’d love to hear from you.</h1>
          <p>Questions about credits, a reel that didn’t come out right, Instagram publishing or a business enquiry — send us a message and we’ll reply within 2 working days.</p>
          <ul>
            <li><Mail size={16} /><a href={`mailto:${business.email}`}>{business.email}</a></li>
            <li><MapPin size={16} />{business.address}</li>
          </ul>
        </div>
        <div className="pp-form-card">
          {siteOnly ? (
            <div className="pp-sent">
              <span className="pp-sent-icon"><Mail size={22} strokeWidth={2.5} /></span>
              <h2>Email us</h2>
              <p>Write to <b>{business.email}</b> with your question — credits, billing, a reel, Instagram publishing or a business enquiry. We reply within 2 working days.</p>
              <a href={`mailto:${business.email}`} className="lp-btn lp-btn-primary">Email {business.email} <ArrowRight size={15} /></a>
            </div>
          ) : state.sent ? (
            <div className="pp-sent">
              <span className="pp-sent-icon"><Check size={22} strokeWidth={3} /></span>
              <h2>Message sent</h2>
              <p>Thanks, {form.name.split(' ')[0]}. We’ll reply to <b>{form.email}</b> within 2 working days.</p>
              <a href="/" className="lp-btn lp-btn-outline">Back to home <ArrowRight size={15} /></a>
            </div>
          ) : (
            <form onSubmit={send} noValidate>
              <div className="pp-row">
                <label>Name<input value={form.name} onChange={set('name')} autoComplete="name" required maxLength={80} placeholder="Your name" /></label>
                <label>Email<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required maxLength={120} placeholder="you@example.com" /></label>
              </div>
              <label>Topic
                <select value={form.topic} onChange={set('topic')}>{topics.map(topic => <option key={topic}>{topic}</option>)}</select>
              </label>
              <label>Message<textarea value={form.message} onChange={set('message')} required maxLength={3000} rows={6} placeholder="How can we help?" /></label>
              <label className="pp-hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label>
              {state.error && <p className="pp-error" role="alert">{state.error}</p>}
              <button type="submit" className="lp-btn lp-btn-primary lp-btn-lg lp-btn-block" disabled={state.busy}>
                {state.busy ? 'Sending…' : <>Send message <Send size={15} /></>}
              </button>
              <p className="pp-faint">By sending this you agree to our <a href="/privacy">privacy policy</a>.</p>
            </form>
          )}
        </div>
      </section>
    </Shell>
  );
}

// ─────────────────────────────── Opening soon (site-only build) ───────────────────────────────
function OpeningSoonPage() {
  return (
    <Shell title="Opening soon">
      <section className="lp-container pp-contact">
        <div className="pp-contact-copy">
          <span className="lp-eyebrow">Opening soon</span>
          <h1>SocialStudio opens for sign-ups soon.</h1>
          <p>We’re getting the studio ready for launch. Every new account will start with 2 free credits — enough for two finished reels — and paid credit packs from ₹599.</p>
          <p>Questions, or want to know when we open? Email <a href={`mailto:${business.email}`}>{business.email}</a>.</p>
          <p><a href="/pricing" className="lp-btn lp-btn-outline">See pricing <ArrowRight size={15} /></a></p>
        </div>
      </section>
    </Shell>
  );
}

const pages = {
  '/opening-soon': OpeningSoonPage,
  '/pricing': PricingPage, '/terms': TermsPage, '/privacy': PrivacyPage,
  '/refund-policy': RefundPage, '/shipping-policy': ShippingPage, '/data-deletion': DataDeletionPage, '/contact': ContactPage,
};

export function PublicPage({ path, signedIn = false }) {
  const Page = pages[path];
  return Page ? <Page signedIn={signedIn} /> : null;
}
