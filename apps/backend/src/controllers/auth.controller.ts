import { masterPrisma, prisma, runWithTenantDb } from "@verity/db";
import {
  adminPasswordLoginSchema,
  adminPasswordResetRequestSchema,
  adminPasswordResetSchema,
  candidateLoginSchema,
  candidatePasswordForgotSchema,
  candidatePasswordResetSchema,
  candidateRegisterCodeSchema,
  candidateRegisterSchema,
  emailCodeRequestSchema,
  emailCodeVerifySchema,
  returnToSchema,
  type AuthProviderKey,
  type LinkIntentDto,
  type SessionUser,
} from "@verity/shared";
import type { RequestHandler } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { resolveEmailLogin, resolveOidcLogin } from "../services/account.service.js";
import { sendTemplate } from "../services/email.service.js";
import { hashPassword, verifyPassword } from "../services/password.service.js";
import { authorizationUrl, enabledOidcProviders, exchangeCode, providerDef } from "../services/oidc.service.js";
import {
  endSession,
  resolvePortalFromRequest,
  setAdminCompanyCookie,
  startSession,
} from "../services/session.service.js";
import { findTenantBySlug } from "../services/tenant.service.js";
import {
  getTenantDbForAuthentication,
  findAdminCompaniesByEmail,
  isPlatformDefaultSlug,
  resolveCompanyRecord,
} from "../services/tenantDbManager.service.js";
import { hmacHex, randomToken, safeEqualHex, sha256Hex, sixDigitCode } from "../utils/crypto.js";
import { ah, HttpError, notFound, parse } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { userOf } from "../utils/request.js";
import { addMs, hours, minutes } from "../utils/time.js";

const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

const webUrl = (path: string) => new URL(path, env.WEB_ORIGIN).toString();

/** Tenant slug is the first path segment of in-app return paths: /:tenant/... */
const tenantFromPath = (p: string) => p.split("/").filter(Boolean)[0] ?? null;

// ── OIDC ──────────────────────────────────────────────

// ── Link intents (explicit identity linking) ──────────────────────────────

// ── Email codes ──────────────────────────────

export const getProviders: RequestHandler = (_req, res) => {
  res.json({ providers: [...enabledOidcProviders(), "EMAIL"] satisfies AuthProviderKey[] });
};

export const getCurrentUser = ah(async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const portal = resolvePortalFromRequest(req);
  let user: Awaited<ReturnType<typeof prisma.user.findUnique<{
    where: { id: string };
    include: { identities: true; admins: { include: { tenant: true } } };
  }>>> = null;
  try {
    user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { identities: true, admins: { include: { tenant: true } } },
    });
  } catch {
    await endSession(req, res, portal).catch(() => undefined);
    return res.json({ user: null });
  }
  if (!user) {
    await endSession(req, res, portal);
    return res.json({ user: null });
  }
  const activeAdmins = user.admins.filter((a) => a.isActive);
  if (portal === "admin" && activeAdmins.length === 0) {
    await endSession(req, res, "admin");
    return res.json({ user: null });
  }
  const dto: SessionUser = {
    id: user.id,
    email: activeAdmins[0]?.email ?? user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    displayName: activeAdmins[0]?.displayName ?? user.displayName,
    username: user.username,
    timezone: user.timezone,
    identities: user.identities.map((i) => ({ provider: i.provider, email: i.email, createdAt: i.createdAt.toISOString() })),
    staffOf: activeAdmins
      .map((s) => ({ tenantSlug: s.tenant.slug === "brutallyhired" ? "talentra" : s.tenant.slug, role: s.role })),
  };
  res.json({ user: dto });
});

const updateTimezoneSchema = z.object({
  timezone: z.string().trim().min(1).max(64).refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: "Pick a valid IANA timezone" },
  ),
});

