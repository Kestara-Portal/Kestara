// Shared shapes for the admin company-membership review screen. Kept free of
// server imports so a client component can use the types.

export type MembershipStatus = "pending" | "verified" | "revoked";

export interface AdminMembership {
  id: string;
  companyId: string;
  companyName: string;
  recruiterId: string;
  recruiterName: string;
  status: MembershipStatus;
  createdAt: string;
  verifiedAt: string | null;
  revokedAt: string | null;
}
