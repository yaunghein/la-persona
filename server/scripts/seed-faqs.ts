import { db } from '../db';
import { faq, faqSection } from '../db/schema';
import { sanitizeRichText } from '../lib/html-sanitizer';

const sections: {
  title: string;
  faqs: { question: string; answer: string }[];
}[] = [
  {
    title: 'About La Persona',
    faqs: [
      {
        question: 'What is LA PERSONA?',
        answer:
          '<p>LA PERSONA is a digital networking platform that helps people, communities and companies create a digital presence and connect more easily.</p>',
      },
      {
        question: 'Who is LA PERSONA for?',
        answer:
          '<p>LA PERSONA is designed for professionals, business owners, creators, companies and communities that want to make networking easier and more memorable.</p>',
      },
      {
        question: 'What services does LA PERSONA offer?',
        answer:
          '<p>LA PERSONA currently offers three main solutions:</p><ul><li><strong>Persona Card:</strong> Personalized digital business cards for individuals.</li><li><strong>Community Card:</strong> Event registration, QR check-in and attendee networking for communities and event organizers.</li><li><strong>Company Card:</strong> Digital identity cards for companies and teams.</li></ul>',
      },
    ],
  },
  {
    title: 'Persona Card',
    faqs: [
      {
        question: 'What is a Persona Card?',
        answer:
          '<p>A Persona Card is a personalized digital business card that brings your contact details, social media links, and professional profile together in one place.</p>',
      },
      {
        question: 'How do I share my Persona Card?',
        answer:
          '<p>You can easily share your Persona Card using your personal QR code or direct card link. Others can simply scan or open it to view your profile and connect with you.</p>',
      },
      {
        question: 'Can I customize my Persona Card?',
        answer:
          '<p>Yes. Your card reflects your personal style and professional identity, with customizable profile information and social links.</p>',
      },
      {
        question: 'Can I update my information later?',
        answer:
          '<p>Yes. You can update your contact details, role and social links through the available profile-editing features.</p>',
      },
    ],
  },
  {
    title: 'Community & Event Networking',
    faqs: [
      {
        question: 'What is a Community Card?',
        answer:
          '<p>Community Card is a digital networking solution for clubs, groups and communities. It helps community owners access community information and connect with one another.</p>',
      },
      {
        question: 'What can a Community Card do?',
        answer:
          '<p>It supports event registration, QR-based check-in and attendee networking. Available features depend on the event setup.</p>',
      },
      {
        question: 'Who can use a Community Card?',
        answer:
          '<p>Community Cards are suitable for clubs, professional networks, interest groups, event organizers and other communities.</p>',
      },
    ],
  },
  {
    title: 'Company Card',
    faqs: [
      {
        question: 'What is a Company Card?',
        answer:
          '<p>A digital identity solution that helps companies connect employees and clients through personalized digital business cards.</p>',
      },
      {
        question: 'Who can use a Company Card?',
        answer:
          '<p>Companies, SMEs, startups and organizations looking to strengthen their professional networking.</p>',
      },
    ],
  },
  {
    title: 'How It Works & Compatibility',
    faqs: [
      {
        question: 'Do recipients need to download an app?',
        answer:
          '<p>No. Your digital card opens directly in a web browser. No app installation is required.</p>',
      },
      {
        question: 'Does LA PERSONA work on iPhone and Android?',
        answer:
          '<p>Yes. Your card can be opened in a web browser on both iPhone and Android devices.</p>',
      },
      {
        question: 'Do I need an NFC card?',
        answer:
          '<p>No. You can share your Persona Card using its QR code or direct link. NFC is not required.</p>',
      },
      {
        question: 'Do I need an internet connection?',
        answer:
          '<p>Yes. An internet connection is needed to open and view the online digital card.</p>',
      },
    ],
  },
  {
    title: 'Privacy & Security',
    faqs: [
      {
        question: 'Can everyone see my personal information?',
        answer:
          '<p>Your card only displays the profile information and links you choose to include. Avoid sharing sensitive information. For details, please refer to our <a href="/privacy-policy">Privacy Policy</a>.</p>',
      },
      {
        question: 'Does LA PERSONA require my banking information?',
        answer:
          '<p>No banking information is needed to create or share a Persona Card.</p>',
      },
    ],
  },
  {
    title: 'Pricing & Renewal',
    faqs: [
      {
        question: 'How much does a Persona Card cost?',
        answer:
          '<p>For pricing details and available packages, please contact our team. Each Persona Card package includes bespoke card design, a virtual design consultation and a customized QR lock-screen wallpaper.</p>',
      },
      {
        question: 'How long is the service included?',
        answer: '<p>Your initial purchase includes one year of service.</p>',
      },
      {
        question: 'How much is the annual renewal?',
        answer:
          '<p>Annual renewal is available to keep your existing card, hosting and profile access active. Please contact our team for renewal pricing.</p>',
      },
      {
        question: 'What happens when my card is due for renewal?',
        answer:
          '<p>You can renew your service to keep your existing card and profile available. Contact our team for renewal instructions and support.</p>',
      },
    ],
  },
];

async function main() {
  const existing = await db
    .select({ id: faqSection.id })
    .from(faqSection)
    .limit(1);
  if (existing.length) {
    console.log('FAQ sections already exist, skipping.');
    return;
  }

  await db.transaction(async (tx) => {
    for (const [sectionPosition, section] of sections.entries()) {
      const [row] = await tx
        .insert(faqSection)
        .values({ title: section.title, position: sectionPosition })
        .returning({ id: faqSection.id });
      await tx.insert(faq).values(
        section.faqs.map((item, position) => ({
          sectionId: row!.id,
          question: item.question,
          answer: sanitizeRichText(item.answer)!,
          position,
        }))
      );
    }
  });

  console.log(
    `Seeded ${sections.length} FAQ sections and ${sections.reduce((n, s) => n + s.faqs.length, 0)} FAQs.`
  );
}

await main();
process.exit(0);