export const updateTimezone = ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, "unauthenticated");
  const { timezone } = parse(updateTimezoneSchema, req.body);
  await prisma.user.update({ where: { id: req.user.id }, data: { timezone } });
  res.json({ timezone });
});

export const logout = ah(async (req, res) => {
  await endSession(req, res, resolvePortalFromRequest(req));
  res.status(204).end();
});

export const startOidc = ah(async (req, res) => {
  const def = providerDef(String(req.params.provider));
  const returnTo = parse(returnToSchema, req.query.returnTo ?? "/");
  const link = req.query.link === "1";
  if (link && !req.user) throw new HttpError(401, "unauthenticated");
  const state = randomToken(24);
  const nonce = randomToken(24);
  const verifier = def.pkce ? randomToken(48) : null;
  await prisma.authFlow.create({
    data: {
      id: state,
      provider: def.key,
      nonce,
      codeVerifier: verifier,
      returnTo,
      linkUserId: link ? req.user!.id : null,
      expiresAt: addMs(new Date(), minutes(10)),
    },
  });
  res.redirect(await authorizationUrl(def, state, nonce, verifier));
});

export const oidcCallback = ah(async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const flow = state ? await prisma.authFlow.findUnique({ where: { id: state } }) : null;
  if (flow) await prisma.authFlow.delete({ where: { id: flow.id } });
  const fail = (code: string) => {
    const q = new URLSearchParams({ code, returnTo: flow?.returnTo ?? "/" });
    res.redirect(webUrl(`/auth/error?${q}`));
  };
  if (!flow || flow.expiresAt < new Date()) return fail("login_expired");
  if (typeof req.query.error === "string") return fail("provider_denied");
  try {
    const def = providerDef(String(req.params.provider));
    if (def.key !== flow.provider) return fail("provider_mismatch");
    const code = typeof req.query.code === "string" ? req.query.code : "";
    if (!code) return fail("code_missing");
    const identity = await exchangeCode(def, code, flow.nonce, flow.codeVerifier);
    const outcome = await resolveOidcLogin(def.key, identity, { linkUserId: flow.linkUserId, returnTo: flow.returnTo });

    logger.info(
      {
        provider: def.key,
        outcomeKind: outcome.kind,
        userId: outcome.kind === "login" ? outcome.userId : null,
        intentId: outcome.kind === "intent" ? outcome.intentId : null,
        intentKind: outcome.kind === "intent" ? outcome.intentKind : null,
        returnTo: flow.returnTo,
      },
      "[AUTH DIAGNOSTIC] oidcCallback outcome",
    );

    if (outcome.kind === "intent") {
      const path = outcome.intentKind === "LINK_EXISTING" ? "link" : "verify-email";
      logger.info({ path, intentId: outcome.intentId }, "[AUTH DIAGNOSTIC] Redirecting to linking/verification intent screen");
      return res.redirect(webUrl(`/auth/${path}/${outcome.intentId}`));
    }
    if (!flow.linkUserId) await startSession(req, res, outcome.userId, "candidate");
    logger.info(
      {
        userId: outcome.userId,
        finalRedirectUrl: webUrl(flow.returnTo),
      },
      "[AUTH DIAGNOSTIC] Session created -> redirecting directly to candidate destination",
    );
    res.redirect(webUrl(flow.returnTo));
  } catch (e) {
    logger.warn({ err: e }, "oidc callback failed");
    fail(e instanceof HttpError ? e.code : "login_failed");
  }
});

export const getIntent = ah(async (req, res) => {
  const intent = await prisma.linkIntent.findUnique({ where: { id: req.params.id } });
  if (!intent || intent.consumedAt || intent.expiresAt < new Date()) throw notFound("intent");
  const owner = await prisma.user.findUnique({ where: { email: intent.email }, include: { identities: true } });
  const dto: LinkIntentDto & { kind: string; returnTo: string; tenantSlug: string | null } = {
    id: intent.id,
    kind: intent.kind,
    provider: intent.provider,
    email: intent.email,
    existingProviders: intent.kind === "LINK_EXISTING" ? [...new Set(owner?.identities.map((i) => i.provider) ?? [])] : [],
    returnTo: intent.returnTo,
    tenantSlug: tenantFromPath(intent.returnTo),
  };
  res.json(dto);
});

