import { useEffect } from "react";
import { Link } from "react-router-dom";
import { InfiniteGridBackground } from "@/components/ui/infinite-grid-background";
import { LANDING_LOGO } from "./landingAssets";

export type LegalDocType = "privacy" | "terms" | "service";

interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  subsections?: {
    subheading: string;
    paragraphs?: string[];
    bullets?: string[];
  }[];
  afterBullets?: string[];
}

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: "1. Introduction",
    paragraphs: [
      "Welcome to Talentra AI. We value your privacy and are committed to protecting the personal information of our recruiters, candidates, visitors, and other platform users.",
      "This Privacy Policy explains how Talentra AI collects, uses, processes, stores, shares, and protects personal information when you visit our website, create an account, access our recruitment platform, or use any of our services.",
      "Talentra AI operates as an AI-powered recruitment platform designed to connect recruiters and candidates through intelligent recruitment tools and streamlined hiring workflows.",
      "By accessing or using our platform, you acknowledge that you have read and understood this Privacy Policy.",
    ],
  },
  {
    heading: "2. Information We Collect",
    paragraphs: [
      "We may collect the following categories of information depending on how you interact with our platform.",
    ],
    subsections: [
      {
        subheading: "2.1 Personal Information",
        paragraphs: ["We may collect:"],
        bullets: [
          "Full name",
          "Email address",
          "Phone number",
          "Contact information",
          "Country and location",
          "Account login credentials",
          "Profile information",
        ],
      },
      {
        subheading: "2.2 Candidate Information",
        paragraphs: ["When candidates register or apply for job opportunities, we may collect:"],
        bullets: [
          "Resume and CV documents",
          "Educational qualifications",
          "Employment history",
          "Professional experience",
          "Technical and professional skills",
          "Certifications and achievements",
          "Job preferences",
          "Assessment results",
          "Interview-related information",
          "Application history and recruitment status",
        ],
      },
      {
        subheading: "2.3 Recruiter Information",
        paragraphs: ["When recruiters or hiring teams register, we may collect:"],
        bullets: [
          "Recruiter name and contact details",
          "Company name and business information",
          "Professional designation",
          "Job posting details",
          "Recruitment requirements",
          "Candidate evaluation information",
          "Interview schedules and feedback",
          "Recruitment activity records",
        ],
      },
      {
        subheading: "2.4 Technical and Usage Information",
        paragraphs: ["When you access Talentra AI, certain technical information may be collected automatically, including:"],
        bullets: [
          "IP address",
          "Browser type and version",
          "Device information",
          "Operating system",
          "Website usage information",
          "Access timestamps",
          "Session information",
          "Cookies and similar technologies",
        ],
      },
    ],
  },
  {
    heading: "3. How We Use Your Information",
    paragraphs: ["Talentra AI may use collected information for the following purposes:"],
    bullets: [
      "To create and manage user accounts.",
      "To provide recruiter and candidate services.",
      "To publish and manage job opportunities.",
      "To process candidate applications.",
      "To support candidate screening and evaluation.",
      "To facilitate online assessments and interviews.",
      "To coordinate recruitment activities.",
      "To support candidate onboarding workflows.",
      "To provide recruitment analytics and reports.",
      "To communicate account updates, notifications, and service-related information.",
      "To improve platform functionality and user experience.",
      "To maintain platform security and prevent fraudulent activities.",
      "To comply with applicable legal and regulatory requirements.",
    ],
  },
  {
    heading: "4. AI-Powered Recruitment and Automated Processing",
    paragraphs: [
      "Talentra AI provides AI-assisted recruitment capabilities to support candidate discovery, screening, evaluation, and recruitment workflows.",
      "Depending on the features enabled, candidate information may be processed using intelligent systems to:",
    ],
    bullets: [
      "Analyse resume information.",
      "Identify relevant skills and qualifications.",
      "Support candidate-job matching.",
      "Assist with candidate screening.",
      "Organise assessment results.",
      "Generate recruitment-related insights.",
    ],
    afterBullets: [
      "AI-generated results are intended to support recruiters and hiring teams in their evaluation processes. They should not be treated as a guarantee of candidate suitability or as a substitute for independent human assessment.",
      "Recruiters remain responsible for making appropriate hiring decisions.",
    ],
  },
  {
    heading: "5. Sharing and Disclosure of Information",
    paragraphs: [
      "We may share personal information where necessary for the operation of our platform and delivery of our services.",
      "Information may be shared with:",
      "Recruiters and Hiring Teams: Candidate information may be made available to authorised recruiters when candidates apply for job opportunities or otherwise participate in recruitment activities.",
      "Candidates: Candidates may receive relevant information regarding job applications, assessments, interviews, and recruitment updates.",
      "Service Providers: We may work with trusted third-party providers supporting hosting, cloud storage, communication, analytics, security, and platform operations.",
      "Legal and Regulatory Authorities: Information may be disclosed when required by applicable laws, regulations, court orders, or lawful government requests.",
      "Business Transfers: Information may be transferred as part of a merger, acquisition, restructuring, or transfer of business assets, subject to applicable legal requirements.",
      "We do not intend to sell users' personal information as a standalone commercial product.",
    ],
  },
  {
    heading: "6. Data Protection and Security",
    paragraphs: [
      "Talentra AI takes reasonable measures to protect personal information against unauthorised access, disclosure, modification, loss, or misuse.",
      "Depending on the platform's implemented security arrangements, these measures may include:",
    ],
    bullets: [
      "Access controls and authentication.",
      "Secure data transmission.",
      "Restricted administrative access.",
      "Monitoring of platform activities.",
      "Security reviews and system maintenance.",
      "Appropriate data storage and backup practices.",
    ],
    afterBullets: [
      "However, no electronic storage system or internet transmission method can be guaranteed to be completely secure.",
    ],
  },
  {
    heading: "7. Data Retention",
    paragraphs: [
      "We retain personal information only for as long as reasonably necessary to fulfil the purposes for which it was collected, provide our services, resolve disputes, maintain business records, and comply with applicable legal requirements.",
      "When personal information is no longer required, we will take reasonable steps to delete, anonymise, or securely dispose of it, subject to applicable legal obligations.",
    ],
  },
  {
    heading: "8. International Data Transfers",
    paragraphs: [
      "Talentra AI may use third-party service providers or infrastructure located outside Singapore.",
      "Where personal information is transferred internationally, we will take appropriate measures to ensure that such transfers comply with applicable data protection requirements, including the transfer limitation obligations under Singapore's Personal Data Protection Act 2012 (PDPA).",
    ],
  },
  {
    heading: "9. Cookies and Tracking Technologies",
    paragraphs: ["Our website may use cookies and similar technologies to:"],
    bullets: [
      "Maintain user sessions.",
      "Support account authentication.",
      "Remember user preferences.",
      "Improve website performance.",
      "Understand website usage.",
      "Enhance platform security.",
    ],
    afterBullets: [
      "Users may manage cookie preferences through their browser settings. Disabling certain cookies may affect some website functionalities.",
    ],
  },
  {
    heading: "10. Your Data Protection Rights",
    paragraphs: ["Subject to applicable laws and relevant exceptions, users may have the right to:"],
    bullets: [
      "Request access to their personal information.",
      "Request corrections to inaccurate or incomplete information.",
      "Withdraw consent for certain data processing activities.",
      "Request information about how their personal data has been used or disclosed.",
      "Request account deletion, subject to applicable retention requirements.",
      "Raise concerns regarding the handling of their personal information.",
    ],
    afterBullets: [
      "To exercise these rights, please contact our Privacy or Data Protection team using the contact details provided below.",
    ],
  },
  {
    heading: "11. Third-Party Websites and Services",
    paragraphs: [
      "Our platform may contain links to external websites, services, or integrations.",
      "Talentra AI is not responsible for the privacy practices, content, or security arrangements of third-party websites. Users are encouraged to review the relevant privacy policies before sharing personal information with external services.",
    ],
  },
  {
    heading: "12. Children's Privacy",
    paragraphs: [
      "Talentra AI is designed for individuals who are legally eligible to participate in employment-related activities and use the platform.",
      "We do not knowingly collect personal information from children in violation of applicable laws. If we become aware that such information has been collected improperly, we will take appropriate steps to address it.",
    ],
  },
  {
    heading: "13. Changes to This Privacy Policy",
    paragraphs: [
      "We may update this Privacy Policy from time to time to reflect changes in our platform, business operations, technology, or legal requirements.",
      "Updated versions will be published on this page with the revised effective or updated date.",
    ],
  },
  {
    heading: "14. Contact Us",
    paragraphs: [
      "If you have questions, concerns, or requests regarding this Privacy Policy or the handling of your personal information, please contact us:",
      "Talentra AI",
      "Email: [Insert Official Privacy Email Address]",
      "Website: [Insert Official Website URL]",
      "Address: [Insert Registered Singapore Business Address]",
      'For privacy-related enquiries, please mention "Privacy Policy Enquiry" in your communication.',
    ],
  },
];

