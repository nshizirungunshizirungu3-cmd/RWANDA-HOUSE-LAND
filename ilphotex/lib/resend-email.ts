type SendResendEmailInput = {
  to: string;
  subject: string;
  text: string;
};

export async function sendResendEmail({
  to,
  subject,
  text,
}: SendResendEmailInput): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return {
      sent: false,
      error: "Set RESEND_API_KEY and RESEND_FROM_EMAIL to deliver support email.",
    };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    return {
      sent: false,
      error: `Resend delivery failed with HTTP ${response.status}.`,
    };
  }
  return { sent: true };
}
