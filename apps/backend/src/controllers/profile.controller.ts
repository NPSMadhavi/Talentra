import { prisma } from "@verity/db";
import { ACCEPTED_RESUME_MIME, profileSchema } from "@verity/shared";
import { candidateProfileData, candidateProfileDto } from "../services/candidateProfile.service.js";
import { storeUpload } from "../services/file.service.js";
import {
  extractResumeDetailedFromBuffer,
  parseStructuredResumeWithAi,
  syncStructuredResumeToCandidate,
} from "../services/resumeParser.service.js";
import { logger } from "../utils/logger.js";
import { z } from "zod";
import { ah, HttpError, parse } from "../utils/errors.js";
import { tenantOf, userOf } from "../utils/request.js";

const toDto = candidateProfileDto;

export const getProfile = ah(async (req, res) => {
  const user = userOf(req);
  const tenant = tenantOf(req);
  const [profile, latestAppWithResume] = await Promise.all([
    prisma.candidate.findUnique({
      where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
    }),
    prisma.application.findFirst({
      where: { userId: user.id, tenantId: tenant.id, resumeFileId: { not: null } },
      orderBy: { updatedAt: "desc" },
      select: { resumeFileId: true },
    }),
  ]);
  // The resume uploaded on the profile wins; otherwise the one sent with the latest application.
  // Only files this user owns are ever returned.
  const fileId = profile?.resumeFileId ?? latestAppWithResume?.resumeFileId ?? null;
  const latestFile = fileId
    ? await prisma.fileObject.findFirst({ where: { id: fileId, ownerUserId: user.id, tenantId: tenant.id } })
    : null;
  res.json({
    profile: toDto(profile),
    email: user.email,
    displayName: user.displayName,
    username: (await prisma.user.findUnique({ where: { id: user.id }, select: { username: true } }))?.username ?? null,
    latestResume: latestFile
      ? {
          id: latestFile.id,
          name: latestFile.originalName,
          sizeBytes: latestFile.sizeBytes,
          mimeType: latestFile.mimeType,
          createdAt: latestFile.createdAt.toISOString(),
          url: `/api/files/${latestFile.id}`,
          // "profile": kept on the profile (can be removed); "application": sent with an application.
          source: profile?.resumeFileId === latestFile.id ? "profile" : "application",
        }
      : null,
  });
});

export const saveProfile = ah(async (req, res) => {
  const input = parse(profileSchema, req.body);
  const user = userOf(req);
  const tenant = tenantOf(req);
  const { data, fullName } = candidateProfileData(input);
  const [profile] = await prisma.$transaction([
    prisma.candidate.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
      create: { userId: user.id, tenantId: tenant.id, email: user.email, ...data },
      update: { email: user.email, ...data },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { displayName: fullName },
    }),
  ]);
  res.json({ profile: toDto(profile), email: user.email, displayName: fullName });
});

/** POST /profile/resume — upload (or replace) the resume kept on the profile and auto-fill empty profile fields via AI. */
export const uploadProfileResume = ah(async (req, res) => {
  const user = userOf(req);
  const tenant = tenantOf(req);
  const file = await storeUpload({ file: req.file, tenantId: tenant.id, ownerUserId: user.id, purpose: "RESUME", accept: ACCEPTED_RESUME_MIME });
  const candidate = await prisma.candidate.upsert({
    where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
    create: { userId: user.id, tenantId: tenant.id, email: user.email, displayName: user.displayName, resumeFileId: file.id },
    update: { resumeFileId: file.id },
  });

  let autoFilledFields: string[] = [];
  if (req.file?.buffer) {
    try {
      const extracted = await extractResumeDetailedFromBuffer(req.file.buffer, req.file.mimetype || file.mimeType);
      if (extracted.text && extracted.text.trim().length > 20) {
        const structured = await parseStructuredResumeWithAi(extracted.text);
        autoFilledFields = await syncStructuredResumeToCandidate(candidate.id, structured, false);
      }
    } catch (err) {
      logger.warn({ err, candidateId: candidate.id }, "Profile resume AI auto-fill skipped");
    }
  }

  const updated = autoFilledFields.length > 0
    ? await prisma.candidate.findUnique({ where: { id: candidate.id } })
    : candidate;

  res.status(201).json({
    latestResume: {
      id: file.id,
      name: file.originalName,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
      createdAt: file.createdAt.toISOString(),
      url: `/api/files/${file.id}`,
      source: "profile",
    },
    autoFilledFields,
    profile: toDto(updated),
  });
});

/** DELETE /profile/resume — stop keeping a resume on the profile (applications keep theirs). */
export const removeProfileResume = ah(async (req, res) => {
  const user = userOf(req);
  const tenant = tenantOf(req);
  await prisma.candidate.updateMany({ where: { userId: user.id, tenantId: tenant.id }, data: { resumeFileId: null } });
  res.status(204).end();
});

const geoQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

/**
 * GET /profile/location?lat=&lon= — turns the browser's coordinates (shared by the candidate) into
 * city / state / country / PIN to pre-fill the address. Coordinates are rounded and not stored.
 */
export const reverseGeocode = ah(async (req, res) => {
  const parsed = geoQuery.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, "invalid_location", "Location is not valid.");
  const lat = parsed.data.lat.toFixed(4);
  const lon = parsed.data.lon.toFixed(4);
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lon}`;
  let body: { address?: Record<string, string> } | null = null;
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "TalentraPortal/1.0 (candidate address prefill)", "accept-language": "en" },
      signal: AbortSignal.timeout(6000),
    });
    if (r.ok) body = (await r.json()) as { address?: Record<string, string> };
  } catch {
    body = null;
  }
  const a = body?.address;
  if (!a) throw new HttpError(502, "location_lookup_failed", "We couldn’t look up your location. Please type your address.");
  const city = a.city || a.town || a.village || a.municipality || a.city_district || a.county || "";
  const addressLine = [a.house_number, a.road, a.neighbourhood || a.suburb].filter(Boolean).join(", ");
  res.json({
    city,
    state: a.state || a.region || "",
    country: a.country || "",
    postalCode: a.postcode || "",
    addressLine,
  });
});