export const confirmIntent = ah(async (req, res) => {
  const user = userOf(req);
  const intent = await prisma.linkIntent.findUnique({ where: { id: req.params.id } });
  if (!intent || intent.consumedAt || intent.expiresAt < new Date() || intent.kind !== "LINK_EXISTING") throw notFound("intent");
  if (intent.email !== user.email) throw new HttpError(403, "intent_belongs_to_other_account");
  await prisma.$transaction(async (tx) => {
    const taken = await tx.identity.findUnique({
      where: { provider_subject: { provider: intent.provider, subject: intent.subject } },
    });
    if (taken && taken.userId !== user.id) throw new HttpError(409, "identity_in_use");
    if (!taken)
      await tx.identity.create({ data: { userId: user.id, provider: intent.provider, subject: intent.subject, email: intent.email } });
    await tx.linkIntent.update({ where: { id: intent.id }, data: { consumedAt: new Date() } });
  });
  res.json({ ok: true, returnTo: intent.returnTo });
});

export const unlinkIdentity = ah(async (req, res) => {
  const user = userOf(req);
  const provider = String(req.params.provider).toUpperCase() as AuthProviderKey;
  const identities = await prisma.identity.findMany({ where: { userId: user.id } });
  const toRemove = identities.filter((i) => i.provider === provider);
  if (toRemove.length === 0) throw notFound("identity");
  if (identities.length - toRemove.length < 1) throw new HttpError(409, "last_sign_in_method");
  await prisma.identity.deleteMany({ where: { userId: user.id, provider } });
  res.status(204).end();
});

export const requestEmailCode = ah(async (req, res) => {
  const { email } = parse(emailCodeRequestSchema, req.body);
  const tenantSlug = parse(z.string().max(64).optional(), req.body?.tenant);
  const recent = await prisma.emailCode.count({ where: { email, createdAt: { gt: addMs(new Date(), -hours(1)) } } });
  // Same response either way: never reveal whether an account exists.
  if (recent < MAX_CODES_PER_HOUR) {
    const code = sixDigitCode();
    await prisma.emailCode.create({
      data: { email, codeHash: hmacHex(`${email}:${code}`), expiresAt: addMs(new Date(), minutes(env.EMAIL_CODE_TTL_MINUTES)) },
    });
    const tenant = tenantSlug ? await findTenantBySlug(tenantSlug) : null;
    await sendTemplate({ to: email, template: "login_code", tenant, vars: { code, minutes: env.EMAIL_CODE_TTL_MINUTES } });
  }
  res.status(202).json({ ok: true });
});

export const verifyEmailCode = ah(async (req, res) => {
  const { email, code } = parse(emailCodeVerifySchema, req.body);
  const intentId = parse(z.string().max(64).optional(), req.body?.intentId);
  const record = await prisma.emailCode.findFirst({
    where: { email, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.attempts >= MAX_CODE_ATTEMPTS) throw new HttpError(401, "code_invalid_or_expired");
  if (!safeEqualHex(record.codeHash, hmacHex(`${email}:${code}`))) {
    await prisma.emailCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    throw new HttpError(401, "code_incorrect");
  }
  await prisma.emailCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });
  const { user, returnTo } = await resolveEmailLogin(email, intentId);
  await startSession(req, res, user.id, "candidate");
  res.json({ ok: true, returnTo });
});

