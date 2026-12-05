This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Accounts and authentication

The homepage links to the shared sign-in page at `/admin/login`; customer, seller, and agent accounts can be created at `/register`. Email or telephone can be used as the login identifier. The sign-in flow includes a short, built-in arithmetic check. Forgot Password sends a one-time email code using the `SMTP_*` settings below; the code expires after 10 minutes and can be used once. Set `SMTP_PASSWORD` to a Gmail App Password when using Gmail. Administrator authenticator MFA is required only when enabled by a Super Admin in System Settings.

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and `SUPER_ADMIN_PHONE`. For Supabase, use the transaction pooler for `DATABASE_URL` and the session/direct connection for `DIRECT_URL`. Use a unique password with at least 12 characters; keep `.env` private.
2. Apply the database migration with `npm run db:migrate` for development or `npm run db:deploy` for production.
3. Create or update the super-admin account with `npm run db:seed`; the phone number may use Rwanda's local format or international `+` format.
4. Start the app with `npm run dev`, then sign in at `http://localhost:3000/admin/login`.

Customer registrations sign in immediately. Seller and agent accounts are marked pending until approved. The protected admin overview is at `/admin`; listing moderation is at `/admin/listings`, seller approval and agent assignment are at `/admin/sellers`, and agent review and assignment history are at `/admin/agents`. Agent applications can be marked waiting, shortlisted, approved, or rejected; review decisions and seller-agent assignment changes retain their history. Customer and seller sessions open `/account`; Agent sessions open `/agent`. Passwords and session tokens are stored as hashes.

Administrator authenticator MFA is off by default. Before enabling it in System Settings, set `ADMIN_MFA_ENCRYPTION_KEY` to a securely generated 32-byte (64 hexadecimal character) key (for example, generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), keep it outside source control, and back it up securely. Changing the MFA policy revokes existing administrator sessions. When enabled, each administrator enrolls an authenticator app at their next sign-in; losing the encryption key prevents future MFA verification.

Agents can enable authenticator-based two-factor authentication in Agent Settings. Set a separate `AGENT_MFA_ENCRYPTION_KEY` using the same 32-byte hexadecimal format and keep it outside source control. Enrollment and disabling require the Agent's current password and a valid authenticator code; enrollment revokes the Agent's other active sessions, and future sign-ins require an authenticator code. Back up the key securely because losing it prevents MFA verification.

To configure payment receiving accounts, set a separate `PAYMENT_ACCOUNT_ENCRYPTION_KEY` using the same 32-byte hexadecimal format. Account destinations are encrypted at rest and shown only in the authorized admin payment area. Back up this key securely; losing it prevents account details from being decrypted.

Admin listing, seller, and agent records include browser-generated QR codes and branded downloadable/shareable PDFs with the visible record details. QR codes are generated locally without a third-party QR service. Approved listings link to their public property page; other record links remain protected by admin sign-in.

Listing Management includes category/status charts, search and pagination, photo previews, and dedicated queues for each listing status. Admins can view full listing records, update listing details, upload JPEG/PNG/WebP photos and private PDF property documents, and perform the available moderation actions. Uploaded media is stored in PostgreSQL, limited to 5 MB per photo and 10 MB per document, with a 40 MB total per listing. Documents are available only in authenticated admin records and are excluded from public pages and shared PDFs. Uploaded photos appear on approved public listings; unapproved listing photos remain private.

The admin sidebar includes section-specific sub-navigation for Overview, Listings, Sellers, and Agents. Overview pages show section-specific metrics and charts; listing status links open filtered queues, while seller and agent registration, assignment, listing, and performance views use the records available in the database. Payment, message, support, customer-interaction, commission, and location views clearly identify data that is not yet stored rather than displaying fabricated records.
