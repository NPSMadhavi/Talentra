import { isValidPhoneNumber, parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";
import { EXPERIENCE_BANDS, NOTICE_PERIODS } from "../enums.js";

/**
 * Character-by-character English name validation without regular expressions.
 * Rules:
 * 1. Only English alphabetic characters (A-Z, a-z).
 * 2. No numbers (0-9).
 * 3. No special characters, hyphens (-), apostrophes ('), dots (.), underscores (_).
 * 4. No leading or trailing spaces.
 * 5. Allow single space between multiple words.
 * 6. Do not allow consecutive spaces.
 * 7. Enforces minLength and maxLength.
 */
export function validateEnglishName(
  val: unknown,
  fieldName: "First name" | "Last name",
  minLength: number,
  maxLength = 50,
): { valid: boolean; error?: string } {
  if (typeof val !== "string" || val.length === 0) {
    return { valid: false, error: `${fieldName} is required` };
  }

  // Check leading or trailing spaces
  if (val.charCodeAt(0) === 32 || val.charCodeAt(val.length - 1) === 32) {
    return { valid: false, error: `${fieldName} must not have leading or trailing spaces` };
  }

  if (val.length < minLength) {
    return {
      valid: false,
      error: `${fieldName} must be at least ${minLength} character${minLength > 1 ? "s" : ""}`,
    };
  }

  if (val.length > maxLength) {
    return { valid: false, error: `${fieldName} cannot exceed ${maxLength} characters` };
  }

  let prevWasSpace = false;
  for (let i = 0; i < val.length; i++) {
    const code = val.charCodeAt(i);

    // English uppercase: 65 ('A') to 90 ('Z')
    // English lowercase: 97 ('a') to 122 ('z')
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      prevWasSpace = false;
      continue;
    }

    // Single space between words: 32 (' ')
    if (code === 32) {
      if (prevWasSpace) {
        return { valid: false, error: `${fieldName} cannot contain consecutive spaces` };
      }
      prevWasSpace = true;
      continue;
    }

    // Specific rejection messages based on character
    if (code >= 48 && code <= 57) {
      return { valid: false, error: `${fieldName} cannot contain numbers` };
    }
    if (code === 45) {
      return { valid: false, error: `${fieldName} cannot contain hyphens` };
    }
    if (code === 39 || code === 8217 || code === 8216) {
      return { valid: false, error: `${fieldName} cannot contain apostrophes` };
    }
    if (code === 46 || code === 95) {
      return { valid: false, error: `${fieldName} cannot contain dots or underscores` };
    }

    return {
      valid: false,
      error: `${fieldName} can only contain English letters and single spaces between words`,
    };
  }

  return { valid: true };
}

/**
 * Character-by-character City validation without regular expressions.
 * Rules:
 * 1. Required, length 2 to 100 characters.
 * 2. Only English alphabetic characters and single spaces between words.
 * 3. No numbers or special characters.
 * 4. No leading or trailing spaces.
 * 5. No consecutive spaces.
 */
export function validateCity(val: unknown): { valid: boolean; error?: string } {
  if (typeof val !== "string" || val.length === 0) {
    return { valid: false, error: "Current city is required" };
  }

  if (val.charCodeAt(0) === 32 || val.charCodeAt(val.length - 1) === 32) {
    return { valid: false, error: "City must not have leading or trailing spaces" };
  }

  if (val.length < 2) {
    return { valid: false, error: "City must be at least 2 characters" };
  }

  if (val.length > 100) {
    return { valid: false, error: "City cannot exceed 100 characters" };
  }

  let prevWasSpace = false;
  for (let i = 0; i < val.length; i++) {
    const code = val.charCodeAt(i);

    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      prevWasSpace = false;
      continue;
    }

    if (code === 32) {
      if (prevWasSpace) {
        return { valid: false, error: "City cannot contain consecutive spaces" };
      }
      prevWasSpace = true;
      continue;
    }

    if (code >= 48 && code <= 57) {
      return { valid: false, error: "City cannot contain numbers" };
    }

    return {
      valid: false,
      error: "City can only contain English letters and single spaces between words",
    };
  }

  return { valid: true };
}

/**
 * Country-specific mobile number validation using libphonenumber-js.
 * Enforces exact digit constraints and country-specific error messages.
 */
