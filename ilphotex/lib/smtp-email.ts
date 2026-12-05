import nodemailer from "nodemailer";

type SmtpConfiguration = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};

function getSmtpConfiguration(): SmtpConfiguration | null {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim();
  if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535 ||
    !user ||
    !password ||
    !from
  ) {
    return null;
  }

  return {
    host,
    port,
    secure: process.env.SMTP_SECURE?.trim().toLowerCase() === "true",
    user,
    password,
    from,
  };
}

export function isSmtpConfigured() {
  return getSmtpConfiguration() !== null;
}

export async function sendPasswordResetEmail(to: string, code: string) {
  const configuration = getSmtpConfiguration();
  if (!configuration) {
    throw new Error("SMTP settings are incomplete.");
  }

  const transporter = nodemailer.createTransport({
    host: configuration.host,
    port: configuration.port,
    secure: configuration.secure,
    auth: {
      user: configuration.user,
      pass: configuration.password,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  });

  const result = await transporter.sendMail({
    from: configuration.from,
    to,
    subject: "Your ILS password reset code",
    text: [
      "We received a request to reset the password for your ILS account.",
      "",
      `Your one-time code is: ${code}`,
      "",
      "This code expires in 10 minutes and can only be used once.",
      "If you did not request this, you can ignore this email.",
    ].join("\n"),
  });

  if (!result.accepted.length) {
    throw new Error("The SMTP server did not accept the reset email.");
  }
}
