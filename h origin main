import type { Env } from "../types";

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}
interface ResendEmailResponse {
  id: string;
}

export async function sendEmail(env: Env, options: SendEmailOptions) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "NextGen PrimeWay <onboarding@resend.dev>",
      to: [options.to],
      subject: options.subject,
      html: options.html,
    }),
  });

  const data = (await response.json()) as ResendEmailResponse;

  if (!response.ok) {
    console.error("Resend email error:", response.status, data);
    throw new Error("Unable to send email notification");
  }

  return data;
}
 



