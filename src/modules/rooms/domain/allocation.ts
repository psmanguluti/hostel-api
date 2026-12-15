import { Hostel } from '../../hostels/domain/hostel.entity';
import { Room } from './room.entity';

export type Gender = 'male' | 'female' | 'other' | undefined;

/** A mixed block takes everyone; a single-gender block takes only that gender (unknown gender is refused). */
export function genderAllowed(policy: 'male' | 'female' | 'mixed' | undefined, gender: Gender): boolean {
  if (!policy || policy === 'mixed') return true;
  return gender === policy;
}

/** The policy that applies to a block: the block's own policy, else the hostel's. */
export function policyForBlock(hostel: Pick<Hostel, 'genderPolicy' | 'blocks'>, block: string) {
  return hostel.blocks?.find((b) => b.name === block)?.genderPolicy ?? hostel.genderPolicy;
}

/** First free bed (lowest block, floor, room number) in a room the student may live in. */
export function pickBed(rooms: Room[], hostel: Pick<Hostel, 'genderPolicy' | 'blocks'>, gender: Gender): { room: Room; bedNumber: number } | null {
  const ordered = [...rooms].sort((a, b) => a.block.localeCompare(b.block) || a.floor - b.floor || a.number.localeCompare(b.number, undefined, { numeric: true }));
  for (const room of ordered) {
    if (room.status !== 'available') continue;
    if (!genderAllowed(policyForBlock(hostel, room.block), gender)) continue;
    const bed = room.beds.find((b) => b.status === 'available');
    if (bed) return { room, bedNumber: bed.number };
  }
  return null;
}
