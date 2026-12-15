import { genderAllowed, pickBed, policyForBlock } from './allocation';

const bed = (n: number, status = 'available') => ({ number: n, status });
const room = (block: string, floor: number, number: string, beds: any[], status = 'available') =>
  ({ id: `${block}${number}`, block, floor, number, beds, status }) as any;
const hostel = { genderPolicy: 'mixed' as const, blocks: [{ name: 'A', floors: 2, genderPolicy: 'female' as const }, { name: 'B', floors: 2 }] };

describe('allocation', () => {
  it('applies block policy before hostel policy', () => {
    expect(policyForBlock(hostel, 'A')).toBe('female');
    expect(policyForBlock(hostel, 'B')).toBe('mixed');
    expect(genderAllowed('female', 'male')).toBe(false);
    expect(genderAllowed('female', undefined)).toBe(false);
    expect(genderAllowed('mixed', undefined)).toBe(true);
  });
  it('picks the lowest free bed the student is allowed in', () => {
    const rooms = [room('B', 1, '102', [bed(1)]), room('A', 1, '101', [bed(1, 'occupied'), bed(2)]), room('B', 1, '101', [bed(1)])];
    const female = pickBed(rooms, hostel, 'female');
    expect(female.room.id).toBe('A101');
    expect(female.bedNumber).toBe(2);
    const male = pickBed(rooms, hostel, 'male');
    expect(male.room.id).toBe('B101');
  });
  it('skips rooms that are not available and returns null when nothing fits', () => {
    expect(pickBed([room('B', 1, '101', [bed(1)], 'maintenance')], hostel, 'male')).toBe(null);
    expect(pickBed([room('A', 1, '101', [bed(1)])], hostel, 'male')).toBe(null);
  });
  it('sorts room numbers naturally (9 before 10)', () => {
    const r = pickBed([room('B', 1, '10', [bed(1)]), room('B', 1, '9', [bed(1)])], hostel, 'male');
    expect(r.room.number).toBe('9');
  });
});
