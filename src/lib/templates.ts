/**
 * AutoXcloser — Smart Document & Legal Template Registry
 * 
 * Contains all 11 battle-tested agency templates, their step-by-step
 * usage guides, expert closing tips, and dynamic document generation logic.
 */

import type { CompanyProfile } from "./companyStore";
import type { Client } from "./api";

export interface TemplateField {
  id: string;
  label: string;
  type: "text" | "number" | "date" | "textarea" | "select";
  placeholder?: string;
  defaultValue: string | number;
  options?: { value: string; label: string }[];
  hint?: string;
}

export interface DocumentTemplate {
  id: string;
  title: string;
  category: "Contracts & Legal" | "Proposals & Quotes" | "Invoicing & Tax" | "Operations & Onboarding";
  badge: string;
  description: string;
  howToUse: string[];
  tips: string[];
  fields: TemplateField[];
  generate: (values: Record<string, any>, company: CompanyProfile, client?: Client | null) => string;
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  // 1. FREELANCE / AGENCY SERVICE AGREEMENT
  {
    id: "agency_contract",
    title: "Freelance & Agency Business Contract",
    category: "Contracts & Legal",
    badge: "DPDP & IP Shield",
    description: "Full service agreement protecting your IP, setting payment milestones, capping revisions, and bounding liability.",
    howToUse: [
      "Select your client from the CRM or fill their details to auto-populate the contract.",
      "Replace every variable (service description, fee, payment schedule, revision cap, and notice period).",
      "Adjust the payment schedule to mandate an advance (e.g. 50% upfront, 50% upon delivery).",
      "Both parties sign (digital e-signature or typed agreement over email is valid under the IT Act, 2000)."
    ],
    tips: [
      "Always take an advance for larger projects — it filters out non-serious clients.",
      "Cap revisions explicitly so 'one more change' doesn't become unlimited free work.",
      "Keep the IP-transfers-on-payment clause — it protects you until you're actually paid.",
      "For high-value or unusual work, have a professional legal counsel review it first."
    ],
    fields: [
      { id: "services", label: "Scope of Services", type: "textarea", defaultValue: "Design, architecture, and development of a custom AI agent workflow and CRM automation system.", placeholder: "Describe the specific work..." },
      { id: "currency", label: "Currency", type: "select", defaultValue: "INR", options: [{ value: "INR", label: "₹ INR" }, { value: "USD", label: "$ USD" }, { value: "EUR", label: "€ EUR" }, { value: "GBP", label: "£ GBP" }] },
      { id: "fee", label: "Total Fee", type: "number", defaultValue: 150000 },
      { id: "advancePercent", label: "Advance Payment (%)", type: "number", defaultValue: 50 },
      { id: "dueDays", label: "Invoice Payment Term (Days)", type: "number", defaultValue: 7 },
      { id: "revisions", label: "Revision Rounds Included", type: "number", defaultValue: 2 },
      { id: "additionalRevisionRate", label: "Hourly Rate for Extra Scope", type: "number", defaultValue: 3500 },
      { id: "deliveryTimeframe", label: "Estimated Delivery Timeline", type: "text", defaultValue: "4 weeks from receipt of advance and client assets" },
      { id: "noticeDays", label: "Termination Notice Period (Days)", type: "number", defaultValue: 14 },
      { id: "governingCity", label: "Governing Jurisdiction City", type: "text", defaultValue: "Hyderabad" },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      const clientCompany = client?.company ? ` (${client.company})` : "";
      const clientAddress = [client?.address, client?.city, client?.country].filter(Boolean).join(", ") || "[CLIENT ADDRESS]";
      const cur = vals.currency || "INR";
      const fee = vals.fee || 0;
      const adv = vals.advancePercent || 50;
      const bal = 100 - adv;

      return `FREELANCE & AGENCY SERVICE AGREEMENT

This Agreement is made on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} between:
  Service Provider: ${comp.agencyName}, ${comp.address}, ${comp.city}, ${comp.state}, ${comp.country} ("Agency")
  Client:           ${clientName}${clientCompany}, ${clientAddress} ("Client")

1. SERVICES
The Agency will provide the following services:
  ${vals.services}

2. FEES & PAYMENT
Total Fee: ${cur} ${Number(fee).toLocaleString()}
Payment Schedule:
  • ${adv}% Advance (${cur} ${Number((fee * adv) / 100).toLocaleString()}) payable to initiate work.
  • ${bal}% Balance (${cur} ${Number((fee * bal) / 100).toLocaleString()}) payable upon final milestone delivery.
Invoices are due within ${vals.dueDays || 7} days of issuance. Late payments may pause ongoing development.

3. REVISIONS & SCOPE DISCIPLINE
This fee includes up to ${vals.revisions || 2} rounds of consolidated revisions. Additional revisions or newly requested scope will be billed at ${cur} ${vals.additionalRevisionRate || 3500}/hour or via a formal written Change Order.

4. TIMELINE & CLIENT DEPENDENCIES
Estimated delivery: ${vals.deliveryTimeframe}. Delays in Client feedback or provision of essential credentials/assets automatically extend milestones by an equivalent duration.

5. INTELLECTUAL PROPERTY & AI TRANSPARENCY
Upon receipt of 100% full payment, ownership of custom bespoke deliverables transfers to the Client. Until full settlement, all prototypes, source code, and workflows remain the exclusive property of the Agency.
Pre-existing Agency frameworks, prompt libraries, and foundational tooling remain Agency background IP, licensed non-exclusively to the Client.

6. PROBABILISTIC AI OUTPUT & HUMAN OVERSIGHT
Generative AI workflows and large language models are probabilistic by nature. The Client agrees to maintain human verification for sensitive financial, legal, or mission-critical applications.

7. CONFIDENTIALITY & DATA PROTECTION (DPDP ACT / GDPR)
Each party agrees to maintain strict confidentiality of proprietary data. The Agency processes client data strictly on a local-first, isolated basis complying with privacy-by-design standards.

8. TERMINATION
Either party may terminate this Agreement with ${vals.noticeDays || 14} days' written notice. The Client shall pay for all work completed up to the date of termination.

9. GOVERNING LAW & JURISDICTION
This Agreement is governed by the laws of India, and the courts of ${vals.governingCity || comp.city} shall have exclusive jurisdiction.

SIGNED:
For ${comp.agencyName}:                      For ${clientName}:
____________________________________        ____________________________________
Authorized Signatory: ${comp.founderName}    Name & Designation
Date: ${new Date().toLocaleDateString()}                     Date: ______________________________`;
    }
  },

