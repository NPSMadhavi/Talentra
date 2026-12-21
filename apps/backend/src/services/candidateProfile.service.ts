import type { Candidate, Prisma } from "@verity/db";
import { EDUCATION_LEVELS, GENDERS, type EducationEntry, type GenderKey, type ProfileDto, type ProfileInput } from "@verity/shared";

/** "" and whitespace become null; undefined stays undefined (field not sent = leave unchanged). */
const clean = (v: string | null | undefined): string | null | undefined =>
  v === undefined ? undefined : v === null ? null : v.trim() || null;

const ymdToDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, 12));
};

/** Profile fields written to the Candidate row (shared by registration and profile save). */
export function candidateProfileData(input: ProfileInput) {
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  const dob = clean(input.dateOfBirth);
  const postal = clean(input.postalCode);
  const data = {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    displayName: fullName,
    phone: input.phone,
    city: input.city.trim(),
    experience: input.experience,
    noticePeriod: input.noticePeriod,
    dateOfBirth: dob === undefined ? undefined : dob === null ? null : ymdToDate(dob),
    gender: input.gender === undefined ? undefined : input.gender || null,
    addressLine: clean(input.addressLine),
    state: clean(input.state),
    country: clean(input.country),
    postalCode: postal ? postal.toUpperCase() : postal,
    currentCompany: clean(input.currentCompany),
    currentDesignation: clean(input.currentDesignation),
    skills:
      input.skills === undefined
        ? undefined
        : input.skills
            .map((s) => s.trim())
            .filter((s, i, all) => s && all.findIndex((o) => o.toLowerCase() === s.toLowerCase()) === i),
    linkedinUrl: clean(input.linkedinUrl),
    portfolioUrl: clean(input.portfolioUrl),
    education:
      input.education === undefined
        ? undefined
        : (input.education.map((e) => ({
            level: e.level,
            degree: e.degree.trim(),
            fieldOfStudy: clean(e.fieldOfStudy) ?? null,
            institution: e.institution.trim(),
            location: clean(e.location) ?? null,
            startYear: e.startYear,
            endYear: e.endYear,
            score: clean(e.score) ?? null,
          })) as Prisma.InputJsonValue),
  } satisfies Prisma.CandidateUpdateInput;
  return { data, fullName };
}

function educationOf(raw: unknown): EducationEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((e, i): EducationEntry[] => {
    if (!e || typeof e !== "object") return [];
    const r = e as Record<string, unknown>;
    const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : null);
    const level = str("level");
    return [
      {
        id: `edu-${i}`,
        level: (EDUCATION_LEVELS as readonly string[]).includes(level ?? "") ? (level as EducationEntry["level"]) : "OTHER",
        degree: str("degree") ?? "",
        fieldOfStudy: str("fieldOfStudy"),
        institution: str("institution") ?? "",
        location: str("location"),
        startYear: str("startYear") ?? "",
        endYear: str("endYear") ?? "",
        score: str("score"),
      },
    ];
  });
}

export function candidateProfileDto(p: Candidate | null): ProfileDto | null {
  if (!p) return null;
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    phone: p.phone,
    city: p.city,
    experience: p.experience,
    noticePeriod: p.noticePeriod,
    dateOfBirth: p.dateOfBirth ? p.dateOfBirth.toISOString().slice(0, 10) : null,
    gender: (GENDERS as readonly string[]).includes(p.gender ?? "") ? (p.gender as GenderKey) : null,
    addressLine: p.addressLine,
    state: p.state,
    country: p.country,
    postalCode: p.postalCode,
    currentCompany: p.currentCompany,
    currentDesignation: p.currentDesignation,
    skills: p.skills ?? [],
    linkedinUrl: p.linkedinUrl,
    portfolioUrl: p.portfolioUrl,
    education: educationOf(p.education),
  };
}
