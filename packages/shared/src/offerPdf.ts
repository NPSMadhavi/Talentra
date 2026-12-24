/**
 * Shared Executive-Grade Offer Letter Formatter, Placeholder Binder & Vector PDF-1.4 Engine.
 * Zero native/browser dependencies — runs identically in Node.js (Plesk/tsup/tsx) and browsers (Vite).
 */

export interface OfferSalaryBreakdown {
  annualCtc: number;
  monthlyCtc: number;
  basicAnnual: number;
  basicMonthly: number;
  hraAnnual: number;
  hraMonthly: number;
  specialAllowanceAnnual: number;
  specialAllowanceMonthly: number;
  grossAnnual: number;
  grossMonthly: number;
  employerPfAnnual: number;
  employerPfMonthly: number;
  gratuityAnnual: number;
  gratuityMonthly: number;
  employeePfAnnual: number;
  employeePfMonthly: number;
  professionalTaxAnnual: number;
  professionalTaxMonthly: number;
  tdsAnnual: number;
  tdsMonthly: number;
  totalDeductionsAnnual: number;
  totalDeductionsMonthly: number;
  netAnnual: number;
  netMonthly: number;
}

export interface ExecutiveOfferData {
  companyName: string;
  companyAddress?: string;
  companyEmail?: string;
  companyCin?: string;
  referenceNo?: string;
  offerDate?: string;
  offerExpiryDate?: string;
  joiningDate?: string;
  candidateName: string;
  candidateEmail: string;
  candidateAddress?: string;
  roleTitle: string;
  department?: string;
  employmentType?: string;
  workLocation?: string;
  reportingManager?: string;
  probationPeriod?: string;
  annualCtc: number | string;
  currency?: string;
  hrManagerName?: string;
  hrDesignation?: string;
  employerSignatureName?: string;
  employerSignatureTitle?: string;
  /** Optional baseline JPEG bytes for the company's authorized e-signature. */
  employerSignatureJpeg?: { bytes: Uint8Array; width: number; height: number };
  bodyText?: string;
  acceptedSignature?: string;
  acceptedAt?: string;
  /** Optional explicit override breakdown if already computed server-side */
  breakdown?: OfferSalaryBreakdown;
}

// ──────────────────────── Normalization Helpers ────────────────────────

const SMALL_WORDS = new Set(["of", "in", "at", "by", "and", "or", "for", "the", "to", "on"]);
const UPPER_ABBR = new Set(["IN", "USA", "UK", "SG", "UAE", "AP", "TS", "KA", "TN", "MH", "DL", "HR", "IT", "AI", "ML", "CIN", "LLP", "PVT", "LTD"]);