export const loginWithPassword = ah(async (req, res) => {
  const parsed = adminPasswordLoginSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "invalid_request", "Email, password, and optional company selection are required.");
  const { email, password, companyId, tenantSlug } = parsed.data;

  const mappedCompanies = await findAdminCompaniesByEmail(email);
  if (mappedCompanies.length === 0) throw new HttpError(401, "invalid_credentials");

  const hasCompanySelection = Boolean(companyId || (tenantSlug && !isPlatformDefaultSlug(tenantSlug)));
  const companies = hasCompanySelection
    ? mappedCompanies.filter((company) =>
        companyId
          ? company.id === companyId && (!tenantSlug || isPlatformDefaultSlug(tenantSlug) || company.slug === tenantSlug)
          : company.slug === tenantSlug,
      )
    : mappedCompanies;
  if (companies.length === 0) throw new HttpError(401, "invalid_credentials");

  const authenticated: Array<{
    company: (typeof companies)[number];
    db: Awaited<ReturnType<typeof getTenantDbForAuthentication>>["db"];
    admin: NonNullable<Awaited<ReturnType<typeof prisma.admin.findFirst>>>;
  }> = [];
  let disabledAccount = false;

  for (const company of companies) {
    const { db } = await getTenantDbForAuthentication(company.id);
    const admins = await db.admin.findMany({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { user: { email: { equals: email, mode: "insensitive" } } },
        ],
      },
      include: { user: { include: { passwordCredential: true } } },
    });

    if (admins.length > 1) throw new HttpError(403, "admin_account_ambiguous");
    const admin = admins[0];
    const passwordHash = admin?.user.passwordCredential?.passwordHash;
    if (!admin || !passwordHash || !(await verifyPassword(password, passwordHash))) continue;
    if (!admin.isActive || !["ACTIVE", "TRIAL"].includes(company.status)) {
      disabledAccount = true;
      continue;
    }
    authenticated.push({ company, db, admin });
  }

  if (authenticated.length === 0) {
    if (disabledAccount) throw new HttpError(403, "account_disabled");
    throw new HttpError(401, "invalid_credentials");
  }

  if (authenticated.length > 1) {
    res.status(409).json({
      error: { code: "company_selection_required", message: "Select a company to continue." },
      companies: authenticated.map(({ company }) => ({ id: company.id, name: company.name, slug: company.slug })),
    });
    return;
  }

  const selected = authenticated[0]!;
  await runWithTenantDb(selected.db, () => startSession(req, res, selected.admin.userId, "admin"));
  setAdminCompanyCookie(res, selected.company.id, selected.company.slug);
  res.json({ ok: true, tenantSlug: selected.company.slug, companyName: selected.company.name });
});

export const requestPasswordReset = ah(async (req, res) => {
  const parsed = adminPasswordResetRequestSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "invalid_request", "A valid email address is required.");
  const { email, tenantSlug } = parsed.data;
  const mappedCompanies = await findAdminCompaniesByEmail(email);
  const companies =
    tenantSlug && !isPlatformDefaultSlug(tenantSlug)
      ? mappedCompanies.filter((company) => company.slug === tenantSlug)
      : mappedCompanies;

  for (const company of companies) {
    if (!["ACTIVE", "TRIAL"].includes(company.status)) continue;
    const { db } = await getTenantDbForAuthentication(company.id);
    await runWithTenantDb(db, async () => {
      const tenant = await findTenantBySlug(company.slug);
      if (!tenant) return;
      const admin = await prisma.admin.findFirst({
        where: {
          isActive: true,
          OR: [{ email }, { user: { email } }],
        },
        include: { user: { include: { passwordCredential: true } } },
      });
      const user = admin?.user;
      const now = new Date();
      const cooldown = user?.passwordCredential?.resetRequestedAt;
      if (!user || (cooldown && cooldown.getTime() >= now.getTime() - minutes(1))) return;

      const token = randomToken(32);
      const tokenHash = sha256Hex(token);
      await prisma.passwordCredential.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          resetTokenHash: tokenHash,
          resetExpiresAt: addMs(now, minutes(30)),
          resetRequestedAt: now,
        },
        update: {
          resetTokenHash: tokenHash,
          resetExpiresAt: addMs(now, minutes(30)),
          resetRequestedAt: now,
        },
      });
      const result = await sendTemplate({
        to: user.email,
        template: "password_reset",
        tenant,
        vars: { minutes: 30 },
        path: `/admin/reset-password?token=${token}&companyId=${encodeURIComponent(company.id)}`,
        buttonLabel: "Reset password",
      });
      if (!result.sent) {
        logger.error({ error: result.error, companyId: company.id }, "admin password reset email could not be sent");
        await prisma.passwordCredential.updateMany({
          where: { userId: user.id, resetTokenHash: tokenHash },
          data: { resetTokenHash: null, resetExpiresAt: null, resetRequestedAt: null },
        });
      }
    });
  }

  res.status(202).json({ ok: true });
});