const TERMS_CONDITIONS_SECTIONS: LegalSection[] = [
  {
    heading: "1. Introduction",
    paragraphs: [
      "Welcome to Talentra AI.",
      "These Terms and Conditions govern your access to and use of the Talentra AI website, recruitment platform, applications, and associated features.",
      "Talentra AI is an AI-powered recruitment platform that provides tools for recruiters, hiring teams, and candidates to manage and participate in recruitment activities.",
      "By accessing our website, registering an account, or using our services, you agree to comply with these Terms and Conditions.",
      "If you do not agree with these terms, please discontinue using the platform.",
    ],
  },
  {
    heading: "2. Definitions",
    paragraphs: ["For the purposes of these Terms and Conditions:"],
    bullets: [
      "Platform: Refers to the Talentra AI website, applications, systems, and associated services.",
      "Company: Refers to the legal entity operating Talentra AI.",
      "User: Refers to any individual or organisation accessing or using the platform.",
      "Recruiter: Refers to an authorised individual or organisation using the platform to manage recruitment activities.",
      "Candidate: Refers to an individual seeking employment opportunities through the platform.",
      "Account: Refers to a registered user profile used to access platform features.",
      "Services: Refers to recruitment management, candidate management, AI-assisted screening, assessments, interview management, analytics, and related functionalities.",
    ],
  },
  {
    heading: "3. Eligibility and Account Registration",
    paragraphs: [
      "Users must provide accurate and complete information when registering for an account.",
      "By creating an account, you confirm that:",
    ],
    bullets: [
      "You are legally eligible to use the platform.",
      "The information you provide is accurate and up to date.",
      "You will maintain the confidentiality of your login credentials.",
      "You will not create accounts using false or misleading information.",
      "You will notify us of any suspected unauthorised account access.",
    ],
    afterBullets: [
      "Talentra AI reserves the right to restrict, suspend, or terminate accounts that violate these Terms and Conditions.",
    ],
  },
  {
    heading: "4. User Categories and Responsibilities",
    subsections: [
      {
        subheading: "4.1 Recruiters",
        paragraphs: ["Recruiters using Talentra AI agree to:"],
        bullets: [
          "Provide accurate company and recruitment information.",
          "Publish genuine and lawful job opportunities.",
          "Use candidate information only for legitimate recruitment purposes.",
          "Maintain confidentiality of candidate information.",
          "Conduct recruitment activities fairly and responsibly.",
          "Avoid discriminatory, misleading, or fraudulent hiring practices.",
          "Use assessment and evaluation tools appropriately.",
        ],
      },
      {
        subheading: "4.2 Candidates",
        paragraphs: ["Candidates using Talentra AI agree to:"],
        bullets: [
          "Provide accurate personal and professional information.",
          "Upload genuine resumes and supporting documents.",
          "Submit truthful assessment responses.",
          "Participate honestly in interviews and recruitment activities.",
          "Maintain the confidentiality of their account credentials.",
          "Avoid submitting fraudulent, misleading, or unauthorised information.",
        ],
      },
    ],
    afterBullets: [
      "Recruiters are responsible for ensuring that their job postings and recruitment practices comply with applicable employment and anti-discrimination laws. Candidates are responsible for ensuring that the information provided in their profiles and applications is accurate.",
    ],
  },
  {
    heading: "5. Acceptable Use of the Platform",
    paragraphs: ["Users agree not to:"],
    bullets: [
      "Use the platform for unlawful, fraudulent, or misleading activities.",
      "Upload malicious software or harmful files.",
      "Attempt to gain unauthorised access to platform systems.",
      "Interfere with the functionality or security of the platform.",
      "Misuse candidate or recruiter information.",
      "Copy, distribute, or exploit platform content without permission.",
      "Impersonate another individual or organisation.",
      "Use automated tools to access the platform in an unauthorised manner.",
      "Violate the intellectual property rights of others.",
    ],
    afterBullets: [
      "Talentra AI may take appropriate action against users who violate these requirements.",
    ],
  },
  {
    heading: "6. Job Postings and Recruitment Activities",
    paragraphs: [
      "Talentra AI provides tools that allow recruiters to create, publish, and manage job opportunities.",
      "However:",
    ],
    bullets: [
      "Recruiters are responsible for the accuracy of job descriptions.",
      "Talentra AI does not guarantee that a job posting will receive applications.",
      "Candidates are responsible for reviewing job requirements before applying.",
      "Talentra AI does not guarantee employment, interviews, or job placement.",
      "Final recruitment decisions remain with the relevant employer or authorised hiring team.",
    ],
    afterBullets: [
      "We reserve the right to remove job postings that violate platform policies or applicable laws.",
    ],
  },
  {
    heading: "7. User-Generated Content",
    paragraphs: [
      "Users may submit resumes, profiles, job descriptions, documents, assessment responses, interview feedback, and other content.",
      "By submitting content, you confirm that:",
    ],
    bullets: [
      "You have the necessary rights and permissions to submit it.",
      "The content does not violate applicable laws or third-party rights.",
      "The information is not intentionally false, misleading, or harmful.",
    ],
    afterBullets: [
      "Users retain ownership of their original content. However, they grant Talentra AI the limited rights necessary to host, store, process, display, and transmit that content to provide the requested platform services, subject to the Privacy Policy and applicable law.",
    ],
  },
  {
    heading: "8. Intellectual Property Rights",
    paragraphs: [
      "All intellectual property associated with the Talentra AI platform, including its branding, logos, designs, software, interface elements, text, graphics, and proprietary technologies, belongs to Talentra AI or its respective licensors.",
      "Users may not reproduce, modify, distribute, reverse engineer, or commercially exploit platform materials without prior written permission, except where permitted by applicable law.",
    ],
  },
  {
    heading: "9. Account Suspension and Termination",
    paragraphs: ["Talentra AI reserves the right to suspend, restrict, or terminate user accounts where:"],
    bullets: [
      "These Terms and Conditions are violated.",
      "Fraudulent or suspicious activities are identified.",
      "Platform security is compromised.",
      "A user engages in harmful or unlawful activities.",
      "Continued access creates legal or operational risks.",
    ],
    afterBullets: [
      "Users may request account closure by contacting the platform support team.",
      "Termination does not remove obligations that are intended to survive account closure, including confidentiality, intellectual property, and applicable liability provisions.",
    ],
  },
  {
    heading: "10. Third-Party Services",
    paragraphs: [
      "The platform may integrate with or provide access to third-party tools, services, and websites.",
      "Such services may operate under their own terms and privacy policies. Talentra AI does not control or guarantee the availability, accuracy, or performance of independent third-party services.",
    ],
  },
  {
    heading: "11. Platform Availability",
    paragraphs: [
      "We aim to maintain reliable platform availability and performance.",
      "However, Talentra AI does not guarantee uninterrupted or error-free access.",
      "Access may occasionally be affected by:",
    ],
    bullets: [
      "Scheduled maintenance.",
      "Technical issues.",
      "Software updates.",
      "Network interruptions.",
      "Security incidents.",
      "Events beyond our reasonable control.",
    ],
    afterBullets: [
      "We reserve the right to modify, suspend, or discontinue any platform feature where reasonably necessary.",
    ],
  },
  {
    heading: "12. Disclaimer",
    paragraphs: [
      "Talentra AI provides recruitment management and AI-assisted tools to support hiring activities.",
      "The platform does not guarantee:",
    ],
    bullets: [
      "Candidate selection or employment.",
      "Job placement or interview opportunities.",
      "Accuracy of all AI-generated results.",
      "Suitability of a candidate for a particular position.",
      "Recruitment outcomes or hiring success.",
    ],
    afterBullets: [
      "Users are responsible for independently reviewing information and making their own decisions.",
    ],
  },
  {
    heading: "13. Limitation of Liability",
    paragraphs: [
      "To the maximum extent permitted by applicable law, Talentra AI shall not be liable for indirect, incidental, special, or consequential losses arising from the use of the platform.",
      "This includes, where legally permissible:",
    ],
    bullets: [
      "Loss of business opportunities.",
      "Loss of profits or revenue.",
      "Loss of data.",
      "Recruitment-related disputes.",
      "Decisions made by recruiters or candidates.",
      "Temporary service interruptions.",
    ],
    afterBullets: [
      "Nothing in these Terms excludes liability that cannot legally be excluded under applicable law.",
    ],
  },
  {
    heading: "14. Indemnification",
    paragraphs: [
      "To the extent permitted by law, users agree to indemnify and hold harmless Talentra AI, its operators, employees, and authorised representatives against claims, losses, liabilities, and expenses arising from their unlawful use of the platform, violation of these Terms, or infringement of third-party rights.",
    ],
  },
  {
    heading: "15. Changes to These Terms",
    paragraphs: [
      "Talentra AI may update these Terms and Conditions periodically.",
      "Any revised version will be published on this page with an updated date. Continued use of the platform after changes take effect constitutes acceptance of the revised terms, to the extent permitted by law.",
    ],
  },
  {
    heading: "16. Governing Law and Jurisdiction",
    paragraphs: [
      "These Terms and Conditions shall be governed by the laws of Singapore.",
      "Any disputes arising from or relating to these Terms shall be subject to the jurisdiction of the competent courts of Singapore, subject to applicable mandatory legal requirements.",
    ],
  },
  {
    heading: "17. Contact Information",
    paragraphs: [
      "For questions regarding these Terms and Conditions, please contact:",
      "Talentra AI",
      "Email: [Insert Official Support Email Address]",
      "Website: [Insert Official Website URL]",
      "Address: [Insert Registered Singapore Business Address]",
    ],
  },
];

