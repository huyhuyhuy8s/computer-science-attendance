import type { Role } from "@db/schema";

/** Who may sign in (ADR 0007, 0014). Pure rules; the domains come from the environment. */

export type SchoolDomains = { student: string; lecturer: string };

export type GoogleIdentity = {
  email: string;
  emailVerified: boolean;
  /** Google's "hd" claim: set only for Google Workspace accounts. */
  hostedDomain?: string;
};

export type SignInError = "not_a_school_account" | "not_added" | "account_locked";

const domainOf = (email: string) => email.slice(email.lastIndexOf("@") + 1);

/**
 * A personal Google account can carry a school-looking address but has no "hd". Either school
 * domain is accepted there, because "hd" may name the Workspace's primary domain.
 */
function isSchoolAccount(who: GoogleIdentity, domain: string, domains: SchoolDomains): boolean {
  return (
    who.emailVerified &&
    domainOf(who.email) === domain &&
    (who.hostedDomain === domains.student || who.hostedDomain === domains.lecturer)
  );
}

/** Why this Google account can't sign in, or null. `account` is the matching user, if any. */
export function signInError(
  who: GoogleIdentity,
  account: { role: Role; isActive: boolean } | null,
  domains: SchoolDomains,
): SignInError | null {
  if (!account) {
    // Lecturers first: on a shared domain nobody can tell who is a student, so everybody must be added.
    if (isSchoolAccount(who, domains.lecturer, domains)) return "not_added";
    return isSchoolAccount(who, domains.student, domains) ? null : "not_a_school_account";
  }
  if (!account.isActive) return "account_locked";
  // Admins are added by hand and may use any Google account.
  const allowed = account.role === "admin" ? who.emailVerified : isSchoolAccount(who, domains[account.role], domains);
  return allowed ? null : "not_a_school_account";
}

export function studentCodeOf(email: string): string {
  return email.slice(0, email.lastIndexOf("@")).toUpperCase();
}

export function studentEmail(code: string, domains: SchoolDomains): string {
  return `${code.toLowerCase()}@${domains.student}`;
}

export function hasDomain(email: string, domain: string): boolean {
  return domainOf(email.toLowerCase()) === domain;
}
