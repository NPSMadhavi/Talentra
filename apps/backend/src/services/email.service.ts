import { prisma, type Tenant } from "@verity/db";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import en from "../locales/email/en.json" with { type: "json" };
import { logger } from "../utils/logger.js";

type Catalog = typeof en;
export type TemplateKey = Exclude<keyof Catalog, "layout">;

const catalogs: Record<string, Catalog> = { en };

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  pool: true,
  maxConnections: 5,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
});

/** Platform emails (sign-in codes, or no company) always carry Talentra branding. */
const PLATFORM_TEMPLATES = new Set<string>(["login_code", "candidate_register_code"]);
const LOGO_CID = "talentra-logo@talentra";
let logoCache: Buffer | null | undefined;
/** The Talentra logo PNG shipped with the portal, embedded inline (CID) so it shows without a public URL. */
function talentraLogo(): Buffer | null {
  if (logoCache !== undefined) return logoCache;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../../candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "../candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "apps/candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "public/talentra-logo.png"),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  logoCache = found ? fs.readFileSync(found) : null;
  if (!found) logger.warn("talentra-logo.png not found; emails fall back to the text logo");
  return logoCache;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fill = (tpl: string, vars: Record<string, unknown>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (vars[k] === undefined || vars[k] === null ? "" : String(vars[k])));

export interface SendOptions {
  to: string;
  template: TemplateKey;
  tenant: Pick<Tenant, "name" | "brandColor" | "slug" | "logoUrl"> | null;
  vars: Record<string, unknown>;
  locale?: string | null;
  /** In-app path for the call-to-action button. */
  path?: string;
  buttonLabel?: string;
  subject?: string;
  heading?: string;
  body?: string;
  attachments?: { filename: string; content: string | Buffer; contentType: string; cid?: string }[];
  throwOnError?: boolean;
  /** The interview round (pipeline position) whose link this email carries, to mark it sent. */
  roundSequence?: number;
}