  // 2. PROJECT PROPOSAL
  {
    id: "project_proposal",
    title: "Project Proposal (Client Win Engine)",
    category: "Proposals & Quotes",
    badge: "Trust & Clarity",
    description: "Structured proposal designed to win trust by mirroring the client's language and clearly declaring deliverables and boundaries.",
    howToUse: [
      "Select your client and draft the 'Understanding' section in their exact words.",
      "List scope as concrete deliverables and specify exactly what is NOT included.",
      "Define clean milestones and payment terms.",
      "Send as a sleek PDF, then follow up if you don't hear back within 3 business days."
    ],
    tips: [
      "Keep it to one or two pages — clarity beats length.",
      "Always include the price; hiding it makes clients hesitate.",
      "State what's out of scope to prevent scope creep later.",
      "End with a single, easy next step."
    ],
    fields: [
      { id: "projectTitle", label: "Project Title", type: "text", defaultValue: "Autonomous Lead Generation & CRM Closing Engine" },
      { id: "understanding", label: "Strategic Understanding", type: "textarea", defaultValue: "Your agency is spending 25+ manual hours weekly qualifying cold leads and typing repeat proposals. You need a sovereign AI system that ingests incoming inquiries, qualifies buyer intent, drafts bespoke proposals, and books calls directly on your calendar." },
      { id: "deliverables", label: "Deliverables Included", type: "textarea", defaultValue: "• Custom Multi-Agent Prospecting Pipeline (Scraper + Enricher + LLM Scorer)\n• Automated CRM Integration (Real-time lead ingestion & pipeline sync)\n• Auto-drafting Proposal Bot tailored to agency service catalog\n• 1-Hour Staff Handover Call & Complete Video Documentation" },
      { id: "outOfScope", label: "Out of Scope", type: "textarea", defaultValue: "• Manual outbound cold calling\n• Paid subscription costs for third-party scrapers or LLM API tokens\n• Ongoing monthly ad management" },
      { id: "timeline", label: "Timeline & Milestones", type: "textarea", defaultValue: "Week 1: Architecture blueprint & CRM schema setup\nWeek 2: Agent builds & API integrations\nWeek 3: Live stress testing, guardrails & staff handover" },
      { id: "currency", label: "Currency", type: "select", defaultValue: "USD", options: [{ value: "USD", label: "$ USD" }, { value: "INR", label: "₹ INR" }, { value: "EUR", label: "€ EUR" }] },
      { id: "investment", label: "Total Investment", type: "number", defaultValue: 4500 },
      { id: "paymentTerms", label: "Payment Terms", type: "text", defaultValue: "50% advance to initiate architecture, 50% on live handover" },
      { id: "whyUs", label: "Why Choose Us", type: "textarea", defaultValue: "We build offline-first, sovereign AI systems that guarantee zero data leakage. Over 40+ deployed workflows delivering measurable pipeline acceleration without enterprise overhead." },
      { id: "nextStep", label: "Single Next Step", type: "text", defaultValue: "Reply 'Approved' to this proposal to lock in your onboarding slot and receive your kickoff dossier." },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      const cur = vals.currency || "USD";
      const inv = Number(vals.investment || 0).toLocaleString();

      return `PROJECT PROPOSAL: ${vals.projectTitle}

PREPARED FOR: ${clientName} ${client?.company ? `(${client.company})` : ""}
PREPARED BY:  ${comp.agencyName}
DATE:         ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}

--------------------------------------------------------------------------------
1. UNDERSTANDING & STRATEGIC GOAL
--------------------------------------------------------------------------------
${vals.understanding}

--------------------------------------------------------------------------------
2. SCOPE OF WORK & DELIVERABLES
--------------------------------------------------------------------------------
What We Will Deliver:
${vals.deliverables}

What Is NOT Included (Out of Scope):
${vals.outOfScope}

--------------------------------------------------------------------------------
3. TIMELINE & DELIVERY MILESTONES
--------------------------------------------------------------------------------
${vals.timeline}

--------------------------------------------------------------------------------
4. TOTAL INVESTMENT & PAYMENT TERMS
--------------------------------------------------------------------------------
Total Fixed Investment: ${cur} ${inv}
Payment Terms:          ${vals.paymentTerms}

--------------------------------------------------------------------------------
5. WHY WORK WITH ${comp.agencyName.toUpperCase()}
--------------------------------------------------------------------------------
${vals.whyUs}

--------------------------------------------------------------------------------
6. NEXT STEP
--------------------------------------------------------------------------------
${vals.nextStep}

Questions or tweaks needed? Simply reply to this document or contact ${comp.email}.`;
    }
  },

