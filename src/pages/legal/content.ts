/**
 * The privacy policy and terms of service, as data, so both pages share one layout and the facts that appear in both
 * (who we are, how to reach us, where data lives) are written once. Keep these true to the product: when a service is
 * added, removed or moved (for example AI moving to Amazon Bedrock in Sydney), update the list here and the date.
 */
export const LEGAL = {
  entity: "Tivorah Software Pty Ltd",
  /** Shown once set. */
  abn: "",
  product: "VivaWorkbench",
  email: "privacy@vivaworkbench.com",
  /** Help with the product, billing and accounts. */
  support: "support@vivaworkbench.com",
  /** Sales and general enquiries. */
  contact: "contact@vivaworkbench.com",
  state: "South Australia",
  updated: "9 December 2026",
};

export interface LegalSection { id: string; title: string; paragraphs?: string[]; points?: string[]; after?: string[] }
export interface LegalDocument { title: string; intro: string[]; sections: LegalSection[] }

const who = `${LEGAL.entity}${LEGAL.abn ? ` (ABN ${LEGAL.abn})` : ""}`;

export const privacyPolicy: LegalDocument = {
  title: "Privacy policy",
  intro: [
    `${LEGAL.product} is software for NDIS providers. It is run by ${who} ("we", "us"). This policy explains what personal information we handle, why, where it is kept and who else sees it. We are bound by the Australian Privacy Principles in the Privacy Act 1988 (Cth).`,
    `Questions or requests: ${LEGAL.email}.`,
  ],
  sections: [
    { id: "two-kinds", title: "Two kinds of information", paragraphs: [
      "Account information is about the people who use VivaWorkbench: business owners, managers and support workers. We decide how it is used, and this policy covers it fully.",
      "Customer data is what a provider puts into its workspace: participants and their plans, support needs and health or disability information, workers, rosters, shift notes, incidents, invoices, job candidates and enquiries. We handle customer data on behalf of that provider, only to run the service for them. The provider decides what is collected and is responsible for collecting it lawfully, including any consent it needs. If you are a participant, worker or candidate and want to see or correct information a provider holds about you, ask that provider first; we will help them answer.",
    ] },
    { id: "collect", title: "What we collect about users", points: [
      "Name, email address, the businesses you belong to and your role in each.",
      "Your password, stored only as a one-way Argon2 hash we cannot read back.",
      "Sign-in and security records: when you signed in, from which IP address and browser or device, two-step codes sent, and an audit log of important actions in each business.",
      "Messages you send us, and emails we send you (sign-in codes, shift offers, reset links, notices).",
      "If you buy AI credits: what was bought and when. Card details go straight to Stripe; we never see full card numbers.",
    ] },
    { id: "use", title: "How we use it", points: [
      "To run the service: sign you in, show each person what their role allows, send the emails the product sends, and keep each business's information separate from every other business's.",
      "To keep it secure: detect misuse, investigate problems and keep audit records.",
      "To support you, and to tell you about changes to the service or these terms.",
      "To fix faults and improve the product. When the web or phone app crashes it sends us the error message and the screen's name, with email addresses and long numbers removed.",
    ], after: [
      "We do not sell personal information, show advertising, or use customer data to train AI models.",
    ] },
    { id: "ai", title: "AI features", paragraphs: [
      "Some features use AI: the Sage assistant, drafting and checking shift notes, scoring job candidates against a job's criteria, sorting new enquiries, and turning recorded voice notes into text. When you use one, the information it needs (for example the question asked and the records it draws on) is sent to an AI provider to produce the answer. Those providers process it to answer the request, under terms that do not allow them to train their models on it.",
      "AI output can be wrong. VivaWorkbench shows it as a suggestion for a person to check; decisions about participants, workers and claims stay with the provider's staff.",
    ] },
    { id: "where", title: "Where information is kept, and who else handles it", paragraphs: [
      "The application, its database, backups and outgoing email run on Amazon Web Services in Sydney, Australia. Some services we rely on are run from overseas:",
    ], points: [
      "Anthropic (United States): AI features, while our Australian AI service (Amazon Bedrock in Sydney) is being enabled. We will update this policy when AI requests stay in Australia.",
      "OpenAI (United States): turning recorded voice notes into text, when that feature is switched on.",
      "Stripe (Australia and United States): payments for AI credits.",
      "Cloudflare: the vivaworkbench.com domain name system.",
      "Google Fonts: our web pages load their typeface from Google, which receives your IP address and browser details when a page loads.",
      "Services a provider chooses to connect, such as Google, Microsoft or Zoho mail, Xero, Employment Hero and Facebook lead forms. Information passes to and from them only because the provider connected them, and their own terms apply.",
    ], after: [
      "Before sending personal information overseas we take reasonable steps to make sure it is handled in line with the Australian Privacy Principles, mainly through each provider's contractual commitments.",
    ] },
    { id: "app", title: "The phone app", points: [
      "The microphone is used only while you record a voice shift note.",
      "The camera and photo library are used only when you choose to attach a receipt.",
      "Your sign-in is kept in the phone's secure storage.",
      "The app has no advertising, no third-party analytics and does not track you across other apps or websites.",
    ] },
    { id: "cookies", title: "Cookies", paragraphs: [
      "We use only the cookies the service needs: one that keeps you signed in and one that remembers which business you have open. Display preferences, such as text size, are kept in your browser. We do not use advertising or tracking cookies.",
    ] },
    { id: "security", title: "Security", points: [
      "Information is encrypted on its way to and from VivaWorkbench, and the database and its backups are encrypted where they are stored.",
      "Two-step sign-in is available to everyone and can be required by a business.",
      "Access inside a business follows each person's role, and important actions are recorded in an audit log.",
      "Server logs leave out request bodies, passwords, tokens and search terms.",
    ], after: [
      "No system is perfectly secure. If we become aware of a data breach likely to cause serious harm, we will act under the Notifiable Data Breaches scheme: we will tell the affected providers promptly and help them assess and notify the people involved and the Office of the Australian Information Commissioner.",
    ] },
    { id: "retention", title: "How long we keep it", points: [
      "Account information is kept while your sign-in is open. If you delete your account (in Settings on the web, or Profile in the app), your name, email address and password are erased straight away. An anonymous record remains so that the history in each business still makes sense.",
      "Customer data is kept while the provider uses VivaWorkbench. NDIS providers must keep many records for years, so a person's account being deleted does not delete the provider's records about them.",
      "When a provider stops using VivaWorkbench, we keep its customer data for 90 days so it can be exported, then delete it, unless the law requires us to keep it longer.",
      "Database backups are kept for 7 days.",
    ] },
    { id: "rights", title: "Access, correction and complaints", paragraphs: [
      `You can see and correct most of your account information in Settings. For anything else, or to complain about how we have handled your information, email ${LEGAL.email}. We will answer within 30 days. If you are not satisfied with our answer, you can complain to the Office of the Australian Information Commissioner at oaic.gov.au.`,
    ] },
    { id: "changes", title: "Changes to this policy", paragraphs: [
      "When we change this policy we will update the date at the top. If a change is significant, we will tell account holders by email or in the product before it takes effect.",
    ] },
  ],
};

