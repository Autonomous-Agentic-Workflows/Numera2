import { BusinessDocument, BusinessProfile } from '@/types';
import { getDocuments, getSetting } from '@/services/databaseService';

export function formatRecentDocumentRow(doc: BusinessDocument): string {
  const client =
    typeof doc.clientName === 'string' && doc.clientName.trim()
      ? doc.clientName
      : 'Unnamed Client';
  return `${String(doc.type)} #${String(doc.number)} - ${client}`;
}

export async function loadSalesBillingToolsBootstrap(): Promise<{
  docs: BusinessDocument[];
  savedProfile: BusinessProfile | null;
}> {
  const docs = await getDocuments();
  const savedProfileRaw = await getSetting('business_profile');
  if (!savedProfileRaw) {
    return { docs, savedProfile: null };
  }
  try {
    return { docs, savedProfile: JSON.parse(savedProfileRaw) as BusinessProfile };
  } catch {
    return { docs, savedProfile: null };
  }
}