const TERMS_OF_SERVICE_SECTIONS: LegalSection[] = [
  {
    heading: "1. Overview of Services",
    paragraphs: [
      "Talentra AI provides an AI-powered recruitment management platform designed to simplify and improve the hiring experience for recruiters, hiring teams, and candidates.",
      "Our services bring multiple recruitment activities together in one centralised platform, helping users manage the hiring journey from job creation to candidate onboarding.",
      "By accessing or using Talentra AI, you agree to these Terms of Service.",
    ],
  },
  {
    heading: "2. Services Provided by Talentra AI",
    paragraphs: [
      "Depending on the account type, subscription, and available platform features, Talentra AI may provide the following services.",
    ],
    subsections: [
      {
        subheading: "2.1 Job Management",
        paragraphs: [
          "Recruiters can create, publish, edit, and manage job openings through the platform.",
          "The service allows recruiters to organise job information and monitor recruitment activities associated with individual openings.",
        ],
      },
      {
        subheading: "2.2 Candidate Management",
        paragraphs: [
          "The platform provides centralised candidate management capabilities, allowing recruiters to review candidate profiles, resumes, applications, and recruitment progress.",
          "Candidates may create and maintain their professional profiles and manage their job applications.",
        ],
      },
      {
        subheading: "2.3 AI-Powered Screening",
        paragraphs: [
          "Talentra AI offers AI-assisted screening capabilities designed to help recruiters analyse candidate information and identify potentially relevant profiles.",
          "AI-generated recommendations are intended to support recruitment workflows and do not independently establish a candidate's suitability or guarantee a hiring outcome.",
        ],
      },
      {
        subheading: "2.4 Online Assessments",
        paragraphs: [
          "Recruiters may use assessment features to evaluate candidate knowledge, skills, and capabilities.",
          "Candidates may participate in assessments as part of a recruitment process.",
          "Recruiters are responsible for determining appropriate assessment criteria and evaluating the results.",
        ],
      },
      {
        subheading: "2.5 Interview Management",
        paragraphs: [
          "The platform supports interview-related activities, including scheduling, managing interview slots, coordinating with candidates, and organising interview information.",
          "Users are responsible for providing accurate scheduling information and attending confirmed interviews.",
        ],
      },
      {
        subheading: "2.6 Candidate Onboarding",
        paragraphs: [
          "Talentra AI may provide onboarding-related workflows to help recruiters organise selected candidates' onboarding activities.",
          "The platform provides administrative support for onboarding but does not independently establish employment relationships or replace an employer's legal and contractual obligations.",
        ],
      },
      {
        subheading: "2.7 Recruitment Analytics",
        paragraphs: [
          "Recruiters may access recruitment-related information, activity reports, and insights to monitor hiring progress and evaluate recruitment workflows.",
          "Analytics are provided for informational and operational purposes and should be interpreted in the context of the information available.",
        ],
      },
    ],
  },
  {
    heading: "3. User Accounts and Access",
    paragraphs: [
      "To access certain services, users must register for an account.",
      "Talentra AI may provide separate access experiences for:",
    ],
    bullets: ["Recruiters", "Candidates", "Authorised administrators"],
    afterBullets: [
      "Users are responsible for maintaining accurate account information and protecting their login credentials.",
      "Account access must not be shared with unauthorised individuals.",
    ],
  },
  {
    heading: "4. Recruiter Service Responsibilities",
    paragraphs: ["Recruiters using the platform are responsible for:"],
    bullets: [
      "Creating accurate job descriptions.",
      "Managing job vacancies and recruitment requirements.",
      "Reviewing candidate applications.",
      "Evaluating candidate qualifications.",
      "Conducting appropriate assessments and interviews.",
      "Making fair and lawful recruitment decisions.",
      "Protecting candidate information.",
      "Communicating relevant recruitment updates.",
    ],
    afterBullets: [
      "Talentra AI acts as a technology platform supporting these activities and does not assume the recruiter's responsibility for hiring decisions.",
    ],
  },
  {
    heading: "5. Candidate Service Responsibilities",
    paragraphs: ["Candidates using Talentra AI are responsible for:"],
    bullets: [
      "Maintaining accurate profile information.",
      "Providing genuine resumes and qualifications.",
      "Applying for suitable job opportunities.",
      "Completing assigned assessments honestly.",
      "Participating in scheduled interviews.",
      "Responding to recruitment-related communications.",
      "Updating relevant personal and professional information.",
    ],
    afterBullets: [
      "Talentra AI does not guarantee that candidates will receive interview invitations, job offers, or employment opportunities.",
    ],
  },
  {
    heading: "6. AI Technology and Service Limitations",
    paragraphs: [
      "Talentra AI uses AI-assisted technologies to support recruitment activities.",
      "These technologies may assist with:",
    ],
    bullets: [
      "Resume analysis.",
      "Candidate-job matching.",
      "Skill identification.",
      "Screening support.",
      "Assessment-related insights.",
      "Recruitment analytics.",
    ],
    afterBullets: [
      "AI-generated information may occasionally be incomplete, inaccurate, or unsuitable for a particular recruitment requirement.",
      "Users must independently review AI-generated outputs before relying on them for important recruitment decisions.",
      "Talentra AI does not guarantee that AI-assisted recommendations will produce specific hiring outcomes.",
    ],
  },
  {
    heading: "7. Service Availability and Maintenance",
    paragraphs: [
      "Talentra AI aims to provide continuous access to its recruitment services.",
      "However, certain services may become temporarily unavailable due to:",
    ],
    bullets: [
      "Planned maintenance.",
      "System upgrades.",
      "Infrastructure issues.",
      "Third-party service interruptions.",
      "Network failures.",
      "Security-related restrictions.",
    ],
    afterBullets: [
      "We may modify, update, or improve our services from time to time to enhance platform performance and functionality.",
    ],
  },
  {
    heading: "8. Third-Party Integrations",
    paragraphs: [
      "Certain platform features may depend on third-party applications, infrastructure, communication providers, or external services.",
      "The availability and performance of these integrations may be subject to the respective third-party provider's terms and conditions.",
      "Talentra AI is not responsible for independent third-party service interruptions or changes outside its reasonable control.",
    ],
  },
  {
    heading: "9. Fees and Subscription Services",
    paragraphs: [
      "Certain Talentra AI features may be offered under paid plans, subscriptions, or customised business arrangements, where applicable.",
      "Where paid services are introduced:",
    ],
    bullets: [
      "Applicable fees will be communicated before purchase.",
      "Subscription conditions will be provided separately.",
      "Payment obligations will be governed by the relevant commercial agreement.",
      "Applicable cancellation and refund conditions will be communicated to users.",
    ],
    afterBullets: [
      "Unless specifically agreed otherwise in writing, access to paid features may be subject to the applicable subscription terms.",
    ],
  },
  {
    heading: "10. Data Protection and Confidentiality",
    paragraphs: [
      "Talentra AI recognises the importance of protecting candidate, recruiter, and business information.",
      "Users agree to handle information accessed through the platform responsibly and only for legitimate purposes associated with the services.",
      "The collection, use, storage, and disclosure of personal information are governed by the Talentra AI Privacy Policy and applicable data protection laws.",
      "Recruiters must not use candidate information for unrelated purposes or disclose it to unauthorised parties.",
    ],
  },
  {
    heading: "11. Service Suspension and Termination",
    paragraphs: ["Talentra AI may suspend or terminate access to services where:"],
    bullets: [
      "Users violate these Terms of Service.",
      "Unauthorised access or misuse is identified.",
      "Fraudulent activities are detected.",
      "Continued service creates security or legal risks.",
      "A service or feature is discontinued.",
    ],
    afterBullets: [
      "Users may discontinue their use of the platform and request account closure through the appropriate support channels.",
      "Any applicable outstanding payment obligations and surviving contractual responsibilities will remain enforceable.",
    ],
  },
  {
    heading: "12. Disclaimer of Warranties",
    paragraphs: [
      "Talentra AI services are provided subject to applicable laws and the conditions of the relevant service arrangements.",
      "While we aim to provide reliable and effective recruitment tools, we do not warrant that:",
    ],
    bullets: [
      "The platform will always be available without interruption.",
      "All platform information will be completely accurate.",
      "AI-generated outputs will always be suitable.",
      "Recruitment activities will result in successful placements.",
      "Every candidate will find suitable employment opportunities.",
    ],
    afterBullets: [
      "Users acknowledge that recruitment decisions involve independent assessment and evaluation.",
    ],
  },
  {
    heading: "13. Limitation of Liability",
    paragraphs: [
      "To the maximum extent permitted by applicable law, Talentra AI shall not be responsible for indirect or consequential losses arising from the use of its services.",
      "This includes losses associated with recruitment decisions, employment outcomes, candidate evaluations, service interruptions, or reliance on AI-generated recommendations.",
      "Nothing in these Terms of Service limits liability that cannot be excluded under applicable law.",
    ],
  },
  {
    heading: "14. Changes to Services and Terms",
    paragraphs: [
      "Talentra AI reserves the right to update, modify, expand, or discontinue services to support business, operational, technical, or regulatory requirements.",
      "We may also revise these Terms of Service from time to time.",
      "Revised terms will be made available through the platform or website.",
    ],
  },
  {
    heading: "15. Governing Law",
    paragraphs: [
      "These Terms of Service shall be governed by and interpreted in accordance with the laws of Singapore.",
      "Any disputes relating to the provision or use of Talentra AI services shall be handled in accordance with applicable Singapore laws and the relevant dispute resolution provisions agreed between the parties.",
    ],
  },
  {
    heading: "16. Contact and Support",
    paragraphs: [
      "For assistance, service-related enquiries, or questions regarding these Terms of Service, please contact:",
      "Talentra AI",
      "Email: [Insert Official Support Email Address]",
      "Website: [Insert Official Website URL]",
      "Address: [Insert Registered Singapore Business Address]",
      "We appreciate your trust in Talentra AI and look forward to supporting a smarter and more efficient recruitment experience.",
    ],
  },
];

