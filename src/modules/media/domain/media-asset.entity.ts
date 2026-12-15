export type MediaOwnerType = 'hostel' | 'room' | 'complaint' | 'fault' | 'user' | 'booking' | 'payment';
export const MEDIA_OWNER_TYPES: MediaOwnerType[] = ['hostel', 'room', 'complaint', 'fault', 'user', 'booking', 'payment'];

export class MediaAsset {
  id: string;
  ownerType: MediaOwnerType;
  /** Set when the asset is attached to a hostel, room, complaint, etc. */
  ownerId?: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  visibility: 'public' | 'private';
  /** pending = upload URL issued; ready = file confirmed in storage. */
  status: 'pending' | 'ready';
  uploadedBy: string;
  /** Small WebP preview created after upload (galleries, cards, lists). */
  thumbKey?: string;
  width?: number;
  height?: number;
  createdAt?: Date;
}