export function validatePhoneNumber(val: unknown): { valid: boolean; error?: string } {
  if (typeof val !== "string" || !val.trim()) {
    return { valid: false, error: "Mobile number is required" };
  }

  const trimmed = val.trim();
  const parsed = parsePhoneNumberFromString(trimmed);
  if (!parsed) {
    return { valid: false, error: "Please enter a valid international mobile number" };
  }

  const country = parsed.country;
  const nationalDigits = parsed.nationalNumber;

  if (country === "SG") {
    if (nationalDigits.length !== 8) {
      return { valid: false, error: "Singapore mobile number must contain exactly 8 digits" };
    }
  } else if (country === "IN") {
    if (nationalDigits.length !== 10) {
      return { valid: false, error: "Indian mobile number must contain exactly 10 digits" };
    }
  } else if (country === "US" || country === "CA") {
    if (nationalDigits.length !== 10) {
      return { valid: false, error: "US/Canada mobile number must contain exactly 10 digits" };
    }
  } else if (country === "GB") {
    if (nationalDigits.length < 10 || nationalDigits.length > 11) {
      return { valid: false, error: "UK mobile number must contain 10 to 11 digits" };
    }
  }

  if (!parsed.isValid()) {
    const countryNames: Record<string, string> = {
      SG: "Singapore",
      IN: "Indian",
      US: "US",
      CA: "Canada",
      GB: "UK",
      AE: "UAE",
      AU: "Australian",
    };
    const prefix = country && countryNames[country] ? `${countryNames[country]} ` : "";
    return { valid: false, error: `Please enter a valid ${prefix}mobile number` };
  }

  return { valid: true };
}

// ── Extended candidate details (personal, address, professional, education) ──

export const GENDERS = ["MALE", "FEMALE", "NON_BINARY", "PREFER_NOT_TO_SAY"] as const;
export type GenderKey = (typeof GENDERS)[number];

export const EDUCATION_LEVELS = ["SECONDARY", "HIGHER_SECONDARY", "DIPLOMA", "BACHELORS", "MASTERS", "DOCTORATE", "CERTIFICATION", "OTHER"] as const;
export type EducationLevelKey = (typeof EDUCATION_LEVELS)[number];

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const YEAR = /^\d{4}$/;
const maxYear = () => new Date().getUTCFullYear() + 8;

/** Age in whole years on today's date for a YYYY-MM-DD birth date (UTC calendar). */
export function ageOn(ymd: string, today = new Date()): number | null {
  if (!YMD.test(ymd)) return null;
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d)) age -= 1;
  return age;
}

const optText = (max: number, label: string) => z.string().trim().max(max, `${label} must be at most ${max} characters`).nullish();
const optUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v), `${label} must be a full link starting with https://`)
    .nullish();

const yearField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .trim()
    .regex(YEAR, `${label} must be a 4-digit year`)
    .refine((v) => Number(v) >= 1950 && Number(v) <= maxYear(), `${label} is out of range`);

export const educationEntrySchema = z
  .object({
    id: z.string().max(40).optional(),
    level: z.enum(EDUCATION_LEVELS, { errorMap: () => ({ message: "Choose the level" }) }),
    degree: z.string().trim().min(2, "Enter the degree or qualification").max(120),
    fieldOfStudy: optText(120, "Field of study"),
    institution: z.string().trim().min(2, "Enter the school, college or university").max(160),
    location: optText(120, "Location"),
    startYear: yearField("Start year"),
    endYear: yearField("End year (or expected)"),
    score: optText(40, "Score"),
  })
  .refine((e) => Number(e.endYear) >= Number(e.startYear), { message: "End year can't be before the start year", path: ["endYear"] });
export type EducationEntry = z.infer<typeof educationEntrySchema>;

function profileDetailFields() {
  return {
    dateOfBirth: z
      .string()
      .trim()
      .refine((v) => {
        if (v === "") return true;
        const age = ageOn(v);
        return age !== null && age >= 15 && age <= 80;
      }, "Enter a valid date of birth (you must be at least 15)")
      .nullish(),
    gender: z.union([z.enum(GENDERS), z.literal("")], { errorMap: () => ({ message: "Choose an option" }) }).nullish(),
    addressLine: optText(200, "Address"),
    state: optText(80, "State"),
    country: optText(80, "Country"),
    postalCode: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[A-Za-z0-9 -]{3,10}$/.test(v), "Enter a valid PIN / postal code")
      .nullish(),
    currentCompany: optText(120, "Current company"),
    currentDesignation: optText(120, "Current designation"),
    skills: z.array(z.string().trim().min(1).max(60)).max(50, "Up to 50 skills").optional(),
    linkedinUrl: optUrl("LinkedIn"),
    portfolioUrl: optUrl("Portfolio"),
    education: z.array(educationEntrySchema).max(10, "Up to 10 qualifications").optional(),
  };
}