export const resetPassword = ah(async (req, res) => {
  const parsed = adminPasswordResetSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "invalid_request", "A valid reset token and password are required.");
  const { token, password, companyId, tenantSlug } = parsed.data;
  const company = companyId
    ? await masterPrisma.company.findUnique({ where: { id: companyId } })
    : tenantSlug && !isPlatformDefaultSlug(tenantSlug)
      ? await resolveCompanyRecord(tenantSlug)
      : null;
  if (!company) throw new HttpError(400, "reset_invalid_or_expired");

  const { db } = await getTenantDbForAuthentication(company.id);
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const credential = await runWithTenantDb(db, () =>
    prisma.passwordCredential.findUnique({ where: { resetTokenHash: tokenHash } }),
  );
  if (!credential?.resetExpiresAt || credential.resetExpiresAt <= now) {
    throw new HttpError(400, "reset_invalid_or_expired");
  }
  const admin = await runWithTenantDb(db, () =>
    prisma.admin.findFirst({ where: { userId: credential.userId } }),
  );
  if (!admin?.isActive || !["ACTIVE", "TRIAL"].includes(company.status)) {
    throw new HttpError(403, "account_disabled");
  }

  const passwordHash = await hashPassword(password);
  await runWithTenantDb(db, () =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.passwordCredential.updateMany({
        where: { userId: credential.userId, resetTokenHash: tokenHash, resetExpiresAt: { gt: now } },
        data: { passwordHash, resetTokenHash: null, resetExpiresAt: null, resetRequestedAt: null },
      });
      if (updated.count !== 1) throw new HttpError(400, "reset_invalid_or_expired");
      await tx.user.update({ where: { id: credential.userId }, data: { emailVerifiedAt: now } });
      await tx.session.deleteMany({ where: { userId: credential.userId } });
    }),
  );
  res.json({ ok: true });
});

// ── Candidate username + password accounts ──────────────────────────────

const CANDIDATE_RESET_MINUTES = 30;
let dummyHash: Promise<string> | null = null;
/** Spend the same scrypt time when the account does not exist, so timing does not reveal usernames. */
const burnPasswordCheck = (password: string) =>
  (dummyHash ??= hashPassword("talentra-dummy-password-1")).then((h) => verifyPassword(password, h));

/** Company this candidate signs up with: the slug the portal sent, else this database's first company. */
async function candidateTenant(raw: unknown) {
  const slug = typeof raw === "string" ? raw.trim().slice(0, 64) : "";
  return (slug ? await findTenantBySlug(slug) : null) ?? (await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } }));
}

/** Candidate accounts only: staff members sign in through the admin portal. */
async function findCandidateAccount(identifier: string) {
  const where = identifier.includes("@") ? { email: identifier } : { username: identifier };
  const user = await prisma.user.findUnique({
    where,
    include: { passwordCredential: true, admins: { select: { id: true } } },
  });
  return user && user.admins.length === 0 ? user : null;
}

