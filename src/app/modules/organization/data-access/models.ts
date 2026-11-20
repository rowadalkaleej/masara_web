/** The company profile (BR-ORG-001) as `GET organization/company` returns it. */
export interface CompanyDetails {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
  logoVersion: string | null;
  isActive: boolean;
  createdAt: string;
  version: number;
}

export interface CompanyInput {
  nameAr: string;
  nameEn: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
}