async function markCandidateLinkSent(
  opts: SendOptions & { applicationId?: string },
  sentAt: Date,
) {
  if (!opts.applicationId) return;

  if (opts.template === "assessment_invited" || opts.template === "shortlisted") {
    const inviteId = /\/assessments\/([^/?#]+)/.exec(opts.path ?? "")?.[1];
    if (inviteId) {
      await prisma.assessmentInvite.updateMany({
        where: { id: decodeURIComponent(inviteId), applicationId: opts.applicationId },
        data: { emailSentAt: sentAt },
      });
    }
    return;
  }

  if (opts.template === "round2_invited") {
    await prisma.technicalProjectAssessment.updateMany({
      where: { applicationId: opts.applicationId },
      data: { inviteSentAt: sentAt },
    });
    return;
  }

  const sequence =
    opts.roundSequence ??
    (opts.template === "interview_invited"
      ? 2
      : opts.template === "round2_passed" || opts.template === "round3_invited"
        ? 3
        : null);
  if (sequence !== null) {
    await prisma.interviewRound.updateMany({
      where: { applicationId: opts.applicationId, sequence },
      data: { emailSentAt: sentAt },
    });
  }
}

export async function sendTemplate(opts: SendOptions): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const cat = catalogs[opts.locale ?? "en"] ?? en;
  const t = cat[opts.template] as { subject: string; heading: string; body: string; highlight?: string } | undefined;
  const platform = PLATFORM_TEMPLATES.has(opts.template);
  const tenantName =
    platform || !opts.tenant?.name || /brutally/i.test(opts.tenant.name)
      ? "Talentra AI"
      : opts.tenant.name;
  const vars = { ...opts.vars, tenant: tenantName };
  const logo = tenantName === "Talentra AI" ? talentraLogo() : null;
  const brand = opts.tenant?.brandColor ?? "#0F5C46";
  const subject = opts.subject || (t ? fill(t.subject, vars) : `Notification from ${tenantName}`);
  const heading = opts.heading || (t ? fill(t.heading, vars) : `Notification from ${tenantName}`);
  const body = opts.body || (t ? fill(t.body, vars) : "");
  const highlight = t?.highlight ? fill(t.highlight, vars) : null;
  const url = opts.path ? new URL(opts.path.replace(/^\/brutallyhired(\/|$)/i, "/talentra$1"), env.WEB_ORIGIN).toString() : null;

  const isWarningTemplate =
    opts.template === "screening_on_hold" ||
    opts.template === "round2_rejected" ||
    opts.template === "offer_declined" ||
    opts.template === "round_on_hold" ||
    opts.template === "round_rejected" ||
    opts.template === "application_closed";
  const badgeBg = isWarningTemplate ? "#FEF3C7" : "#D6F6F6";
  const badgeColor = isWarningTemplate ? "#B45309" : "#065F46";
  const badgeSymbol = isWarningTemplate ? "!" : "&#10003;";
  const formattedBody = escapeHtml(body)
    .replace(/\b([A-Z]{2,6}-\d{3,6}-[A-Z0-9]{3,8})\b/g, '<strong style="color:#0D2366;font-weight:700">$1</strong>')
    .replace(/\n/g, "<br>");
  const buttonText = opts.buttonLabel || cat.layout.button;
  const footerText = fill(cat.layout.footer, vars).replace(/Brutallyhired/gi, "Talentra AI");

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#EDF5FB;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;color:#0D2366">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EDF5FB" style="background-color:#EDF5FB">
    <tr>
      <td align="center" bgcolor="#EDF5FB" style="background-color:#EDF5FB;padding:40px 16px">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="max-width:580px;width:100%;background-color:#FFFFFF;border-radius:18px;border:1px solid #DCE7F2;box-shadow:0 14px 36px rgba(13,35,102,0.08);overflow:hidden">
          <!-- Brand Header -->
          <tr>
            <td align="center" style="padding:22px 32px 18px;border-bottom:1px solid #EEF2F6">
              ${logo
                ? `<img src="cid:${LOGO_CID}" alt="Talentra AI" height="40" style="display:block;margin:0 auto;height:40px;width:auto;border:0;outline:none">`
                : `              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px">
                    <table role="presentation" cellpadding="0" cellspacing="0" style="width:28px;height:24px">
                      <tr>
                        <td style="height:7px;background:#18C5D6;border-radius:4px 6px 2px 2px;font-size:0;line-height:0">&nbsp;</td>
                      </tr>
                      <tr>
                        <td style="padding-top:2px;padding-left:6px">
                          <div style="width:8px;height:14px;background:#0D2366;border-radius:2px 2px 5px 2px;font-size:0;line-height:0">&nbsp;</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td style="vertical-align:middle;font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#0D2366">
                    ${tenantName === "Talentra AI"
                      ? `Talentra <span style="color:#18C5D6">AI</span><sup style="font-size:9px;font-weight:700;color:#64748B;margin-left:1px">&trade;</sup>`
                      : escapeHtml(tenantName)}
                  </td>
                </tr>
              </table>`}
            </td>
          </tr>

          <!-- Status Icon with subtle accent rays -->
          <tr>
            <td align="center" style="padding:32px 32px 12px">
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto">
                <tr>
                  <td style="width:22px">&nbsp;</td>
                  <td align="center" style="vertical-align:middle">
                    <div style="width:66px;height:66px;border-radius:9999px;background-color:${badgeBg};text-align:center;line-height:66px;font-size:30px;font-weight:900;color:${badgeColor};margin:0 auto">
                      ${badgeSymbol}
                    </div>
                  </td>
                  <td style="width:22px;vertical-align:top;padding-left:6px;padding-top:4px;font-size:11px;line-height:11px;font-weight:900;color:#18C5D6;text-align:left">
                    &#x2571;<br>&#x2501;<br>&#x2572;
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Heading -->
          <tr>
            <td align="center" style="padding:4px 36px 0;font-size:27px;font-weight:800;color:#0D2366;line-height:1.25;letter-spacing:-0.02em">
              ${escapeHtml(heading)}
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td align="center" style="padding:12px 44px 0;font-size:15px;line-height:1.65;color:#475569">
              ${formattedBody}
            </td>
          </tr>

          ${
            highlight
              ? `<tr>
            <td align="center" style="padding:24px 36px 0">
              <div style="display:inline-block;background:#F2F8FC;border:1.5px solid #45B6E5;border-radius:14px;padding:18px 24px 16px;text-align:center">
                ${
                  /^\d{6}$/.test(highlight.trim())
                    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto">
                        <tr>
                          ${highlight
                            .trim()
                            .split("")
                            .map(
                              (d, idx) =>
                                `<td style="padding:0 ${idx === 2 ? "10px 0 4px" : "4px"}"><div style="width:40px;height:44px;line-height:44px;background:#FFFFFF;border:1px solid #DCE7F2;border-radius:8px;font-size:22px;font-weight:800;color:#0D2366;text-align:center;box-shadow:0 1px 2px rgba(13,35,102,0.06)">${escapeHtml(d)}</div></td>`,
                            )
                            .join("")}
                        </tr>
                      </table>
                      <div style="margin-top:12px;font-size:13px;font-weight:700;color:#0D2366">Verification Code</div>
                      <div style="margin-top:2px;font-size:12px;color:#64748B">Valid for 10 minutes</div>`
                    : `<div style="min-width:200px;font-size:30px;font-weight:800;letter-spacing:8px;color:#0D2366">${escapeHtml(highlight)}</div>`
                }
              </div>
            </td>
          </tr>`
              : ""
          }

          ${
            url
              ? `<tr>
            <td align="center" style="padding:24px 36px 8px">
              <a href="${escapeHtml(url)}" style="display:inline-block;background-color:#0D2366;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14.5px;padding:13px 32px;border-radius:9999px;letter-spacing:0.01em">
                ${escapeHtml(buttonText)} &nbsp;&rarr;
              </a>
            </td>
          </tr>`
              : ""
          }

          <!-- Footer -->
          <tr>
            <td style="padding:24px 32px 0">
              <div style="border-top:1px solid #EEF2F6;padding:18px 8px 24px;text-align:center;font-size:12px;color:#64748B;line-height:1.6">
                <div>
                  <span style="display:inline-block;width:16px;height:16px;line-height:16px;border-radius:9999px;background-color:#18C5D6;color:#FFFFFF;font-size:10px;font-weight:800;text-align:center;margin-right:6px;vertical-align:middle">i</span>
                  <span style="vertical-align:middle">${escapeHtml(footerText)}</span>
                </div>
                <div style="margin-top:8px">
                  Need help? <a href="mailto:support@talentra.sg" style="color:#008FC4;text-decoration:none;font-weight:600">Contact support</a> &bull; Talentra AI &copy; ${new Date().getFullYear()}
                </div>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  const text = [heading, "", body, highlight ?? "", url ?? ""].filter(Boolean).join("\n");

  const fromHeader = (env.EMAIL_FROM || '"Talentra AI" <noreply@talentra.sg>').replace(/Brutallyhired/gi, "Talentra AI");
  try {
    const attachments = [
      ...(opts.attachments ?? []),
      ...(logo ? [{ filename: "talentra-logo.png", content: logo, contentType: "image/png", cid: LOGO_CID }] : []),
    ];
    const info = await transport.sendMail({ from: fromHeader, to: opts.to, subject, html, text, attachments });
    return { sent: true, messageId: info?.messageId };
  } catch (err: any) {
    // Email failures must not break the user's action unless throwOnError is requested.
    logger.error({ err, template: opts.template, to: opts.to }, "email send failed");
    if (opts.throwOnError) throw err;
    return { sent: false, error: String(err?.message || err) };
  }
}

/**
 * Sends a templated email with persistent EmailLog tracking and optional deduplication key.
 * Prevents duplicate notifications for the same milestone/decision.
 */
export async function sendTrackedTemplate(
  opts: SendOptions & { tenantId: string; applicationId?: string; dedupKey?: string },
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  if (opts.dedupKey) {
    const existing = await prisma.emailLog.findUnique({ where: { dedupKey: opts.dedupKey } });
    if (existing && existing.status === "SENT") {
      await markCandidateLinkSent(opts, existing.sentAt ?? new Date());
      return { sent: false, skipped: true };
    }
  }

  const cat = catalogs[opts.locale ?? "en"] ?? en;
  const t = cat[opts.template] as { subject: string; heading: string; body: string; highlight?: string } | undefined;
  const tenantName =
    !opts.tenant?.name || /brutally/i.test(opts.tenant.name)
      ? "Talentra AI"
      : opts.tenant.name;
  const vars = { ...opts.vars, tenant: tenantName };
  const subject = opts.subject || (t ? fill(t.subject, vars) : `Notification from ${tenantName}`);

  try {
    await sendTemplate({ ...opts, throwOnError: true });
    await prisma.emailLog.upsert({
      where: opts.dedupKey ? { dedupKey: opts.dedupKey } : { id: `log-${Date.now()}-${Math.random()}` },
      update: { status: "SENT", subject, sentAt: new Date(), error: null },
      create: {
        tenantId: opts.tenantId,
        applicationId: opts.applicationId,
        recipient: opts.to,
        template: opts.template,
        subject,
        status: "SENT",
        dedupKey: opts.dedupKey,
      },
    });
    await markCandidateLinkSent(opts, new Date());
    return { sent: true };
  } catch (err: any) {
    const msg = String(err?.message || err);
    await prisma.emailLog.create({
      data: {
        tenantId: opts.tenantId,
        applicationId: opts.applicationId,
        recipient: opts.to,
        template: opts.template,
        subject,
        status: "FAILED",
        error: msg,
      },
    }).catch(() => {});
    return { sent: false, error: msg };
  }
}