/** Username and email must both be free before a code is sent or an account created. */
async function assertAccountAvailable(username: string, email: string) {
  const [byUsername, byEmail] = await Promise.all([
    prisma.user.findUnique({ where: { username }, select: { id: true } }),
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
  ]);
  if (byUsername) throw new HttpError(409, "username_taken", "That username is already taken. Choose another one.");
  if (byEmail) {
    throw new HttpError(
      409,
      "email_taken",
      "An account with this email already exists. Sign in, or use \u201cForgot password\u201d to set a password for it.",
    );
  }
}

/** Registration step 1: email a 6-digit code to prove the candidate owns the address. */
export const requestCandidateRegisterCode = ah(async (req, res) => {
  const input = parse(candidateRegisterCodeSchema, req.body);
  const tenant = await candidateTenant(req.body?.tenant);
  if (!tenant) throw new HttpError(503, "tenant_unavailable", "Registration is not available right now.");
  await assertAccountAvailable(input.username, input.email);

  const recent = await prisma.emailCode.count({ where: { email: input.email, createdAt: { gt: addMs(new Date(), -hours(1)) } } });
  if (recent >= MAX_CODES_PER_HOUR) {
    throw new HttpError(429, "too_many_codes", "Too many codes requested for this email. Try again in an hour.");
  }
  const code = sixDigitCode();
  const record = await prisma.emailCode.create({
    data: { email: input.email, codeHash: hmacHex(`${input.email}:${code}`), expiresAt: addMs(new Date(), minutes(env.EMAIL_CODE_TTL_MINUTES)) },
  });
  const sent = await sendTemplate({
    to: input.email,
    template: "candidate_register_code",
    tenant,
    vars: { code, minutes: env.EMAIL_CODE_TTL_MINUTES, name: input.firstName.trim(), username: input.username },
  });
  if (!sent.sent) {
    await prisma.emailCode.delete({ where: { id: record.id } }).catch(() => undefined);
    throw new HttpError(502, "email_failed", "We couldn\u2019t send the code to that email. Check the address and try again.");
  }
  res.status(202).json({ ok: true, email: input.email, expiresInMinutes: env.EMAIL_CODE_TTL_MINUTES });
});