export function titleCaseLocation(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "Headquarters";
  return s
    .split(/(\s+|,\s*|\(\s*|\s*\)|\/)/)
    .map((part, idx) => {
      if (!part || /^[\s,()/]+$/.test(part)) return part;
      const upper = part.toUpperCase();
      if (UPPER_ABBR.has(upper)) return upper;
      const lower = part.toLowerCase();
      if (idx > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
}

export function parseNumericAmount(raw: number | string | null | undefined): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
  const cleaned = String(raw || "").replace(/[^0-9.]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export function formatInr(amount: number, includePrefix = true): string {
  const val = Math.round(Number(amount) || 0);
  const formatted = val.toLocaleString("en-IN");
  return includePrefix ? `INR ${formatted}` : formatted;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] || "";
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ""}`.trim();
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(" ").trim();
}

export function numberToIndianWords(raw: number): string {
  const n = Math.floor(Math.max(0, Number(raw) || 0));
  if (n === 0) return "Rupees Zero Only";
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const rest = n % 1_000;
  const parts: string[] = [];
  if (crore > 0) parts.push(`${numberToIndianWordsRaw(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));
  return `Rupees ${parts.join(" ").replace(/\s+/g, " ").trim()} Only`;
}

function numberToIndianWordsRaw(n: number): string {
  if (n < 100) return twoDigitsToWords(n);
  if (n < 1000) return threeDigitsToWords(n);
  return String(n);
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDateLong(d: Date): string {
  const day = String(d.getDate()).padStart(2, "0");
  return `${day} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function resolveOfferDate(raw?: string | null, fallbackDaysAhead = 0): string {
  const s = String(raw || "").trim();
  const now = new Date();

  const lower = s.toLowerCase();
  if (!s || /\[?\s*dd\s*\/\s*mm\s*\/\s*yyyy\s*\]?/i.test(s) || /^tbd$/i.test(s)) {
    const target = new Date(now.getTime() + fallbackDaysAhead * 86_400_000);
    return formatDateLong(target);
  }
  const nextMonthMatch = lower.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?next\s+month/);
  if (nextMonthMatch) {
    const day = Math.min(28, Math.max(1, Number(nextMonthMatch[1])));
    const target = new Date(now.getFullYear(), now.getMonth() + 1, day);
    return formatDateLong(target);
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
    return formatDateLong(parsed);
  }
  const ddmmyyyy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (ddmmyyyy) {
    const target = new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1]));
    if (!Number.isNaN(target.getTime())) return formatDateLong(target);
  }
  return s;
}

export function computeExecutiveCtcBreakdown(rawCtc: number | string): OfferSalaryBreakdown {
  const annualCtc = parseNumericAmount(rawCtc);
  const m = (v: number) => Math.round(v / 12);

  // Statutory Indian CTC breakup (Balanced Basic/HRA/Special + Employer PF + Gratuity)
  const employerPfAnnual = Math.round(Math.min(annualCtc * 0.4 * 0.12, 21_600));
  const gratuityAnnual = Math.round(annualCtc * 0.4 * 0.0481);
  const grossAnnual = Math.max(0, annualCtc - employerPfAnnual - gratuityAnnual);
  const basicAnnual = Math.round(grossAnnual * 0.5);
  const hraAnnual = Math.round(grossAnnual * 0.25);
  const specialAllowanceAnnual = Math.max(0, grossAnnual - basicAnnual - hraAnnual);

  const employeePfAnnual = employerPfAnnual;
  const professionalTaxAnnual = annualCtc >= 180_000 ? 2_400 : Math.round(annualCtc * 0.005);

  // New-regime style estimated TDS (annualized)
  const taxable = Math.max(0, grossAnnual - 75_000);
  let tdsAnnual = 0;
  if (taxable > 1_500_000) tdsAnnual = Math.round((taxable - 1_500_000) * 0.2 + 100_000);
  else if (taxable > 1_200_000) tdsAnnual = Math.round((taxable - 1_200_000) * 0.15 + 55_000);
  else if (taxable > 1_000_000) tdsAnnual = Math.round((taxable - 1_000_000) * 0.1 + 35_000);
  else if (taxable > 700_000) tdsAnnual = Math.round((taxable - 700_000) * 0.05);

  const totalDeductionsAnnual = employeePfAnnual + professionalTaxAnnual + tdsAnnual;
  const netAnnual = Math.max(0, grossAnnual - totalDeductionsAnnual);

  return {
    annualCtc,
    monthlyCtc: m(annualCtc),
    basicAnnual,
    basicMonthly: m(basicAnnual),
    hraAnnual,
    hraMonthly: m(hraAnnual),
    specialAllowanceAnnual,
    specialAllowanceMonthly: m(specialAllowanceAnnual),
    grossAnnual,
    grossMonthly: m(grossAnnual),
    employerPfAnnual,
    employerPfMonthly: m(employerPfAnnual),
    gratuityAnnual,
    gratuityMonthly: m(gratuityAnnual),
    employeePfAnnual,
    employeePfMonthly: m(employeePfAnnual),
    professionalTaxAnnual,
    professionalTaxMonthly: m(professionalTaxAnnual),
    tdsAnnual,
    tdsMonthly: m(tdsAnnual),
    totalDeductionsAnnual,
    totalDeductionsMonthly: m(totalDeductionsAnnual),
    netAnnual,
    netMonthly: m(netAnnual),
  };
}

// ──────────────────── Placeholder Binding & Text Cleanup ────────────────────

export function bindOfferPlaceholders(templateText: string, data: ExecutiveOfferData): string {
  const b = data.breakdown || computeExecutiveCtcBreakdown(data.annualCtc);
  const offerDate = resolveOfferDate(data.offerDate, 0);
  const joiningDate = resolveOfferDate(data.joiningDate, 21);
  const expiryDate = resolveOfferDate(data.offerExpiryDate, 7);
  const loc = titleCaseLocation(data.workLocation || data.candidateAddress);
  const addr = titleCaseLocation(data.candidateAddress || data.workLocation);
  const ctcStr = formatInr(b.annualCtc);
  const words = numberToIndianWords(b.annualCtc);

  const map: Record<string, string> = {
    candidateName: data.candidateName || "Candidate",
    candidateEmail: data.candidateEmail || "",
    candidateAddress: addr,
    city: addr,
    roleTitle: data.roleTitle || "Role",
    jobTitle: data.roleTitle || "Role",
    designation: data.roleTitle || "Role",
    department: data.department || "Engineering",
    employmentType: data.employmentType || "Full-Time Permanent",
    workLocation: loc,
    location: loc,
    companyName: data.companyName || "Talentra AI",
    companyAddress: data.companyAddress || "",
    companyEmail: data.companyEmail || "",
    companyCin: data.companyCin || "",
    reportingManager: data.reportingManager || "Department Head",
    probationPeriod: data.probationPeriod || "3 Months",
    offerDate,
    date: offerDate,
    offerExpiryDate: expiryDate,
    acceptanceDeadline: expiryDate,
    joiningDate,
    referenceNo: data.referenceNo || "OFFER-REF",
    annualCTC: ctcStr,
    annualCtc: ctcStr,
    monthlyGross: formatInr(b.grossMonthly),
    grossAnnual: formatInr(b.grossAnnual),
    grossMonthly: formatInr(b.grossMonthly),
    basicSalary: formatInr(b.basicMonthly),
    basicMonthly: formatInr(b.basicMonthly),
    basicAnnual: formatInr(b.basicAnnual),
    hra: formatInr(b.hraMonthly),
    hraMonthly: formatInr(b.hraMonthly),
    hraAnnual: formatInr(b.hraAnnual),
    specialAllowance: formatInr(b.specialAllowanceMonthly),
    specialAllowanceMonthly: formatInr(b.specialAllowanceMonthly),
    specialAllowanceAnnual: formatInr(b.specialAllowanceAnnual),
    employerPfGratuity: formatInr(b.employerPfAnnual + b.gratuityAnnual),
    employerPf: formatInr(b.employerPfMonthly),
    employerPfMonthly: formatInr(b.employerPfMonthly),
    employerPfAnnual: formatInr(b.employerPfAnnual),
    employeePf: formatInr(b.employeePfMonthly),
    employeePfMonthly: formatInr(b.employeePfMonthly),
    employeePfAnnual: formatInr(b.employeePfAnnual),
    professionalTax: formatInr(b.professionalTaxMonthly),
    professionalTaxMonthly: formatInr(b.professionalTaxMonthly),
    professionalTaxAnnual: formatInr(b.professionalTaxAnnual),
    tds: formatInr(b.tdsMonthly),
    tdsMonthly: formatInr(b.tdsMonthly),
    tdsAnnual: formatInr(b.tdsAnnual),
    totalDeductions: formatInr(b.totalDeductionsMonthly),
    totalDeductionsMonthly: formatInr(b.totalDeductionsMonthly),
    totalDeductionsAnnual: formatInr(b.totalDeductionsAnnual),
    monthlyNet: formatInr(b.netMonthly),
    netMonthly: formatInr(b.netMonthly),
    annualNet: formatInr(b.netAnnual),
    netAnnual: formatInr(b.netAnnual),
    amountInWords: words,
    ctcInWords: words,
    hrManagerName: data.hrManagerName || "Authorized Signatory",
    hrDesignation: data.hrDesignation || "Head of People & HR",
    ctcTable: "{{COMPENSATION_TABLE}}",
  };

  let out = String(templateText || "");

  // Replace {{token}} case-insensitively
  out = out.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    if (key in map) return map[key]!;
    const found = Object.keys(map).find((k) => k.toLowerCase() === key.toLowerCase());
    return found ? map[found]! : match;
  });

  // Replace common bracket/placeholder artifacts
  out = out.replace(/\[\s*DD\s*\/\s*MM\s*\/\s*YYYY\s*\]/gi, offerDate);
  out = out.replace(/\[\s*Page\s+\d+\s+of\s+\d+\s*\]/gi, "");
  out = out.replace(/1st\s+of\s+next\s+month/gi, joiningDate);
  out = out.replace(/I,\s*_{3,}/g, `I, ${data.candidateName}`);
  out = out.replace(/(Mr\.\/Ms\.|Dear)\s+_{2,}/gi, `$1 ${data.candidateName}`);
  out = out.replace(/INR\s*_{2,}/gi, ctcStr);
  out = out.replace(/Designation\s*:\s*_{2,}/gi, `Designation: ${data.roleTitle}`);
  out = out.replace(/Employment\s+Type\s*:\s*_{2,}/gi, `Employment Type: ${data.employmentType || "Full-Time Permanent"}`);
  out = out.replace(/Date\s*:\s*_{2,}/gi, `Date: ${offerDate}`);

  // Strip raw ASCII dashed divider lines
  out = out
    .split(/\r?\n/)
    .filter((line) => !/^\s*[-_=|]{8,}\s*$/.test(line))
    .join("\n");

  return out;
}

// ──────────────────── Helvetica Character Width Metrics ────────────────────

function charWidthRatio(ch: string, bold: boolean): number {
  if (ch === " ") return 0.278;
  if ("ilI.,:;!'|".includes(ch)) return bold ? 0.28 : 0.24;
  if ("fjt[]()".includes(ch)) return bold ? 0.36 : 0.32;
  if ("r-".includes(ch)) return 0.36;
  if ("mwMW".includes(ch)) return bold ? 0.86 : 0.82;
  if ("ABCDEFGHKLNOPQRSTUVXYZ".includes(ch)) return bold ? 0.72 : 0.68;
  if ("0123456789$#%+=".includes(ch)) return 0.56;
  return bold ? 0.56 : 0.52;
}

function measureText(text: string, fontSize: number, bold = false): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += charWidthRatio(text[i]!, bold);
  return w * fontSize;
}

function sanitizePdfText(raw: string): string {
  return String(raw || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u20B9/g, "INR ")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfEscape(text: string): string {
  return sanitizePdfText(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxWidth: number, fontSize: number, bold = false): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureText(candidate, fontSize, bold) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// ──────────────────── Executive Vector PDF-1.4 Builder ────────────────────

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 50;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_Y = PAGE_H - 52;
const BOTTOM_Y = 56;

const RGB = {
  navy: "0.063 0.125 0.420",      // #10206b
  teal: "0.082 0.439 0.561",      // #15708f
  ink: "0.078 0.129 0.239",       // #14213d
  mute: "0.353 0.404 0.490",      // #5a677d
  line: "0.840 0.878 0.918",      // #d6e0ea
  lightBg: "0.957 0.969 0.976",   // #f4f7f9
  accentBg: "0.902 0.957 0.980",  // #e6f4fa
  white: "1 1 1",
};

interface TextCmd {
  x: number;
  y: number;
  text: string;
  size: number;
  font: "/F1" | "/F2" | "/F3";
  color?: string;
  align?: "left" | "right" | "center";
  boxW?: number;
}

function drawText(cmds: string[], t: TextCmd) {
  const esc = pdfEscape(t.text);
  let x = t.x;
  if (t.align === "right" && t.boxW !== undefined) {
    x = t.x + t.boxW - measureText(sanitizePdfText(t.text), t.size, t.font === "/F1");
  } else if (t.align === "center" && t.boxW !== undefined) {
    x = t.x + (t.boxW - measureText(sanitizePdfText(t.text), t.size, t.font === "/F1")) / 2;
  }
  cmds.push(`BT ${t.color || RGB.ink} rg ${t.font} ${t.size.toFixed(1)} Tf ${x.toFixed(2)} ${t.y.toFixed(2)} Td (${esc}) Tj ET`);
}

function drawRect(cmds: string[], x: number, y: number, w: number, h: number, fill?: string, stroke?: string, lineWidth = 0.6) {
  if (fill) {
    cmds.push(`${fill} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }
  if (stroke) {
    cmds.push(`${lineWidth.toFixed(2)} w ${stroke} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
  }
}

function drawLine(cmds: string[], x1: number, y1: number, x2: number, y2: number, color = RGB.line, lineWidth = 0.6) {
  cmds.push(`${lineWidth.toFixed(2)} w ${color} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
}

function isHeadingLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 95) return false;
  if (/^ANNEXURE\s+[A-Z0-9]/i.test(t)) return true;
  if (/^\d+\.\s+[A-Z][A-Za-z &/()-]+$/.test(t)) return true;
  if (/^[A-Z][A-Z0-9 &/(),:-]{4,}$/.test(t) && !t.includes(".")) return true;
  return false;
}

export function buildExecutiveOfferPdfBytes(data: ExecutiveOfferData): Uint8Array {
  const b = data.breakdown || computeExecutiveCtcBreakdown(data.annualCtc);
  const offerDate = resolveOfferDate(data.offerDate, 0);
  const joiningDate = resolveOfferDate(data.joiningDate, 21);
  const expiryDate = resolveOfferDate(data.offerExpiryDate, 7);
  const location = titleCaseLocation(data.workLocation || data.candidateAddress);
  const address = titleCaseLocation(data.candidateAddress || data.workLocation);
  const companyName = data.companyName || "Talentra AI";
  const refNo = data.referenceNo || "OFFER-REF";
  const ctcWords = numberToIndianWords(b.annualCtc);

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = TOP_Y;

  const newPage = (isFirst = false) => {
    if (cmds.length > 0) pages.push(cmds);
    cmds = [];
    // Subtle top accent bar
    drawRect(cmds, 0, PAGE_H - 6, PAGE_W, 6, RGB.navy);
    if (isFirst) {
      // Executive Corporate Letterhead
      y = PAGE_H - 40;
      drawText(cmds, { x: MARGIN_X, y, text: companyName.toUpperCase(), size: 17, font: "/F1", color: RGB.navy });
      drawText(cmds, { x: MARGIN_X, y, text: "OFFER OF EMPLOYMENT", size: 9, font: "/F1", color: RGB.teal, align: "right", boxW: CONTENT_W });
      y -= 14;
      const metaParts = [data.companyAddress, data.companyCin ? `CIN: ${data.companyCin}` : "", data.companyEmail].filter(Boolean);
      if (metaParts.length > 0) {
        drawText(cmds, { x: MARGIN_X, y, text: metaParts.join("  |  "), size: 8, font: "/F2", color: RGB.mute });
        y -= 12;
      }
      drawText(cmds, { x: MARGIN_X, y, text: `Ref: ${refNo}`, size: 8.5, font: "/F1", color: RGB.ink });
      drawText(cmds, { x: MARGIN_X, y, text: `Date: ${offerDate}`, size: 8.5, font: "/F1", color: RGB.ink, align: "right", boxW: CONTENT_W });
      y -= 10;
      drawLine(cmds, MARGIN_X, y, PAGE_W - MARGIN_X, y, RGB.navy, 1.0);
      y -= 18;
    } else {
      y = PAGE_H - 36;
      drawText(cmds, { x: MARGIN_X, y, text: `${companyName}  |  Offer Letter - ${data.candidateName}`, size: 8, font: "/F1", color: RGB.mute });
      drawText(cmds, { x: MARGIN_X, y, text: `Ref: ${refNo}`, size: 8, font: "/F2", color: RGB.mute, align: "right", boxW: CONTENT_W });
      y -= 7;
      drawLine(cmds, MARGIN_X, y, PAGE_W - MARGIN_X, y, RGB.line, 0.6);
      y -= 20;
    }
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) newPage(false);
  };

  const renderCompensationTable = () => {
    const rows: Array<{ label: string; monthly: string; annual: string; style?: "section" | "subtotal" | "total" | "net" }> = [
      { label: "A. EARNINGS", monthly: "", annual: "", style: "section" },
      { label: "Basic Salary (50% of Gross)", monthly: formatInr(b.basicMonthly, false), annual: formatInr(b.basicAnnual, false) },
      { label: "House Rent Allowance (HRA - 25% of Gross)", monthly: formatInr(b.hraMonthly, false), annual: formatInr(b.hraAnnual, false) },
      { label: "Special Allowance", monthly: formatInr(b.specialAllowanceMonthly, false), annual: formatInr(b.specialAllowanceAnnual, false) },
      { label: "Gross Salary", monthly: formatInr(b.grossMonthly, false), annual: formatInr(b.grossAnnual, false), style: "subtotal" },
      { label: "B. EMPLOYER CONTRIBUTIONS (Included in CTC)", monthly: "", annual: "", style: "section" },
      { label: "Employer PF Contribution", monthly: formatInr(b.employerPfMonthly, false), annual: formatInr(b.employerPfAnnual, false) },
      { label: "Gratuity Provision (Statutory)", monthly: formatInr(b.gratuityMonthly, false), annual: formatInr(b.gratuityAnnual, false) },
      { label: "Total Annual Cost to Company (CTC)", monthly: formatInr(b.monthlyCtc, false), annual: formatInr(b.annualCtc, false), style: "total" },
      { label: "C. STATUTORY DEDUCTIONS", monthly: "", annual: "", style: "section" },
      { label: "Employee PF Contribution", monthly: formatInr(b.employeePfMonthly, false), annual: formatInr(b.employeePfAnnual, false) },
      { label: "Professional Tax (PT)", monthly: formatInr(b.professionalTaxMonthly, false), annual: formatInr(b.professionalTaxAnnual, false) },
      { label: "Estimated Income Tax (TDS)", monthly: formatInr(b.tdsMonthly, false), annual: formatInr(b.tdsAnnual, false) },
      { label: "Total Deductions", monthly: formatInr(b.totalDeductionsMonthly, false), annual: formatInr(b.totalDeductionsAnnual, false), style: "subtotal" },
      { label: "NET TAKE-HOME PAY (A - C)", monthly: formatInr(b.netMonthly, false), annual: formatInr(b.netAnnual, false), style: "net" },
    ];

    const headerH = 22;
    const rowH = 18;
    const totalTableH = headerH + rows.length * rowH + 22;
    ensureSpace(totalTableH);

    // Table heading
    drawText(cmds, { x: MARGIN_X, y, text: "COMPENSATION STRUCTURE (SALARY BREAKUP)", size: 10, font: "/F1", color: RGB.navy });
    y -= 10;

    const col1W = CONTENT_W * 0.56;
    const col2W = CONTENT_W * 0.22;
    const col3W = CONTENT_W * 0.22;

    // Header bar
    const hy = y - headerH;
    drawRect(cmds, MARGIN_X, hy, CONTENT_W, headerH, RGB.navy, RGB.navy, 0.6);
    drawText(cmds, { x: MARGIN_X + 8, y: hy + 7, text: "Component", size: 9, font: "/F1", color: RGB.white });
    drawText(cmds, { x: MARGIN_X + col1W, y: hy + 7, text: "Monthly (INR)", size: 9, font: "/F1", color: RGB.white, align: "right", boxW: col2W - 8 });
    drawText(cmds, { x: MARGIN_X + col1W + col2W, y: hy + 7, text: "Annual (INR)", size: 9, font: "/F1", color: RGB.white, align: "right", boxW: col3W - 8 });
    y = hy;

    rows.forEach((row, idx) => {
      const ry = y - rowH;
      const fill =
        row.style === "section"
          ? RGB.lightBg
          : row.style === "total"
            ? RGB.accentBg
            : row.style === "net"
              ? RGB.teal
              : row.style === "subtotal"
                ? RGB.lightBg
                : idx % 2 === 1
                  ? "0.985 0.990 0.995"
                  : RGB.white;
      drawRect(cmds, MARGIN_X, ry, CONTENT_W, rowH, fill, RGB.line, 0.5);
      if (row.style !== "section") {
        drawLine(cmds, MARGIN_X + col1W, ry, MARGIN_X + col1W, ry + rowH, RGB.line, 0.5);
        drawLine(cmds, MARGIN_X + col1W + col2W, ry, MARGIN_X + col1W + col2W, ry + rowH, RGB.line, 0.5);
      }
      const textColor = row.style === "net" ? RGB.white : row.style === "section" || row.style === "total" ? RGB.navy : RGB.ink;
      const font = row.style ? "/F1" : "/F2";
      drawText(cmds, { x: MARGIN_X + 8, y: ry + 5.5, text: row.label, size: 8.5, font, color: textColor });
      if (row.style !== "section") {
        drawText(cmds, { x: MARGIN_X + col1W, y: ry + 5.5, text: row.monthly, size: 8.5, font, color: textColor, align: "right", boxW: col2W - 8 });
        drawText(cmds, { x: MARGIN_X + col1W + col2W, y: ry + 5.5, text: row.annual, size: 8.5, font, color: textColor, align: "right", boxW: col3W - 8 });
      }
      y = ry;
    });

    y -= 13;
    drawText(cmds, { x: MARGIN_X, y, text: `Total Annual CTC in Words: ${ctcWords}`, size: 8.2, font: "/F1", color: RGB.mute });
    y -= 16;
  };

  const renderSignatureBlock = () => {
    const boxH = 104;
    ensureSpace(boxH + 16);
    y -= 6;
    const halfW = CONTENT_W / 2;
    const sy = y - boxH;
    drawRect(cmds, MARGIN_X, sy, CONTENT_W, boxH, RGB.lightBg, RGB.line, 0.7);
    drawLine(cmds, MARGIN_X + halfW, sy, MARGIN_X + halfW, sy + boxH, RGB.line, 0.7);

    // Left: Authorized Signatory
    const sigName = data.employerSignatureName || data.hrManagerName || "Authorized Signatory";
    const sigTitle = data.employerSignatureTitle || data.hrDesignation || "Head of People & HR";
    drawText(cmds, { x: MARGIN_X + 12, y: y - 16, text: "FOR & ON BEHALF OF COMPANY", size: 7.5, font: "/F1", color: RGB.teal });
    drawText(cmds, { x: MARGIN_X + 12, y: y - 29, text: companyName, size: 9.5, font: "/F1", color: RGB.navy });
    const sigLineY = sy + 36;
    const sigMaxW = halfW - 36;
    const sigMaxH = 30;
    if (data.employerSignatureJpeg && data.employerSignatureJpeg.bytes.length > 0) {
      const { width, height } = data.employerSignatureJpeg;
      const scale = Math.min(sigMaxW / Math.max(1, width), sigMaxH / Math.max(1, height));
      const drawW = Math.max(1, width * scale);
      const drawH = Math.max(1, height * scale);
      cmds.push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${(MARGIN_X + 12).toFixed(2)} ${(sigLineY + 3).toFixed(2)} cm /SigImg Do Q`);
    } else if (data.employerSignatureName) {
      drawText(cmds, { x: MARGIN_X + 12, y: sigLineY + 10, text: data.employerSignatureName, size: 13.5, font: "/F3", color: RGB.navy });
    }
    drawLine(cmds, MARGIN_X + 12, sigLineY, MARGIN_X + halfW - 18, sigLineY, RGB.ink, 0.6);
    drawText(cmds, { x: MARGIN_X + 12, y: sy + 23, text: sigName, size: 8.5, font: "/F1", color: RGB.ink });
    drawText(cmds, { x: MARGIN_X + 12, y: sy + 11, text: sigTitle, size: 7.8, font: "/F2", color: RGB.mute });

    // Right: Candidate Acknowledgment
    const rx = MARGIN_X + halfW + 12;
    drawText(cmds, { x: rx, y: y - 16, text: "CANDIDATE ACKNOWLEDGMENT & ACCEPTANCE", size: 7.5, font: "/F1", color: RGB.teal });
    drawText(cmds, { x: rx, y: y - 29, text: `I, ${data.candidateName}, accept this offer.`, size: 8.5, font: "/F2", color: RGB.ink });
    if (data.acceptedSignature) {
      drawText(cmds, { x: rx, y: sy + 42, text: `Signed: ${data.acceptedSignature}`, size: 9, font: "/F1", color: RGB.navy });
    }
    drawLine(cmds, rx, sy + 36, PAGE_W - MARGIN_X - 16, sy + 36, RGB.ink, 0.6);
    drawText(cmds, { x: rx, y: sy + 23, text: data.candidateName, size: 8.5, font: "/F1", color: RGB.ink });
    drawText(cmds, {
      x: rx,
      y: sy + 11,
      text: data.acceptedAt ? `Accepted: ${resolveOfferDate(data.acceptedAt, 0)}` : `Acceptance Due: ${expiryDate}`,
      size: 7.8,
      font: "/F2",
      color: RGB.mute,
    });
    y = sy - 10;
  };

  // Start Page 1
  newPage(true);

  // Clean summary metadata box
  const summaryH = 56;
  drawRect(cmds, MARGIN_X, y - summaryH, CONTENT_W, summaryH, RGB.lightBg, RGB.line, 0.6);
  const colW = CONTENT_W / 3;
  const cells = [
    ["CANDIDATE", data.candidateName, data.candidateEmail],
    ["DESIGNATION & DEPT", data.roleTitle, data.department || "Engineering"],
    ["JOINING & LOCATION", joiningDate, location],
  ];
  cells.forEach(([lbl, val, sub], i) => {
    const cx = MARGIN_X + i * colW + 10;
    drawText(cmds, { x: cx, y: y - 15, text: lbl!, size: 7, font: "/F1", color: RGB.teal });
    drawText(cmds, { x: cx, y: y - 30, text: val!, size: 9.2, font: "/F1", color: RGB.navy });
    drawText(cmds, { x: cx, y: y - 43, text: sub!, size: 7.8, font: "/F2", color: RGB.mute });
  });
  y -= summaryH + 16;

  // Prepare body text
  const rawBody =
    data.bodyText && data.bodyText.trim().length > 40
      ? data.bodyText
      : `Dear ${data.candidateName},

We are pleased to offer you the position of ${data.roleTitle} in the ${data.department || "Engineering"} department at ${companyName}, based in ${location}. Your employment type will be ${data.employmentType || "Full-Time Permanent"}, with an expected joining date of ${joiningDate}.

Your total Annual Cost to Company (CTC) will be ${formatInr(b.annualCtc)} (${ctcWords}). The detailed monthly and annual breakup is presented below.

{{COMPENSATION_TABLE}}

TERMS & CONDITIONS OF EMPLOYMENT
1. Probation & Confirmation: You will be on probation for ${data.probationPeriod || "3 Months"} from your joining date. Upon satisfactory completion, your employment will be confirmed in writing.
2. Working Hours & Policies: You will adhere to standard company working hours, information security policies, confidentiality obligations, and intellectual property assignment terms.
3. Notice Period: Either party may terminate employment by providing written notice as per company policy after confirmation.
4. Background & Document Verification: This offer is contingent upon satisfactory verification of your submitted identity, educational, and prior employment documents.
5. Offer Validity: Please review, sign, and submit your acceptance on or before ${expiryDate}.`;

  const bound = bindOfferPlaceholders(rawBody, { ...data, breakdown: b, workLocation: location, candidateAddress: address });
  const rawLines = bound.split(/\r?\n/);

  let renderedTable = false;
  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i]!;
    const trimmed = rawLine.trim();

    if (trimmed === "{{COMPENSATION_TABLE}}") {
      renderCompensationTable();
      renderedTable = true;
      continue;
    }

    // Replace tab- or pipe-separated CTC table lines in saved offer text with the styled PDF table once.
    const isTableSepLine =
      (trimmed.includes("|") && (trimmed.match(/\|/g)?.length ?? 0) >= 2) ||
      (trimmed.includes("\t") && (trimmed.match(/\t/g)?.length ?? 0) >= 2);
    if (
      isTableSepLine &&
      /Component|Basic|HRA|Special Allowance|Gross|Gratuity|Employer PF|Employee PF|Professional Tax|TDS|Total Deductions|Total Annual CTC|Net Take-Home/i.test(trimmed)
    ) {
      if (!renderedTable) {
        renderCompensationTable();
        renderedTable = true;
      }
      continue;
    }

    if (!trimmed) {
      y -= 6;
      continue;
    }

    if (isHeadingLine(trimmed)) {
      ensureSpace(34);
      y -= 8;
      drawText(cmds, { x: MARGIN_X, y, text: trimmed, size: 10.2, font: "/F1", color: RGB.navy });
      y -= 4;
      drawLine(cmds, MARGIN_X, y, PAGE_W - MARGIN_X, y, RGB.line, 0.5);
      y -= 13;
      continue;
    }

    const isBullet = /^([•\-*]|\d+\.)\s+/.test(trimmed);
    const indent = isBullet ? 12 : 0;
    const fontSize = 9.2;
    const lineH = 13.5;
    const wrapped = wrapText(trimmed, CONTENT_W - indent, fontSize, false);
    ensureSpace(wrapped.length * lineH + 2);
    for (const wl of wrapped) {
      drawText(cmds, { x: MARGIN_X + indent, y, text: wl, size: fontSize, font: "/F2", color: RGB.ink });
      y -= lineH;
    }
    y -= 2;
  }

  if (!renderedTable) {
    renderCompensationTable();
  }

  renderSignatureBlock();
  pages.push(cmds);

  // Add crisp footers with accurate Page X of Y on every page
  const totalPages = pages.length;
  pages.forEach((pCmds, idx) => {
    drawLine(pCmds, MARGIN_X, 38, PAGE_W - MARGIN_X, 38, RGB.line, 0.5);
    drawText(pCmds, {
      x: MARGIN_X,
      y: 26,
      text: `${companyName}  -  Confidential Employment Offer  (${refNo})`,
      size: 7.5,
      font: "/F2",
      color: RGB.mute,
    });
    drawText(pCmds, {
      x: MARGIN_X,
      y: 26,
      text: `Page ${idx + 1} of ${totalPages}`,
      size: 7.5,
      font: "/F1",
      color: RGB.navy,
      align: "right",
      boxW: CONTENT_W,
    });
  });

  // Assemble valid PDF-1.4 binary with exact byte offsets (binary-safe for JPEG e-signature)
  const enc = new TextEncoder();
  const pageCount = pages.length;
  const sigImg = data.employerSignatureJpeg && data.employerSignatureJpeg.bytes.length > 0 ? data.employerSignatureJpeg : null;
  const fontBoldObj = 3 + pageCount;
  const fontRegObj = 4 + pageCount;
  const fontItalicObj = 5 + pageCount;
  const sigImgObj = sigImg ? 6 + pageCount : 0;
  const firstStreamObj = (sigImg ? 7 : 6) + pageCount;

  const parts: Uint8Array[] = [];
  let cursor = 0;
  const pushStr = (s: string) => {
    const b = enc.encode(s);
    parts.push(b);
    cursor += b.byteLength;
  };
  const pushBytes = (b: Uint8Array) => {
    parts.push(b);
    cursor += b.byteLength;
  };

  pushStr("%PDF-1.4\n");
  const offsets: number[] = [0];
  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i} 0 R`).join(" ");
  const xObjRes = sigImg ? ` /XObject << /SigImg ${sigImgObj} 0 R >>` : "";

  offsets.push(cursor);
  pushStr(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  offsets.push(cursor);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  for (let i = 0; i < pageCount; i++) {
    offsets.push(cursor);
    pushStr(
      `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${fontBoldObj} 0 R /F2 ${fontRegObj} 0 R /F3 ${fontItalicObj} 0 R >>${xObjRes} >> /Contents ${firstStreamObj + i} 0 R >>\nendobj\n`,
    );
  }
  offsets.push(cursor);
  pushStr(`${fontBoldObj} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`);
  offsets.push(cursor);
  pushStr(`${fontRegObj} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  offsets.push(cursor);
  pushStr(`${fontItalicObj} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-BoldItalic >>\nendobj\n`);
  if (sigImg) {
    offsets.push(cursor);
    pushStr(
      `${sigImgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${sigImg.width} /Height ${sigImg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${sigImg.bytes.byteLength} >>\nstream\n`,
    );
    pushBytes(sigImg.bytes);
    pushStr(`\nendstream\nendobj\n`);
  }
  for (let i = 0; i < pageCount; i++) {
    const streamBytes = enc.encode(pages[i]!.join("\n"));
    offsets.push(cursor);
    pushStr(`${firstStreamObj + i} 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr(`\nendstream\nendobj\n`);
  }

  const totalObjs = offsets.length - 1;
  const xrefStart = cursor;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const out = new Uint8Array(cursor);
  let writePos = 0;
  for (const part of parts) {
    out.set(part, writePos);
    writePos += part.byteLength;
  }
  return out;
}
