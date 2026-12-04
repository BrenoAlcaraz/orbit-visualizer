// Allowed sign-up domain. Keep in sync with the SQL regex in drizzle/migrations/0001 and 0002.
export const COMPANY_EMAIL_DOMAIN = "example.com";
export const COMPANY_EMAIL_ERROR = "Registration is restricted to company email addresses only.";

export function isCompanyEmail(email: string): boolean {
  return new RegExp(`^[^@\\s]+@${COMPANY_EMAIL_DOMAIN.replace(/\./g, "\\.")}$`).test(email.trim().toLowerCase());
}