const DOC_META: Record<LegalDocType, { title: string; sections: LegalSection[] }> = {
  privacy: { title: "Privacy Policy", sections: PRIVACY_SECTIONS },
  terms: { title: "Terms & Conditions", sections: TERMS_CONDITIONS_SECTIONS },
  service: { title: "Terms of Service", sections: TERMS_OF_SERVICE_SECTIONS },
};

export function LegalPage({ doc }: { doc: LegalDocType }) {
  const { title, sections } = DOC_META[doc];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [doc]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#0B1233]">
      <InfiniteGridBackground />

      <header className="sticky top-0 z-40 border-b border-[#E3E7EF] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[74px] w-full max-w-[1800px] items-center justify-between gap-4 px-6 sm:px-8 lg:px-12 xl:px-16">
          <Link to="/" className="flex shrink-0 items-center no-underline">
            <img src={LANDING_LOGO} alt="Talentra AI" className="h-[34px] w-auto sm:h-[38px]" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-full px-4 py-2 text-[14px] font-medium text-[#0B1233] no-underline transition-colors hover:bg-[#F3F5F8] hover:text-[#1477A8]"
            >
              Back to Home
            </Link>
            <Link
              to="/admin"
              className="inline-flex h-[40px] items-center gap-1.5 rounded-full bg-[#1477A8] px-5 text-[14px] font-semibold text-white no-underline shadow-sm transition-colors hover:bg-[#0F5F87]"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[960px] px-6 py-14 sm:px-8 sm:py-20">
        <div className="rounded-[24px] border border-[#E3E7EF] bg-white p-8 shadow-sm sm:p-12">
          <div className="border-b border-[#E3E7EF] pb-6">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#1477A8]">Talentra AI</p>
            <h1 className="mt-2 font-display text-[32px] font-semibold tracking-[-0.03em] text-[#0B1233] sm:text-[40px]">
              {title}
            </h1>
            <p className="mt-2 text-[14px] text-[#5B6478]">Last Updated: 21 December 2026</p>
          </div>

          <div className="mt-8 space-y-8">
            {sections.map((sec) => (
              <section key={sec.heading} className="space-y-3">
                <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#0B1233]">{sec.heading}</h2>
                {sec.paragraphs?.map((p, i) => (
                  <p key={i} className="text-[15px] leading-relaxed text-[#334155]">
                    {p}
                  </p>
                ))}
                {sec.bullets && (
                  <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-[#334155]">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
                {sec.subsections?.map((sub) => (
                  <div key={sub.subheading} className="mt-4 space-y-2 pl-1">
                    <h3 className="text-[16px] font-semibold text-[#0B1233]">{sub.subheading}</h3>
                    {sub.paragraphs?.map((p, i) => (
                      <p key={i} className="text-[15px] leading-relaxed text-[#334155]">
                        {p}
                      </p>
                    ))}
                    {sub.bullets && (
                      <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-[#334155]">
                        {sub.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                {sec.afterBullets?.map((p, i) => (
                  <p key={i} className="text-[15px] leading-relaxed text-[#334155]">
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#E3E7EF] bg-white">
        <div className="mx-auto flex w-full max-w-[1800px] flex-col items-center justify-between gap-3 px-6 py-6 text-[14px] text-[#5B6478] sm:flex-row sm:px-8 lg:px-12 xl:px-16">
          <p>© 2026 RSV Infotech Pte Ltd. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-6">
            <span>Singapore • Since 2008</span>
            <Link to="/privacy-policy" className="text-[#5B6478] no-underline hover:text-[#1477A8]">
              Privacy Policy
            </Link>
            <Link to="/terms-and-conditions" className="text-[#5B6478] no-underline hover:text-[#1477A8]">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
