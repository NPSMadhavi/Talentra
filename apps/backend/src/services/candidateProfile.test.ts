import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOn, candidateLoginSchema, candidateRegisterSchema, profileSchema } from "@verity/shared";
import { candidateProfileData, candidateProfileDto } from "./candidateProfile.service.js";

const valid = {
  username: "Kiran.Dev",
  email: "KIRAN@Example.com",
  password: "Secret123",
  firstName: "Kiran",
  lastName: "Kumar",
  code: "123456",
};
const fullProfile = {
  firstName: "Kiran",
  lastName: "Kumar",
  phone: "+919876543210",
  city: "Hyderabad",
  dateOfBirth: "1998-04-12",
  gender: "MALE",
  education: [{ level: "BACHELORS", degree: "B.Tech", institution: "JNTU", startYear: "2016", endYear: "2020" }],
};

test("registration needs only name, username, email, password and the emailed code", () => {
  const r = candidateRegisterSchema.parse(valid);
  assert.equal(r.username, "kiran.dev");
  assert.equal(r.email, "kiran@example.com");
  assert.deepEqual(Object.keys(r).sort(), ["code", "email", "firstName", "lastName", "password", "username"]);
});

test("registration rejects weak passwords, bad usernames and missing names", () => {
  const issues = (patch: Record<string, unknown>) => {
    const r = candidateRegisterSchema.safeParse({ ...valid, ...patch });
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
  };
  assert.deepEqual(issues({ password: "abcdefgh" }), ["password"]);
  assert.deepEqual(issues({ password: "short1" }), ["password"]);
  assert.deepEqual(issues({ username: "ab" }), ["username"]);
  assert.deepEqual(issues({ username: ".kiran" }), ["username"]);
  assert.deepEqual(issues({ username: "kiran dev" }), ["username"]);
  assert.deepEqual(issues({ email: "nope" }), ["email"]);
  assert.deepEqual(issues({ firstName: "" }), ["firstName"]);
  assert.deepEqual(issues({ code: "12345" }), ["code"]);
  assert.deepEqual(issues({ code: undefined }), ["code"]);
});

test("profile page validates birth date, gender and education when given", () => {
  const issues = (patch: Record<string, unknown>) => {
    const r = profileSchema.safeParse({ ...fullProfile, ...patch });
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
  };
  assert.deepEqual(issues({}), []);
  assert.deepEqual(issues({ dateOfBirth: "2023-01-01" }), ["dateOfBirth"]);
  assert.deepEqual(issues({ dateOfBirth: "1999-02-30" }), ["dateOfBirth"]);
  assert.deepEqual(
    issues({ education: [{ ...fullProfile.education[0], startYear: "2020", endYear: "2016" }] }),
    ["education.0.endYear"],
  );
});

test("age is computed on calendar days", () => {
  const today = new Date(Date.UTC(2026, 11, 21));
  assert.equal(ageOn("2008-12-21", today), 18);
  assert.equal(ageOn("2008-12-22", today), 17);
  assert.equal(ageOn("2026-02-29", today), null);
});

test("login accepts a username or email, case-insensitively", () => {
  assert.equal(candidateLoginSchema.parse({ identifier: " Kiran.Dev ", password: "x" }).identifier, "kiran.dev");
  assert.equal(candidateLoginSchema.safeParse({ identifier: "", password: "x" }).success, false);
});

test("a partial profile save leaves the extra details untouched; empty strings clear them", () => {
  const base = profileSchema.parse({ firstName: "Kiran", lastName: "Kumar", phone: "+919876543210", city: "Pune" });
  const { data } = candidateProfileData(base);
  for (const k of ["dateOfBirth", "gender", "education", "skills", "state", "linkedinUrl"] as const) {
    assert.equal(data[k], undefined, `${k} should be left unchanged`);
  }
  const cleared = candidateProfileData(profileSchema.parse({ ...base, state: "  ", dateOfBirth: "", gender: "", skills: [] })).data;
  assert.equal(cleared.state, null);
  assert.equal(cleared.dateOfBirth, null);
  assert.equal(cleared.gender, null);
  assert.deepEqual(cleared.skills, []);
});

test("profile data round-trips to the DTO", () => {
  const input = profileSchema.parse({ ...fullProfile, skills: ["Python", " python ", "React"], postalCode: "500081" });
  const { data } = candidateProfileData(input);
  const row = {
    id: "c1", userId: "u1", tenantId: "t1", email: "kiran@example.com", createdAt: new Date(), updatedAt: new Date(),
    ...data, experience: null, noticePeriod: null,
  } as unknown as Parameters<typeof candidateProfileDto>[0];
  const dto = candidateProfileDto(row)!;
  assert.equal(dto.dateOfBirth, "1998-04-12");
  assert.equal(dto.gender, "MALE");
  assert.deepEqual(dto.skills, ["Python", "React"]);
  assert.equal(dto.education[0]!.degree, "B.Tech");
  assert.equal(dto.education[0]!.fieldOfStudy, null);
});
