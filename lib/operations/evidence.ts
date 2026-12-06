export const onsiteSteps = ['setup', 'party-start', 'party-end'] as const;
export type OnsiteStep = typeof onsiteSteps[number];
export const onsiteLabels = {
  arrival: 'Arrival', setup: 'Setup', 'party-start': 'Party start', 'party-end': 'Party end', collection: 'Collection',
} as const;

export type BookingEvidence = { id: string; at: string; actor: string; photo?: boolean; photoCount?: number; remark?: string; remarkSku?: string };
export type BookingVisit = Partial<Record<keyof typeof onsiteLabels, BookingEvidence>>;
export type BookingRemark = BookingEvidence & { text: string };

export function inventoryImagePath(id: string): string {
  return `/inventory-image/${id}`;
}

export function bookingPhotoId(id: string, index: number): string {
  return index === 0 ? id : `${id}-${index + 1}`;
}