  // 3. CLIENT ONBOARDING CHECKLIST
  {
    id: "client_onboarding",
    title: "Client Onboarding Master Checklist",
    category: "Operations & Onboarding",
    badge: "Kickoff Protocol",
    description: "Systematic checklist ensuring no passwords, assets, or expectations are dropped during the crucial first week.",
    howToUse: [
      "Keep a master copy and run through this top to bottom for every new client engagement.",
      "Send the 'Collect from Client' section as a single clear request, never scattered messages.",
      "Tick off expectations together on the kickoff call so nothing is assumed.",
      "Deliver one small early win in week 1 to cement client confidence."
    ],
    tips: [
      "Get the advance and agreement before collecting access — it confirms commitment.",
      "Ask for a feedback turnaround commitment; slow client feedback is the #1 cause of delays.",
      "Deliver one small early win to build confidence.",
      "Never share passwords in plain email — use Bitwarden, 1Password, or a secure vault."
    ],
    fields: [
      { id: "projectName", label: "Project Name", type: "text", defaultValue: "AI CRM & Pipeline Automation" },
      { id: "kickoffDate", label: "Kickoff Call Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { id: "feedbackTurnaround", label: "Client Feedback SLA", type: "text", defaultValue: "Within 48 business hours" },
      { id: "quickWin", label: "Target Week 1 Quick Win", type: "text", defaultValue: "Live automated lead ingestion notification into private Slack channel" },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      return `NEW CLIENT ONBOARDING PROTOCOL

CLIENT:  ${clientName} ${client?.company ? `(${client.company})` : ""}
AGENCY:  ${comp.agencyName}
PROJECT: ${vals.projectName}
DATE:    ${vals.kickoffDate}

================================================================================
PHASE 1: BEFORE YOU TOUCH CODE / DESIGN
================================================================================
  [ ] Signed Business Service Agreement / Accepted Proposal on file
  [ ] Advance payment invoice cleared and confirmed in bank
  [ ] Kickoff call scheduled and calendar invites accepted

================================================================================
PHASE 2: COLLECT FROM CLIENT (SEND AS ONE SINGLE DOSSIER)
================================================================================
  [ ] Main decision maker identified + who gives final sign-off
  [ ] Concrete project goals, target metrics, and definition of 'Done'
  [ ] Brand kit received (SVG logo, color hex codes, brand typography, voice guidelines)
  [ ] Required API keys / system logins delivered via secure password manager
  [ ] Necessary training datasets, documents, or CRM sample CSV exports
  [ ] Fixed calendar dates, product launch windows, or external deadlines

================================================================================
PHASE 3: CONFIRM & SET MUTUAL EXPECTATIONS
================================================================================
  [ ] Scope and specific deliverables acknowledged (and out-of-scope boundaries noted)
  [ ] Maximum revision rounds explicitly agreed
  [ ] Primary communication channel locked (e.g. Dedicated Slack Connect / Telegram)
  [ ] Client Feedback SLA: ${vals.feedbackTurnaround}
  [ ] Milestone schedule, demo dates, and invoice release dates mapped

================================================================================
PHASE 4: SETUP AGENCY ENVIRONMENT
================================================================================
  [ ] Create client record in AutoXcloser CRM
  [ ] Initialize Project Kanban board with sprint milestones
  [ ] Setup local Git repository branch and local SQLite isolation
  [ ] Diarise first milestone check-in date

================================================================================
PHASE 5: FIRST WEEK MOMENTUM
================================================================================
  [ ] Send executive welcome note with roadmap briefing
  [ ] Confirm all access credentials verified and operational
  [ ] Deliver early momentum win: "${vals.quickWin}"`;
    }
  },

  // 4. SCOPE OF WORK (SOW)
  {
    id: "scope_of_work",
    title: "Scope of Work (SOW — Anti-Creep Document)",
    category: "Contracts & Legal",
    badge: "Dispute Defense",
    description: "Pins down exact quantities, page counts, file formats, and what falls outside the price.",
    howToUse: [
      "Complete each section for the specific project deliverable.",
      "Be concrete in Deliverables: quantities, counts, formats, and API connections.",
      "Fill the Out of Scope section honestly — it prevents more disputes than any other clause.",
      "Attach it to your contract or proposal and have the client sign it."
    ],
    tips: [
      "The Out of Scope section prevents more disputes than any other clause — don't skip it.",
      "Tie deliverables to numbers (pages, rounds, formats) so 'done' is unambiguous.",
      "State client responsibilities and feedback turnaround — their delays shouldn't become your fault.",
      "Route every new request through the formal Changes clause."
    ],
    fields: [
      { id: "projectObjective", label: "Project Objective", type: "textarea", defaultValue: "Build and deploy a local-first agentic CRM and accounting suite with automated PDF contract generation." },
      { id: "deliverable1", label: "Deliverable 1 (Concrete)", type: "text", defaultValue: "Interactive Sales Kanban Pipeline with drag-and-drop client stages" },
      { id: "deliverable2", label: "Deliverable 2 (Concrete)", type: "text", defaultValue: "Double-entry SQLite accounting ledger with GST-ready Indian and international invoices" },
      { id: "deliverable3", label: "Deliverable 3 (Concrete)", type: "text", defaultValue: "Smart Document Engine with 11 auto-branded legal and proposal templates" },
      { id: "outOfScopeList", label: "Explicitly Out of Scope", type: "textarea", defaultValue: "• Native iOS / Android mobile application development\n• Custom payment gateway license fees or third-party merchant accounts\n• Translation into non-English languages" },
      { id: "clientSlaDays", label: "Client Feedback Turnaround (Days)", type: "number", defaultValue: 3 },
      { id: "revisionRounds", label: "Revisions Allowed", type: "number", defaultValue: 2 },
      { id: "changeOrderRate", label: "Change Order Hourly Rate", type: "number", defaultValue: 4000 },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      return `SCOPE OF WORK (SOW)

PROJECT: ${vals.projectObjective.slice(0, 60)}...
CLIENT:  ${clientName} ${client?.company ? `(${client.company})` : ""}
AGENCY:  ${comp.agencyName}
DATE:    ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}

--------------------------------------------------------------------------------
1. PROJECT OBJECTIVE
--------------------------------------------------------------------------------
${vals.projectObjective}

--------------------------------------------------------------------------------
2. IN-SCOPE DELIVERABLES & ACCEPTANCE CRITERIA
--------------------------------------------------------------------------------
1. ${vals.deliverable1}
2. ${vals.deliverable2}
3. ${vals.deliverable3}

--------------------------------------------------------------------------------
3. OUT OF SCOPE (EXCLUDED)
--------------------------------------------------------------------------------
The following services are NOT included in the current project budget and will require a separate written estimate:
${vals.outOfScopeList}

--------------------------------------------------------------------------------
4. CLIENT RESPONSIBILITIES & DEPENDENCIES
--------------------------------------------------------------------------------
• Provide required brand collateral, API keys, and test data within 5 business days of kickoff.
• Provide consolidated feedback on milestone deliveries within ${vals.clientSlaDays} business days. Failure to deliver feedback within this period signifies milestone acceptance.

--------------------------------------------------------------------------------
5. REVISIONS & AMENDMENTS
--------------------------------------------------------------------------------
Included: Up to ${vals.revisionRounds} rounds of feedback per milestone.
Any work exceeding this scope or requested alterations to signed deliverables will be billed under a formal Change Order at ${comp.agencyName}'s standard rate of ₹${vals.changeOrderRate}/hour (or currency equivalent).

ACCEPTED AND AGREED:
For ${comp.agencyName}:                      For ${clientName}:
____________________________________        ____________________________________
Date: ______________________________        Date: ______________________________`;
    }
  },

  // 5. MUTUAL NDA
  {
    id: "mutual_nda",
    title: "Mutual Non-Disclosure Agreement (NDA)",
    category: "Contracts & Legal",
    badge: "Confidentiality",
    description: "Two-way non-disclosure agreement protecting both your proprietary AI frameworks and the client's internal data.",
    howToUse: [
      "Select your client to fill both parties' details and the project purpose.",
      "Set a sensible confidentiality term (standard is 1 to 3 years after project end).",
      "Both parties sign before any confidential code, business plans, or credentials change hands.",
      "Keep the executed copy safely in the AutoXcloser client drawer."
    ],
    tips: [
      "A mutual NDA is fairer and far easier to get signed than a one-sided agreement.",
      "Keep the 'Purpose' specific so the NDA isn't overly broad.",
      "Don't rely on an NDA for high-stakes business without professional review.",
      "An NDA protects confidential information — always use a Service Agreement for the work itself."
    ],
    fields: [
      { id: "purpose", label: "Purpose of Disclosure", type: "text", defaultValue: "Evaluating and executing a bespoke AI software architecture and CRM pipeline implementation." },
      { id: "termYears", label: "Confidentiality Duration (Years)", type: "number", defaultValue: 2 },
      { id: "governingCity", label: "Arbitration City", type: "text", defaultValue: "Hyderabad" },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      const clientAddress = [client?.address, client?.city, client?.country].filter(Boolean).join(", ") || "[CLIENT ADDRESS]";
      return `MUTUAL NON-DISCLOSURE AGREEMENT (NDA)

This Mutual Non-Disclosure Agreement ("Agreement") is executed on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} by and between:
  Party A: ${comp.agencyName}, located at ${comp.address}, ${comp.city}, ${comp.country}
  Party B: ${clientName} ${client?.company ? `(${client.company})` : ""}, located at ${clientAddress}
(individually a "Party" and collectively the "Parties").

1. PURPOSE
The Parties wish to disclose proprietary information to each other solely for the purpose of:
"${vals.purpose}"

2. CONFIDENTIAL INFORMATION
"Confidential Information" encompasses all technical, business, financial, code, system prompts, architecture diagrams, and client records disclosed by one Party to the other, marked or reasonably understood to be confidential.

3. OBLIGATIONS OF RECEIVING PARTY
Each Party agrees to:
  • Hold the disclosing Party's Confidential Information in strict confidence using the same degree of care it uses for its own sensitive assets (minimum reasonable care).
  • Not disclose Confidential Information to third parties without prior written consent.
  • Use the information exclusively to further the Purpose defined above.

4. EXCLUSIONS FROM CONFIDENTIALITY
These obligations do not apply to information that: (a) is or becomes publicly available through no breach; (b) was already known to the receiving Party prior to disclosure; (c) is independently developed without reference to the disclosed information; or (d) is legally compelled to be disclosed under court order.

5. DURATION
The obligations of confidentiality under this Agreement shall survive for a period of ${vals.termYears} years from the date of disclosure.

6. GOVERNING LAW & DISPUTE RESOLUTION
This Agreement is governed by the laws of India. Any disputes arising hereunder shall be resolved through arbitration under the Arbitration and Conciliation Act, 1996 in ${vals.governingCity}.

IN WITNESS WHEREOF, the Parties have executed this Mutual NDA:
Party A (${comp.agencyName}):               Party B (${clientName}):
____________________________________        ____________________________________
Authorized Signatory                        Authorized Signatory
Date: ______________________________        Date: ______________________________`;
    }
  },

  // 6. TAX INVOICE (INDIA DOMESTIC - 18% GST)
  {
    id: "tax_invoice_india",
    title: "GST Tax Invoice (India Domestic — 18%)",
    category: "Invoicing & Tax",
    badge: "GST Compliant",
    description: "Compliant domestic tax invoice with SAC 998314, CGST/SGST/IGST breakdown, PAN, and UPI/Bank details.",
    howToUse: [
      "Select client to pre-fill their GSTIN, PAN, and address.",
      "Input invoice number (GST requires consecutive unique numbering with no gaps).",
      "Check State Code to auto-split into CGST 9% + SGST 9% (intra-state) or IGST 18% (inter-state).",
      "Send immediately and attach UPI QR / bank details for instant settlement."
    ],
    tips: [
      "Use a consecutive, unique invoice number — GST rules require no gaps.",
      "Send the invoice promptly; payment countdown starts when it's in their inbox.",
      "State a clear due date and payment method to get paid faster.",
      "If you're not GST-registered, use the non-GST invoice format instead."
    ],
    fields: [
      { id: "invoiceNo", label: "Invoice Number", type: "text", defaultValue: "INV-2026-27/001" },
      { id: "issueDate", label: "Invoice Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { id: "dueDate", label: "Payment Due Date", type: "date", defaultValue: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) },
      { id: "serviceDescription", label: "Service Line Description", type: "text", defaultValue: "AI CRM Architecture & Lead Automation Engineering (Phase 1)" },
      { id: "sacCode", label: "SAC Code", type: "text", defaultValue: "998314" },
      { id: "taxableAmount", label: "Taxable Value (₹)", type: "number", defaultValue: 100000 },
      { id: "taxType", label: "Tax Classification", type: "select", defaultValue: "cgst_sgst", options: [{ value: "cgst_sgst", label: "Intra-State: CGST (9%) + SGST (9%)" }, { value: "igst", label: "Inter-State: IGST (18%)" }] },
    ],
    generate: (vals, comp, client) => {
      const amt = Number(vals.taxableAmount || 0);
      const isInter = vals.taxType === "igst";
      const cgst = isInter ? 0 : amt * 0.09;
      const sgst = isInter ? 0 : amt * 0.09;
      const igst = isInter ? amt * 0.18 : 0;
      const total = amt + cgst + sgst + igst;

      return `======================================================================
                              TAX INVOICE
======================================================================
SUPPLIER / ISSUER:                      INVOICE PARTICULARS:
${comp.agencyName}                      Invoice No: ${vals.invoiceNo}
${comp.address}                         Invoice Date: ${vals.issueDate}
${comp.city}, ${comp.state} - ${comp.postalCode}  Due Date: ${vals.dueDate}
GSTIN: ${comp.gstin}                    State: ${comp.state} (Code: ${comp.stateCode})
PAN:   ${comp.pan}                      Reverse Charge (RCM): No
Email: ${comp.email}

RECIPIENT / BILLED TO:
${client?.name || "[CLIENT NAME]"} ${client?.company ? `\n${client.company}` : ""}
${client?.address || "[CLIENT ADDRESS]"}
${client?.city || ""}, ${client?.state || ""}, India
GSTIN: ${client?.gst_number || "Unregistered Consumer"}
PAN:   ${client?.pan_number || "—"}

----------------------------------------------------------------------
S.No | Description & SAC Code           | Qty | Rate (₹)    | Amount (₹)
----------------------------------------------------------------------
01   | ${vals.serviceDescription}
     | SAC Code: ${vals.sacCode}                | 1   | ${amt.toLocaleString()} | ${amt.toLocaleString()}.00
----------------------------------------------------------------------
                                    Taxable Subtotal:  ₹ ${amt.toLocaleString()}.00
${isInter ? `                                    IGST @ 18%:        ₹ ${igst.toLocaleString()}.00` : `                                    CGST @ 9%:         ₹ ${cgst.toLocaleString()}.00\n                                    SGST @ 9%:         ₹ ${sgst.toLocaleString()}.00`}
----------------------------------------------------------------------
                                    TOTAL INVOICE:     ₹ ${total.toLocaleString()}.00
----------------------------------------------------------------------

PAYMENT INSTRUCTIONS:
• Immediate UPI: ${comp.upiId}
• Bank Transfer (NEFT/RTGS/IMPS):
    Account Name: ${comp.agencyName}
    Account No:   ${comp.bankAccountNumber}
    Bank:         ${comp.bankName}
    IFSC Code:    ${comp.bankIfsc}

For ${comp.agencyName}
${comp.authorizedSignatory}
======================================================================`;
    }
  },

  // 7. INTERNATIONAL TAX INVOICE (UNDER LUT — 0% IGST)
  {
    id: "intl_invoice_lut",
    title: "International Export Invoice (Under LUT — 0% IGST)",
    category: "Invoicing & Tax",
    badge: "0% IGST Export",
    description: "Mandatory Rule 46 declaration, active LUT ARN, SAC 998314, RBI reference rate conversion, and Wise/PayPal payment rails.",
    howToUse: [
      "File Form GST RFD-11 annually on the GST Portal to obtain your active LUT ARN.",
      "Check the daily RBI reference exchange rate and display the INR equivalent for GSTR-1 Table 6A compliance.",
      "Add your local USD/EUR Wise receiving accounts or PayPal.me / Razorpay International link.",
      "Ensure the client name on the invoice matches their payment remittance to get your e-FIRC from the bank."
    ],
    tips: [
      "SAC Code 998314 is mandatory for IT design and AI development export.",
      "The exact LUT declaration at the top is legally required by Rule 46 of CGST.",
      "Displaying the INR equivalent avoids discrepancies during annual GST audits.",
      "Always save the e-FIRA / FIRC generated by Wise, Razorpay, or PayPal for every transaction."
    ],
    fields: [
      { id: "invoiceNo", label: "Invoice Number", type: "text", defaultValue: "INV-2026-27/EXP-01" },
      { id: "issueDate", label: "Invoice Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { id: "currency", label: "Export Currency", type: "select", defaultValue: "USD", options: [{ value: "USD", label: "$ USD" }, { value: "EUR", label: "€ EUR" }, { value: "GBP", label: "£ GBP" }, { value: "AED", label: "AED" }] },
      { id: "serviceDescription", label: "Service Description", type: "text", defaultValue: "Custom AI Agent Workflow & LLM System Integration (Phase 1 Delivery)" },
      { id: "usdAmount", label: "Invoice Amount (Foreign Currency)", type: "number", defaultValue: 2500 },
      { id: "rbiExchangeRate", label: "RBI Reference Exchange Rate (1 Foreign = ₹ INR)", type: "number", defaultValue: 88.50 },
    ],
    generate: (vals, comp, client) => {
      const amt = Number(vals.usdAmount || 0);
      const rate = Number(vals.rbiExchangeRate || 88.5);
      const inrEquiv = amt * rate;
      const cur = vals.currency || "USD";

      return `======================================================================
               TAX INVOICE / EXPORT OF SERVICES UNDER LUT
======================================================================
"SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING (LUT) 
 WITHOUT PAYMENT OF INTEGRATED TAX"
LUT ARN: ${comp.lutArn} | Valid for Financial Year: ${comp.lutValidFy}

FROM (Exporter):                        INVOICE DETAILS:
${comp.agencyName}                      Invoice No: ${vals.invoiceNo}
${comp.address}                         Invoice Date: ${vals.issueDate}
${comp.city}, ${comp.state} - ${comp.postalCode}, India
GSTIN: ${comp.gstin}                    Place of Supply: Outside India (96)
PAN:   ${comp.pan}                      Reverse Charge: No
Email: ${comp.email}

BILLED TO (Overseas Client):
${client?.name || "[CLIENT COMPANY NAME]"} ${client?.company ? `\n${client.company}` : ""}
${client?.address || "[CLIENT ADDRESS]"}
${client?.city || ""}, ${client?.country || "United States of America"}

----------------------------------------------------------------------
S.No | Service Description                   | SAC    | Qty | Rate   | Total (${cur})
----------------------------------------------------------------------
01   | ${vals.serviceDescription}
     | Export of IT Services                 | 998314 | 1   | ${amt} | ${cur} ${amt.toLocaleString()}.00
----------------------------------------------------------------------
                                         Subtotal:          ${cur} ${amt.toLocaleString()}.00
                                         IGST (0% - LUT):   ${cur} 0.00
----------------------------------------------------------------------
                                         GRAND TOTAL:       ${cur} ${amt.toLocaleString()}.00
----------------------------------------------------------------------
INR EQUIVALENT FOR GST REPORTING (GSTR-1 Table 6A):
₹ ${inrEquiv.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
(Calculated at RBI Reference Rate on ${vals.issueDate}: 1 ${cur} = ₹ ${rate.toFixed(2)})

FOREIGN INWARD REMITTANCE PAYMENT INSTRUCTIONS:
• Wise Local Wire / ACH (Preferred):
    ${comp.wiseDetails}
• PayPal International:
    ${comp.paypalEmail}
• Razorpay Multi-Currency Card Link:
    ${comp.stripePaymentLink}

For ${comp.agencyName}
${comp.authorizedSignatory}
======================================================================`;
    }
  },

  // 8. INTERNATIONAL INVOICE (NON-GST REGISTERED BELOW 20 LAKHS)
  {
    id: "intl_invoice_nongst",
    title: "Export Invoice (Non-GST Agency — Below ₹20L)",
    category: "Invoicing & Tax",
    badge: "Exempt Clean Invoice",
    description: "For agencies below ₹20L turnover threshold. Complies with RBI export requirements without tax invoice labeling.",
    howToUse: [
      "Use this if your total annual revenue is below the ₹20 lakh GST registration threshold.",
      "Do NOT use the title 'Tax Invoice' or show '0% GST' anywhere.",
      "Include the threshold declaration and your PAN number.",
      "Collect and file an e-FIRC from your bank or payment gateway for every payment."
    ],
    tips: [
      "Legally, you cannot issue a 'Tax Invoice' or charge GST if you don't have a GSTIN.",
      "Payment gateway name must match your legal invoice name for smooth bank audit reconciliations.",
      "Keep all e-FIRA documents organized in AutoXcloser for income tax filing."
    ],
    fields: [
      { id: "invoiceNo", label: "Invoice Number", type: "text", defaultValue: "INV-2026/001" },
      { id: "issueDate", label: "Invoice Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { id: "currency", label: "Currency", type: "select", defaultValue: "USD", options: [{ value: "USD", label: "$ USD" }, { value: "EUR", label: "€ EUR" }, { value: "GBP", label: "£ GBP" }] },
      { id: "serviceDescription", label: "Service Description", type: "text", defaultValue: "Autonomous AI Agent Workflow Implementation & Custom API Integration" },
      { id: "amount", label: "Total Amount", type: "number", defaultValue: 2000 },
    ],
    generate: (vals, comp, client) => {
      const cur = vals.currency || "USD";
      const amt = Number(vals.amount || 0);

      return `======================================================================
                               INVOICE
======================================================================
FROM:                                   INVOICE PARTICULARS:
${comp.agencyName}                      Invoice No: ${vals.invoiceNo}
${comp.address}                         Invoice Date: ${vals.issueDate}
${comp.city}, ${comp.country}           Currency: ${cur} (${cur === 'USD' ? '$' : cur === 'EUR' ? '€' : '£'})
PAN: ${comp.pan}                        Email: ${comp.email}

BILLED TO (Overseas Client):
${client?.name || "[CLIENT COMPANY NAME]"} ${client?.company ? `\n${client.company}` : ""}
${client?.address || "[CLIENT ADDRESS]"}
${client?.country || "United States of America"}

----------------------------------------------------------------------
S.No | Service Description                       | Qty | Rate   | Total (${cur})
----------------------------------------------------------------------
01   | ${vals.serviceDescription}                | 1   | ${amt} | ${cur} ${amt.toLocaleString()}.00
----------------------------------------------------------------------
                                            GRAND TOTAL:     ${cur} ${amt.toLocaleString()}.00
----------------------------------------------------------------------

STATUTORY DECLARATION:
Supply of services for export outside India. Not registered under GST as 
aggregate annual turnover is within the statutory exemption threshold limit.

PAYMENT INSTRUCTIONS (Direct Foreign Remittance):
• Wise Business (USD Direct Wire / ACH): ${comp.wiseDetails}
• PayPal: ${comp.paypalEmail}
• International Credit Card Link: ${comp.stripePaymentLink}

For ${comp.agencyName}
${comp.founderName}
======================================================================`;
    }
  },

  // 9. FAST-CLOSE QUOTATION
  {
    id: "quotation_fast_close",
    title: "Fast-Close Project Quotation (SMB / Startups)",
    category: "Proposals & Quotes",
    badge: "Quick Turnaround",
    description: "Clear, single-price quotation designed for startups and agency partners who want an unambiguous scope breakdown.",
    howToUse: [
      "Add specific line items and prices with zero ambiguity.",
      "Set an explicit 'valid until' date (prices and resource slots expire).",
      "Send as an attached quote; convert straight into an invoice once approved."
    ],
    tips: [
      "Always set a 'valid until' date — prevents old pricing from binding you.",
      "Note whether tax is extra so totals aren't misread.",
      "Be specific in line items: '3 Custom AI Agent Workflows', not 'AI Consulting'."
    ],
    fields: [
      { id: "quoteNo", label: "Quote Number", type: "text", defaultValue: "QT-2026-104" },
      { id: "validDays", label: "Validity (Days)", type: "number", defaultValue: 7 },
      { id: "timelineWeeks", label: "Estimated Timeline (Weeks)", type: "number", defaultValue: 3 },
      { id: "item1", label: "Item 1 Scope", type: "text", defaultValue: "AI Architecture & RAG Knowledge Base Setup" },
      { id: "price1", label: "Item 1 Price", type: "number", defaultValue: 800 },
      { id: "item2", label: "Item 2 Scope", type: "text", defaultValue: "Core Multi-Agent Build & WhatsApp / CRM Integration" },
      { id: "price2", label: "Item 2 Price", type: "number", defaultValue: 1700 },
      { id: "item3", label: "Item 3 Scope", type: "text", defaultValue: "Hallucination Testing, Deployment & 1-Hr Team Handover" },
      { id: "price3", label: "Item 3 Price", type: "number", defaultValue: 500 },
      { id: "currency", label: "Currency", type: "select", defaultValue: "USD", options: [{ value: "USD", label: "$ USD" }, { value: "INR", label: "₹ INR" }] },
    ],
    generate: (vals, comp, client) => {
      const cur = vals.currency || "USD";
      const p1 = Number(vals.price1 || 0);
      const p2 = Number(vals.price2 || 0);
      const p3 = Number(vals.price3 || 0);
      const total = p1 + p2 + p3;
      const adv = total * 0.5;

      return `================================================================================
                             PROJECT QUOTATION
================================================================================
ISSUED BY:                                  PREPARED FOR:
${comp.agencyName}                          ${client?.name || "[CLIENT NAME]"}
${comp.city}, ${comp.country}               ${client?.company || "Global Client"}
Email: ${comp.email}                        Email: ${client?.email || "[CLIENT EMAIL]"}

Quote No:    ${vals.quoteNo}                Date: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
Valid Until: ${new Date(Date.now() + (vals.validDays || 7) * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}  Timeline: ${vals.timelineWeeks} Weeks

--------------------------------------------------------------------------------
DELIVERABLES & INVESTMENT BREAKDOWN
--------------------------------------------------------------------------------
Item | Deliverable & Scope Scope                                    | Price (${cur})
--------------------------------------------------------------------------------
01   | ${vals.item1}                                               | ${cur} ${p1.toLocaleString()}
02   | ${vals.item2}                                               | ${cur} ${p2.toLocaleString()}
03   | ${vals.item3}                                               | ${cur} ${p3.toLocaleString()}
--------------------------------------------------------------------------------
                                               TOTAL INVESTMENT:    ${cur} ${total.toLocaleString()}.00
--------------------------------------------------------------------------------
*Note: Third-party LLM token fees are billed directly to client's account at actuals.*

PAYMENT STRUCTURE (50 / 50 Split):
• 50% Advance (${cur} ${adv.toLocaleString()}) to confirm reservation & initiate architecture.
• 50% Balance (${cur} ${adv.toLocaleString()}) upon final verification and live handover.

INCLUDED FREE:
✓ 14 days of post-launch hypercare & prompt tuning.
✓ 100% full IP and source code transfer upon final payment.

To approve this quote, reply "Approved" to this email or sign below:
Authorized Signature: ______________________   Date: ______________________
================================================================================`;
    }
  },

  // 10. THE "EXECUTIVE WOW" PROPOSAL (ULTRA-WEALTHY & ENTERPRISE)
  {
    id: "quotation_executive_wow",
    title: "The 'Executive Wow' Proposal (Enterprise / Family Office)",
    category: "Proposals & Quotes",
    badge: "High-Ticket Anchor",
    description: "Sovereign AI blueprint for enterprise founders and family offices who buy security, privacy, and ROI over hours.",
    howToUse: [
      "Use this for founders, funded CEOs, and family offices where privacy & status matter most.",
      "Presents a two-tier price anchor ($22,000 vs. $35,000) so they choose WHICH level to buy, not WHETHER to buy.",
      "Emphasizes Zero-Data-Retention (ZDR), sovereign infrastructure, and guaranteed daily time-zone overlap.",
      "Deliver in sleek dark mode with an accompanying executive Loom video walkthrough."
    ],
    tips: [
      "Two-tier pricing anchors their perception — the lower tier feels like a no-brainer while the top tier drives high margin.",
      "Address their biggest fear upfront: data privacy, model leakage, and dealing with junior staff.",
      "Limit slot availability (e.g. 'Only 2 private builds accepted per month') to enforce exclusivity."
    ],
    fields: [
      { id: "dossierId", label: "Executive Dossier ID", type: "text", defaultValue: "EXEC-2026-889" },
      { id: "clientTitle", label: "Client Executive Title", type: "text", defaultValue: "Managing Partner & CEO" },
      { id: "bottleneck", label: "Core High-Value Bottleneck", type: "text", defaultValue: "deal-flow triage, client concierge & contract analysis" },
      { id: "hoursSaved", label: "Executive Hours Reclaimed Monthly", type: "number", defaultValue: 45 },
      { id: "systemName", label: "Bespoke System Codename", type: "text", defaultValue: "Aegis Sovereign Intelligence Suite" },
      { id: "tier1Price", label: "Tier 1 Deployment ($)", type: "number", defaultValue: 22000 },
      { id: "tier2Price", label: "Tier 2 Principal Partner ($)", type: "number", defaultValue: 35000 },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      const t1 = Number(vals.tier1Price || 22000).toLocaleString();
      const t2 = Number(vals.tier2Price || 35000).toLocaleString();

      return `================================================================================
                     PRIVATE AI ARCHITECTURE PROPOSAL
                        CONFIDENTIAL — CLIENT EYES ONLY
================================================================================
PREPARED EXCLUSIVELY FOR:                   PREPARED BY:
${clientName}, ${vals.clientTitle}          ${comp.founderName}, ${comp.founderTitle}
${client?.company || "Family Office / Enterprise"} ${comp.agencyName} — Global Sovereign AI Delivery

Dossier ID: ${vals.dossierId}               Date Issued: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
Slot Reservation: 5 Business Days           Currency: USD ($)

--------------------------------------------------------------------------------
1. STRATEGIC THESIS & ROI OBJECTIVE
--------------------------------------------------------------------------------
Your organization operates in a high-trust tier where discretion, data isolation,
and execution velocity are paramount. We will engineer a private, sovereign AI
infrastructure to automate ${vals.bottleneck}, engineered to reclaim ${vals.hoursSaved}+
executive hours monthly while safeguarding sensitive enterprise intelligence.

--------------------------------------------------------------------------------
2. BESPOKE ENGINEERING ROADMAP (6 WEEKS)
--------------------------------------------------------------------------------
PHASE I: Sovereign Data & Zero-Data-Retention (ZDR) Blueprint (Week 1)
• Air-gapped and local-first architecture — your proprietary data NEVER trains public models.
• Complete audit of internal systems, APIs, and legal compliance boundaries.

PHASE II: Multi-Agent System Engineering (Weeks 2–4)
• Custom build of ${vals.systemName}.
• Deep integration into your private CRM, executive inbox, and document vault.

PHASE III: Red-Teaming & White-Glove Deployment (Weeks 5–6)
• Adversarial stress testing, latency tuning, and strict hallucination guardrails.
• Private executive briefing & custom ROI telemetry dashboard for leadership.

--------------------------------------------------------------------------------
3. ENGAGEMENT TIERS (SELECT YOUR PARTNERSHIP LEVEL)
--------------------------------------------------------------------------------
TIER 1: BESPOKE DEPLOYMENT                  TIER 2: PRINCIPAL PARTNER (Recommended)
$${t1} USD                                   $${t2} USD
• Complete Phase I–III Custom Build         • Everything in Bespoke Deployment
• 30-Day Post-Launch Hypercare              • 90-Day Dedicated Principal Architect Retainer
• Weekly Executive Video Briefings          • Priority 4-Hour Response SLA (US/UK/UAE Hours)
                                            • Continuous Model Upgrades & Cost Optimization

--------------------------------------------------------------------------------
4. ZERO-RISK MILESTONE SCHEDULE
--------------------------------------------------------------------------------
• Tranche 1 (40% — Architecture Lock & Kickoff):       On Signing
• Tranche 2 (30% — Private Alpha Live Demonstration):  End of Week 3
• Tranche 3 (30% — Production Handover & IP Transfer): End of Week 6

--------------------------------------------------------------------------------
5. EXECUTIVE GUARANTEES
--------------------------------------------------------------------------------
1. 100% Sovereign IP Ownership: Every line of code, prompt architecture, and local
   weights transfer exclusively to you upon milestone completion.
2. Time-Zone Synchronization: Guaranteed daily overlap with your local business hours.
3. Absolute Discretion: Protected under Mutual NDA; we never list private clients
   in public case studies without express written authorization.

--------------------------------------------------------------------------------
6. AUTHORIZATION & PRIORITY ONBOARDING
--------------------------------------------------------------------------------
To preserve principal bandwidth, we accept strictly 2 private builds per month.
Select your tier below and return this executed dossier to lock your kickoff slot:

[  ] TIER 1 ($${t1} USD)             [  ] TIER 2 ($${t2} USD)

Authorized Signature: _____________________________   Date: ____________________
                      ${clientName}, ${vals.clientTitle}
================================================================================`;
    }
  },

  // 11. RETAINER AGREEMENT
  {
    id: "retainer_agreement",
    title: "Monthly Retainer Agreement (Recurring Income)",
    category: "Contracts & Legal",
    badge: "Predictable Cashflow",
    description: "Sets the monthly hours/deliverable cap, upfront billing date, rollover rules, and response SLA to prevent retainer creep.",
    howToUse: [
      "Define monthly scope precisely in hours or deliverable count.",
      "Mandate payment in advance by the 1st of each month.",
      "Decide clearly whether unused hours roll over (recommended: no rollover).",
      "Both parties sign; review scope quarterly as client needs evolve."
    ],
    tips: [
      "Cap the monthly scope in writing — it's your main defense against retainer creep.",
      "Bill in advance; a retainer's whole value is predictable upfront income.",
      "State a response SLA so the client feels the priority they're paying for.",
      "Revisit the retainer when a client consistently needs more — renegotiate rather than absorb."
    ],
    fields: [
      { id: "retainerScope", label: "Monthly Retainer Scope", type: "textarea", defaultValue: "Up to 25 hours per month of dedicated AI prompt engineering, agent maintenance, workflow optimization, and high-priority bug fixes." },
      { id: "monthlyFee", label: "Monthly Fee", type: "number", defaultValue: 2500 },
      { id: "currency", label: "Currency", type: "select", defaultValue: "USD", options: [{ value: "USD", label: "$ USD" }, { value: "INR", label: "₹ INR" }, { value: "EUR", label: "€ EUR" }] },
      { id: "minCommitmentMonths", label: "Minimum Term (Months)", type: "number", defaultValue: 3 },
      { id: "rollover", label: "Unused Hours Rollover", type: "select", defaultValue: "do not", options: [{ value: "do not", label: "Do NOT roll over (Use it or lose it)" }, { value: "do", label: "Roll over (Max 1 month)" }] },
      { id: "slaHours", label: "Response SLA (Hours)", type: "number", defaultValue: 12 },
      { id: "extraHourlyRate", label: "Rate for Hours Beyond Scope", type: "number", defaultValue: 150 },
    ],
    generate: (vals, comp, client) => {
      const clientName = client?.name || "[CLIENT NAME]";
      const cur = vals.currency || "USD";
      const fee = Number(vals.monthlyFee || 0).toLocaleString();

      return `MONTHLY RETAINER SERVICE AGREEMENT

This Retainer Agreement is executed on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} by and between:
  Provider: ${comp.agencyName}, ${comp.address}, ${comp.city}, ${comp.country} ("Agency")
  Client:   ${clientName} ${client?.company ? `(${client.company})` : ""}, ${client?.address || "[CLIENT ADDRESS]"} ("Client")

1. RETAINER SCOPE
Each calendar month, the Agency will provide:
  ${vals.retainerScope}
Any work outside this agreed scope will be quoted and billed separately.

2. RETAINER FEE & ADVANCE BILLING
Monthly Retainer Fee: ${cur} ${fee}
Payment is due in advance on or before the 1st day of each billing cycle. Ongoing support pauses if the advance invoice remains unpaid past the 5th.

3. COMMITMENT TERM
This Agreement is established for an initial minimum commitment period of ${vals.minCommitmentMonths || 3} months, and shall renew automatically on a month-to-month basis thereafter unless terminated in writing.

4. UNUSED HOURS POLICY
Unused hours or deliverables ${vals.rollover || "do not"} roll over into the subsequent month. Retainers reserve dedicated bandwidth regardless of client utilization.

5. PRIORITY RESPONSE SLA
The Agency guarantees a priority response time within ${vals.slaHours || 12} business hours for all inquiries and task requests submitted through the designated communication channel.

6. ADDITIONAL WORK / SCOPE EXPANSION
Hours exceeding the monthly retainer allocation will be agreed in writing and billed at a discounted rate of ${cur} ${vals.extraHourlyRate || 150}/hour.

7. TERMINATION
Either party may terminate this Agreement with 30 days' advance written notice, effective at the conclusion of the current paid billing cycle.

ACCEPTED AND SIGNED:
For ${comp.agencyName}:                      For ${clientName}:
____________________________________        ____________________________________
Authorized Signatory                        Authorized Signatory
Date: ______________________________        Date: ______________________________`;
    }
  },

  // 12. COMMERCIAL INVOICE (INTERNATIONAL GOODS & SERVICES EXPORT)
  {
    id: "commercial_invoice",
    title: "Commercial Invoice (International Export)",
    category: "Invoicing & Tax",
    badge: "Export Docs",
    description: "Standard commercial invoice for cross-border goods/services exports. Includes seller/buyer details, HS/SAC codes, packing, certifications, and AWB tracking.",
    howToUse: [
      "Fill in your business details as the Seller/Exporter and your client as the Buyer/Importer.",
      "Add every product or service line item with Harmonized System (HS) code, unit of measure, unit price, and total.",
      "Include packing, insurance, and miscellaneous charges in the footer to calculate the Total Invoice Value.",
      "Print, sign, and attach to your shipping documents (Airway Bill, Bill of Lading, or digital delivery confirmation)."
    ],
    tips: [
      "Always include the HS/SAC code for each line item — customs authorities require this for classification and duty calculation.",
      "Match the AWB or tracking number on this invoice to your shipping carrier's document for smooth clearance.",
      "Packing and insurance charges are part of the Total Commercial Value — don't omit them or the customs value will be understated.",
      "The signed certification at the bottom is mandatory for customs — ensure the person who signs has signing authority."
    ],
    fields: [
      { id: "invoiceNo", label: "Invoice Number", type: "text", defaultValue: "CI-2026-001" },
      { id: "invoiceDate", label: "Invoice Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { id: "poNumber", label: "Customer Reference / PO Number", type: "text", defaultValue: "PO-2026-001" },
      { id: "termsOfSale", label: "Terms of Sale (Incoterms)", type: "select", defaultValue: "FOB", options: [
        { value: "FOB", label: "FOB (Free on Board)" },
        { value: "CIF", label: "CIF (Cost, Insurance & Freight)" },
        { value: "EXW", label: "EXW (Ex Works)" },
        { value: "DDP", label: "DDP (Delivered Duty Paid)" },
        { value: "DAP", label: "DAP (Delivered at Place)" },
      ] },
      { id: "currency", label: "Currency of Settlement", type: "select", defaultValue: "USD", options: [
        { value: "USD", label: "$ USD" }, { value: "EUR", label: "€ EUR" }, { value: "GBP", label: "£ GBP" }, { value: "INR", label: "₹ INR" },
      ] },
      { id: "paymentTerms", label: "Payment Terms", type: "text", defaultValue: "Net 30 Days" },
      { id: "awbNumber", label: "AWB / Tracking Number", type: "text", defaultValue: "AWB:001-98765432", hint: "Airway Bill or Bill of Lading number" },
      { id: "item1Desc", label: "Item 1 Description", type: "text", defaultValue: "Custom AI Agent Workflow Development" },
      { id: "item1HsCode", label: "Item 1 HS/SAC Code", type: "text", defaultValue: "998314" },
      { id: "item1Qty", label: "Item 1 Quantity", type: "number", defaultValue: 1 },
      { id: "item1Unit", label: "Item 1 Unit of Measure", type: "text", defaultValue: "Service" },
      { id: "item1Price", label: "Item 1 Unit Price", type: "number", defaultValue: 5000 },
      { id: "item2Desc", label: "Item 2 Description (Optional)", type: "text", defaultValue: "" },
      { id: "item2HsCode", label: "Item 2 HS/SAC Code", type: "text", defaultValue: "" },
      { id: "item2Qty", label: "Item 2 Quantity", type: "number", defaultValue: 0 },
      { id: "item2Unit", label: "Item 2 Unit of Measure", type: "text", defaultValue: "Units" },
      { id: "item2Price", label: "Item 2 Unit Price", type: "number", defaultValue: 0 },
      { id: "packingCharges", label: "Packing / Handling Charges", type: "number", defaultValue: 0 },
      { id: "insuranceCharges", label: "Insurance Charges", type: "number", defaultValue: 0 },
      { id: "miscCharges", label: "Miscellaneous Charges", type: "number", defaultValue: 0 },
      { id: "signatoryName", label: "Authorized Signatory Name", type: "text", defaultValue: "" },
      { id: "signatoryTitle", label: "Signatory Title", type: "text", defaultValue: "Manager" },
    ],
    generate: (vals, comp, client) => {
      const cur = vals.currency || "USD";
      const sym = cur === "USD" ? "$" : cur === "EUR" ? "€" : cur === "GBP" ? "£" : "₹";
      const item1Total = (vals.item1Qty || 0) * (vals.item1Price || 0);
      const item2Total = (vals.item2Qty || 0) * (vals.item2Price || 0);
      const commercialValue = item1Total + item2Total;
      const packing = Number(vals.packingCharges || 0);
      const insurance = Number(vals.insuranceCharges || 0);
      const misc = Number(vals.miscCharges || 0);
      const totalInvoice = commercialValue + packing + insurance + misc;
      const signName = vals.signatoryName || comp.founderName;
      const signTitle = vals.signatoryTitle || "Manager";
      const clientName = client?.name || "[BUYER NAME]";
      const clientCompany = client?.company || "";
      const clientAddress = [client?.address, client?.city, client?.state, client?.country].filter(Boolean).join(", ") || "[BUYER ADDRESS]";

      let items = `QTY  | PRODUCT DESCRIPTION AND HARMONIZED CODE               | UNIT OF MEASURE | UNIT PRICE | TOTAL PRICE
---  | ---                                                     | ---             | ---        | ---
${vals.item1Qty || 1}    | ${vals.item1Desc}${vals.item1HsCode ? ` (HS: ${vals.item1HsCode})` : ""}  | ${vals.item1Unit || "Service"} | ${sym}${Number(vals.item1Price || 0).toLocaleString()} | ${sym}${item1Total.toLocaleString()}`;

      if (vals.item2Desc && vals.item2Qty > 0) {
        items += `
${vals.item2Qty}    | ${vals.item2Desc}${vals.item2HsCode ? ` (HS: ${vals.item2HsCode})` : ""}  | ${vals.item2Unit || "Units"} | ${sym}${Number(vals.item2Price || 0).toLocaleString()} | ${sym}${item2Total.toLocaleString()}`;
      }

      return `================================================================================
                              COMMERCIAL INVOICE
================================================================================

SELLER / EXPORTER:                          INVOICE PARTICULARS:
${comp.agencyName}                          Invoice Number: ${vals.invoiceNo}
${comp.address}                             Date: ${vals.invoiceDate}
${comp.city}, ${comp.state}
${comp.country}                             CUSTOMER REFERENCE NUMBER:
                                            ${vals.poNumber}

                                            TERMS OF SALE:
                                            ${vals.termsOfSale}  (${vals.invoiceDate})

BUYER / IMPORTER:                           CURRENCY OF SETTLEMENT:
${clientName}                               ${cur}
${clientCompany ? clientCompany + "\n" : ""}${clientAddress}
                                            PAYMENT TERMS: ${vals.paymentTerms}
                                            ${vals.awbNumber}

--------------------------------------------------------------------------------
${items}
--------------------------------------------------------------------------------

PACK & COMMERCIAL VALUE:
  Products / Services Subtotal:              ${sym}${commercialValue.toLocaleString()}
  Packing / Handling:                        ${sym}${packing.toLocaleString()}
  Insurance:                                 ${sym}${insurance.toLocaleString()}
  Misc Charges (ETC):                        ${sym}${misc.toLocaleString()}
  ─────────────────────────────────────────────────────────────
  TOTAL COMMERCIAL VALUE:                    ${sym}${totalInvoice.toLocaleString()}
  TOTAL INVOICE VALUE:                       ${sym}${totalInvoice.toLocaleString()}

================================================================================
CERTIFICATIONS:

I CERTIFY THAT THE STATED EXPORT PROCESS AND DESCRIPTION OF
GOODS/SERVICES ARE TRUE AND CORRECT.

SIGNED: ${signName}
TITLE:  ${signTitle}
DATE:   ${vals.invoiceDate}
================================================================================`;
    }
  }
];