export const termsOfService: LegalDocument = {
  title: "Terms of service",
  intro: [
    `These terms are an agreement between ${who} ("we", "us") and the business that creates a ${LEGAL.product} workspace (the "provider", "you"). Each person the provider gives access to must also follow the parts of these terms about using the service.`,
    "By creating a workspace, or using VivaWorkbench, you agree to these terms. If you are agreeing for a business, you confirm you are allowed to bind it.",
  ],
  sections: [
    { id: "service", title: "The service", paragraphs: [
      "VivaWorkbench is online software for running an NDIS provider: participants, rostering, the workforce, shift notes, incidents, finance, recruitment and related work, on the web and in a phone app. We may improve, change or remove features over time. If we remove something you rely on, we will tell you in advance where we reasonably can.",
    ] },
    { id: "accounts", title: "Accounts and access", points: [
      "You decide who has access to your workspace and what each person can do. You are responsible for what happens under your workspace's accounts.",
      "Everyone must keep their sign-in to themselves and tell you, and us, if they think someone else has used it.",
      "Each person needs their own sign-in. One sign-in can belong to several businesses, and each business sees only its own information.",
    ] },
    { id: "data", title: "Your data", paragraphs: [
      "You own the information you put into VivaWorkbench. You give us permission to store, process and show it as needed to run the service for you, including through the providers listed in our privacy policy.",
      "You are responsible for having a lawful basis to collect and use that information, including any consent from participants, workers and candidates, and for the accuracy of what you enter. You can export your data while you use the service and for 90 days after you stop.",
    ] },
    { id: "your-obligations", title: "Your obligations as a provider", paragraphs: [
      "VivaWorkbench helps you do the work. It does not take on your responsibilities. You remain responsible for meeting the NDIS Practice Standards and the NDIS Code of Conduct, reporting incidents to the NDIS Quality and Safeguards Commission on time, making correct claims through the NDIS, and paying your workers correctly. VivaWorkbench is not certified payroll, accounting or tax software, and it does not give clinical, legal or financial advice.",
    ] },
    { id: "ai", title: "AI features", paragraphs: [
      "AI features produce suggestions that can be incomplete or wrong. Review what they produce before you rely on it, especially anything about a participant's care, an incident, a worker's employment or a claim.",
    ] },
    { id: "fees", title: "Fees", paragraphs: [
      "Fees for the service are those shown when you sign up or agreed with us in writing. AI credits are bought in advance and used as AI features run. Prices include GST where it applies. Unless the law requires otherwise, fees already paid are not refunded. We will give you at least 30 days' notice before a price change affects you.",
    ] },
    { id: "acceptable-use", title: "Acceptable use", points: [
      "Do not use VivaWorkbench for anything unlawful, to harm or harass anyone, or to store information you have no right to hold.",
      "Do not try to get into another business's information, test or get around our security without our written permission, or overload the service.",
      "Do not copy, resell or reverse engineer the software.",
    ] },
    { id: "connected", title: "Services you connect", paragraphs: [
      "You can connect other services, such as mail, Xero, Employment Hero or Facebook lead forms. Their own terms apply to them, and we are not responsible for how they work or for changes they make.",
    ] },
    { id: "availability", title: "Availability and support", paragraphs: [
      "We work to keep VivaWorkbench available and your information safe, and to fix faults promptly, but we do not promise the service will be uninterrupted or error-free unless we have agreed a service level with you in writing. Contact us for help at the address below.",
    ] },
    { id: "ending", title: "Suspension and ending", points: [
      "You can stop using VivaWorkbench at any time.",
      "We may suspend access if there is a security risk, if these terms are seriously broken, or if fees are unpaid after we have told you and given you a reasonable time to pay.",
      "We may end the service for you with 30 days' notice, or straight away if you seriously break these terms.",
      "After the service ends you have 90 days to export your data. After that we delete it, unless the law requires us to keep it.",
    ] },
    { id: "ip", title: "Our software", paragraphs: [
      "We own VivaWorkbench and everything we build for it. If you send us ideas or feedback, we may use them without owing you anything.",
    ] },
    { id: "liability", title: "Liability", paragraphs: [
      "Nothing in these terms takes away rights you have under the Australian Consumer Law that cannot be excluded. Where the law allows us to limit our liability, it is limited to supplying the service again or paying the cost of having it supplied again.",
      "To the extent the law allows, we are not liable for indirect or consequential loss, or for lost profits, revenue or data. Our total liability to you in any 12 months is no more than the fees you paid us in that period.",
      "You are responsible for claims made against us because of information you put into VivaWorkbench without the right to do so, or because you used the service against these terms.",
    ] },
    { id: "privacy", title: "Privacy", paragraphs: [
      "Our privacy policy explains how we handle personal information and forms part of these terms.",
    ] },
    { id: "general", title: "Changes and general terms", paragraphs: [
      "We may update these terms. We will tell you at least 30 days before a change that reduces your rights takes effect; if you keep using VivaWorkbench after that, the new terms apply.",
      `These terms are governed by the laws of ${LEGAL.state}, and the courts of ${LEGAL.state} can hear any dispute about them. Notices to us go to ${LEGAL.email}; we send notices to the email address of your workspace's owner.`,
    ] },
  ],
};