// ── Candidate username / password accounts ──

export const usernameSchema = z
  .string({ required_error: "Choose a username" })
  .trim()
  .toLowerCase()
  .min(4, "Username must be at least 4 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-z0-9][a-z0-9._-]*$/, "Use letters, numbers, dots, dashes or underscores, starting with a letter or number");

export const candidatePasswordSchema = z
  .string({ required_error: "Choose a password" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password needs at least one letter and one number");

export const candidateLoginSchema = z.object({
  /** Username or email address. */
  identifier: z.string({ required_error: "Enter your username" }).trim().toLowerCase().min(1, "Enter your username").max(254),
  password: z.string({ required_error: "Enter your password" }).min(1, "Enter your password").max(128),
});
export type CandidateLoginInput = z.infer<typeof candidateLoginSchema>;

export const candidatePasswordForgotSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1, "Enter your username or email").max(254),
});

export const candidatePasswordResetSchema = z.object({
  token: z.string().min(32).max(128),
  password: candidatePasswordSchema,
});

export const profileSchema = z.object({
  firstName: z
    .string({ required_error: "First name is required" })
    .superRefine((val, ctx) => {
      const res = validateEnglishName(val, "First name", 2, 50);
      if (!res.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: res.error,
        });
      }
    }),
  lastName: z
    .string({ required_error: "Last name is required" })
    .superRefine((val, ctx) => {
      const res = validateEnglishName(val, "Last name", 1, 50);
      if (!res.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: res.error,
        });
      }
    }),
  phone: z
    .string({ required_error: "Mobile number is required" })
    .superRefine((val, ctx) => {
      const res = validatePhoneNumber(val);
      if (!res.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: res.error,
        });
      }
    }),
  city: z
    .string({ required_error: "Current city is required" })
    .superRefine((val, ctx) => {
      const res = validateCity(val);
      if (!res.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: res.error,
        });
      }
    }),
  experience: z.enum(EXPERIENCE_BANDS).nullish(),
  noticePeriod: z.enum(NOTICE_PERIODS).nullish(),
  ...profileDetailFields(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/**
 * Candidate self-registration: just the account (name, username, email, password; no email code).
 * Personal details, education and experience are filled in later on the profile page.
 */
export const candidateAccountSchema = profileSchema.pick({ firstName: true, lastName: true }).extend({
  username: usernameSchema,
  email: z.string({ required_error: "Email is required" }).trim().toLowerCase().email("Enter a valid email address").max(254),
  password: candidatePasswordSchema,
});
export type CandidateAccountInput = z.infer<typeof candidateAccountSchema>;

/** Step 1: check the account details are free and email a 6-digit code to verify the address. */
export const candidateRegisterCodeSchema = candidateAccountSchema.pick({ firstName: true, username: true, email: true });

/** Step 2: create the account once the emailed code is entered (same screen). */
export const candidateRegisterSchema = candidateAccountSchema.extend({
  code: z
    .string({ required_error: "Enter the 6-digit code" })
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from the email"),
});
export type CandidateRegisterInput = z.infer<typeof candidateRegisterSchema>;

export const resumeSummarySchema = z.object({
  currentRole: z.string().trim().max(200).optional(),
  totalExperience: z.string().trim().max(100).optional(),
  education: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  skills: z.array(z.string().trim().min(1).max(60)).max(60).default([]),
  certifications: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
});
export type ResumeSummary = z.infer<typeof resumeSummarySchema>;

export const answerValueSchema = z.union([z.string().max(4000), z.number()]);

export const draftUpdateSchema = z.object({
  coverLetterText: z.string().trim().max(4000).nullable().optional(),
  answers: z.record(z.string(), answerValueSchema).optional(),
});
export type DraftUpdate = z.infer<typeof draftUpdateSchema>;

export const submitApplicationSchema = z.object({
  consentAccuracy: z.literal(true),
  consentPrivacy: z.literal(true),
  talentPool: z.boolean().default(false),
});
export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;