/** Registration step 2: check the emailed code, then create the account and sign in. */
export const registerCandidate = ah(async (req, res) => {
  const input = parse(candidateRegisterSchema, req.body);
  const tenant = await candidateTenant(req.body?.tenant);
  if (!tenant) throw new HttpError(503, "tenant_unavailable", "Registration is not available right now.");
  await assertAccountAvailable(input.username, input.email);

  const record = await prisma.emailCode.findFirst({
    where: { email: input.email, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.attempts >= MAX_CODE_ATTEMPTS) {
    throw new HttpError(400, "code_invalid_or_expired", "This code has expired. Send a new code and try again.", { code: ["Send a new code"] });
  }
  if (!safeEqualHex(record.codeHash, hmacHex(`${input.email}:${input.code}`))) {
    await prisma.emailCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    throw new HttpError(400, "code_incorrect", "That code isn\u2019t right. Check the email and try again.", { code: ["Incorrect code"] });
  }
  await prisma.emailCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });

  const passwordHash = await hashPassword(input.password);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${firstName} ${lastName}`.trim();
  // Only the name for now; the rest of the profile is completed on the profile page.
  const data = { firstName, lastName, displayName: fullName };
  const now = new Date();
  let userId: string;
  try {
    userId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: fullName,
          // No email code step: the candidate registers with username + password directly.
          emailVerifiedAt: now,
          passwordCredential: { create: { passwordHash } },
        },
      });
      await tx.candidate.create({ data: { userId: user.id, tenantId: tenant.id, email: input.email, ...data } });
      return user.id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
      throw target.includes("username")
        ? new HttpError(409, "username_taken", "That username is already taken. Choose another one.")
        : new HttpError(409, "email_taken", "An account with this email already exists. Sign in instead.");
    }
    throw e;
  }

  await startSession(req, res, userId, "candidate");
  void sendTemplate({
    to: input.email,
    template: "candidate_welcome",
    tenant,
    vars: { name: input.firstName.trim(), username: input.username },
    path: "/applications",
    buttonLabel: "Go to your portal",
  }).catch((err) => logger.warn({ err }, "candidate welcome email failed"));
  res.status(201).json({ ok: true, username: input.username });
});

export const loginCandidate = ah(async (req, res) => {
  const parsed = candidateLoginSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "invalid_request", "Enter your username and password.");
  const { identifier, password } = parsed.data;
  const user = await findCandidateAccount(identifier);
  const hash = user?.passwordCredential?.passwordHash;
  const ok = hash ? await verifyPassword(password, hash) : await burnPasswordCheck(password).then(() => false);
  if (!user || !ok) throw new HttpError(401, "invalid_credentials", "Incorrect username or password.");
  await startSession(req, res, user.id, "candidate");
  res.json({ ok: true, returnTo: null });
});

export const requestCandidatePasswordReset = ah(async (req, res) => {
  const parsed = candidatePasswordForgotSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "invalid_request", "Enter your username or email.");
  const user = await findCandidateAccount(parsed.data.identifier);
  const now = new Date();
  const cooldown = user?.passwordCredential?.resetRequestedAt;
  // Same response either way: never reveal whether an account exists.
  if (user && !(cooldown && cooldown.getTime() >= now.getTime() - minutes(1))) {
    const tenant = await candidateTenant(req.body?.tenant);
    const token = randomToken(32);
    const tokenHash = sha256Hex(token);
    const reset = { resetTokenHash: tokenHash, resetExpiresAt: addMs(now, minutes(CANDIDATE_RESET_MINUTES)), resetRequestedAt: now };
    await prisma.passwordCredential.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...reset },
      update: reset,
    });
    const q = new URLSearchParams({ token, ...(tenant ? { t: tenant.slug } : {}) });
    const result = await sendTemplate({
      to: user.email,
      template: "candidate_password_reset",
      tenant,
      vars: { minutes: CANDIDATE_RESET_MINUTES, username: user.username ?? user.email },
      path: `/reset-password?${q}`,
      buttonLabel: "Choose a new password",
    });
    if (!result.sent) {
      logger.error({ error: result.error }, "candidate password reset email could not be sent");
      await prisma.passwordCredential.updateMany({
        where: { userId: user.id, resetTokenHash: tokenHash },
        data: { resetTokenHash: null, resetExpiresAt: null, resetRequestedAt: null },
      });
    }
  }
  res.status(202).json({ ok: true });
});

export const resetCandidatePassword = ah(async (req, res) => {
  const { token, password } = parse(candidatePasswordResetSchema, req.body);
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const credential = await prisma.passwordCredential.findUnique({
    where: { resetTokenHash: tokenHash },
    include: { user: { include: { admins: { select: { id: true } } } } },
  });
  if (!credential?.resetExpiresAt || credential.resetExpiresAt <= now || credential.user.admins.length > 0) {
    throw new HttpError(400, "reset_invalid_or_expired", "This reset link is invalid or has expired. Request a new one.");
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.passwordCredential.updateMany({
      where: { userId: credential.userId, resetTokenHash: tokenHash, resetExpiresAt: { gt: now } },
      data: { passwordHash, resetTokenHash: null, resetExpiresAt: null, resetRequestedAt: null },
    });
    if (updated.count !== 1) throw new HttpError(400, "reset_invalid_or_expired", "This reset link is invalid or has expired. Request a new one.");
    // The link proved access to the mailbox.
    await tx.user.update({ where: { id: credential.userId }, data: { emailVerifiedAt: credential.user.emailVerifiedAt ?? now } });
    await tx.session.deleteMany({ where: { userId: credential.userId } });
  });
  res.json({ ok: true, username: credential.user.username });
});
