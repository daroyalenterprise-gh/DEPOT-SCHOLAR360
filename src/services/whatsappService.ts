import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  notificationPreferences,
  reportCards,
  students,
  whatsappDeliveryLogs,
} from '../db/schema.ts';
import { normalizeGhanaPhone } from './academicEngine.ts';

export interface WhatsAppConfigStatus {
  configured: boolean;
  statusLabel: 'Connected' | 'Not configured';
  phoneNumberIdPreview: string | null;
  templateName: string;
  apiVersion: string;
}

export function getWhatsAppStatus(): WhatsAppConfigStatus {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || 'depot_scholar_report_card';
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  const configured = Boolean(token && phoneId);
  return {
    configured,
    statusLabel: configured ? 'Connected' : 'Not configured',
    phoneNumberIdPreview: phoneId ? `***${phoneId.slice(-4)}` : null,
    templateName,
    apiVersion,
  };
}

export async function dispatchWhatsAppReport(params: {
  studentId: string;
  termId: string;
  academicYearId: string;
  sentBy: string;
  allowDuplicate?: boolean;
  retryCount?: number;
}) {
  const { studentId, termId, academicYearId, sentBy, allowDuplicate = false, retryCount = 0 } = params;

  const [stu] = await db
    .select()
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);

  if (!stu) {
    throw new Error('Student record not found.');
  }

  const [report] = await db
    .select()
    .from(reportCards)
    .where(and(eq(reportCards.studentId, studentId), eq(reportCards.termId, termId)))
    .limit(1);

  if (!report || !report.isPublished) {
    throw new Error(`Published report card not found for ${stu.fullName}. Approve and publish first.`);
  }

  // Check parent consent & preferences
  const [pref] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.studentId, studentId))
    .limit(1);

  if (pref && !pref.whatsappEnabled) {
    throw new Error(`Parent/guardian for ${stu.fullName} has opted out of WhatsApp notifications.`);
  }

  const rawPhone = stu.whatsappPhone || stu.guardianPhone;
  const phoneCheck = normalizeGhanaPhone(rawPhone);
  if (!phoneCheck.valid || !phoneCheck.formatted) {
    const [log] = await db
      .insert(whatsappDeliveryLogs)
      .values({
        studentId,
        parentPhone: rawPhone || 'Missing',
        academicYearId,
        termId,
        status: 'failed',
        errorMessage: phoneCheck.error || 'Invalid Ghanaian telephone number.',
        retryCount,
        sentBy,
      })
      .returning();
    return log;
  }

  // Prevent accidental duplicate bulk delivery
  if (!allowDuplicate) {
    const existingSent = await db
      .select()
      .from(whatsappDeliveryLogs)
      .where(
        and(
          eq(whatsappDeliveryLogs.studentId, studentId),
          eq(whatsappDeliveryLogs.termId, termId)
        )
      );
    const alreadyDelivered = existingSent.find(
      (l) => l.status === 'sent' || l.status === 'delivered'
    );
    if (alreadyDelivered) {
      throw new Error(
        `Report already dispatched to ${phoneCheck.formatted} for this term (Message ID: ${alreadyDelivered.providerMessageId || 'recorded'}).`
      );
    }
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || 'depot_scholar_report_card';
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  if (!token || !phoneId) {
    const [log] = await db
      .insert(whatsappDeliveryLogs)
      .values({
        studentId,
        parentPhone: phoneCheck.formatted,
        academicYearId,
        termId,
        status: 'not_configured',
        errorMessage:
          'Meta WhatsApp Business Cloud API credentials (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
        retryCount,
        sentBy,
      })
      .returning();
    return log;
  }

  try {
    const payload = report.payloadJson as Record<string, any>;
    const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneId}/messages`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phoneCheck.formatted.replace('+', ''),
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: stu.fullName },
                { type: 'text', text: payload.termName || 'Current Term' },
                {
                  type: 'text',
                  text:
                    payload.bestSix?.aggregateScore !== null &&
                    payload.bestSix?.aggregateScore !== undefined
                      ? String(payload.bestSix.aggregateScore)
                      : 'N/A',
                },
              ],
            },
          ],
        },
      }),
    });

    const data = (await response.json()) as any;
    if (!response.ok) {
      const status =
        response.status === 401 || response.status === 403 ? 'auth_error' : 'failed';
      const [log] = await db
        .insert(whatsappDeliveryLogs)
        .values({
          studentId,
          parentPhone: phoneCheck.formatted,
          academicYearId,
          termId,
          status,
          errorMessage: data?.error?.message || `Meta API HTTP ${response.status}`,
          retryCount,
          sentBy,
        })
        .returning();
      return log;
    }

    const messageId = data?.messages?.[0]?.id ?? null;
    const [log] = await db
      .insert(whatsappDeliveryLogs)
      .values({
        studentId,
        parentPhone: phoneCheck.formatted,
        academicYearId,
        termId,
        status: 'sent',
        providerMessageId: messageId,
        retryCount,
        sentBy,
      })
      .returning();
    return log;
  } catch (err: any) {
    const [log] = await db
      .insert(whatsappDeliveryLogs)
      .values({
        studentId,
        parentPhone: phoneCheck.formatted,
        academicYearId,
        termId,
        status: 'failed',
        errorMessage: err?.message || 'Network failure contacting WhatsApp Cloud API.',
        retryCount,
        sentBy,
      })
      .returning();
    return log;
  }
}
