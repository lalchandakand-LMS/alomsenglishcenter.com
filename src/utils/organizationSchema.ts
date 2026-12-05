export interface OrganizationSchemaInput {
  brandName: string;
  description: string;
  phone?: string;
  address?: string;
}

/** Build public organization structured data using only owner-provided contact details. */
export function buildOrganizationSchema(input: OrganizationSchemaInput): Record<string, unknown> {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: input.brandName.trim(),
    description: input.description.trim(),
  };
  const phone = input.phone?.trim();
  const address = input.address?.trim();
  if (phone) schema.telephone = phone;
  if (address) {
    schema.address = {
      '@type': 'PostalAddress',
      streetAddress: address,
      addressCountry: 'BD',
    };
  }
  return schema;
}
