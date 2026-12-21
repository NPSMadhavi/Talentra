import { prisma } from "@verity/db";
import { profileSchema } from "@verity/shared";
import { candidateProfileData, candidateProfileDto } from "../services/candidateProfile.service.js";
import { ah, parse } from "../utils/errors.js";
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
  const latestFile = latestAppWithResume?.resumeFileId
    ? await prisma.fileObject.findUnique({ where: { id: latestAppWithResume.resumeFileId } })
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
