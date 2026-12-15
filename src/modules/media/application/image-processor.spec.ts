import { thumbKeyFor } from '../domain/thumb-key';

describe('image processor helpers', () => {
  it('derives a webp thumbnail key next to the original', () => {
    expect(thumbKeyFor('room/2026/12/abc-123.jpg')).toBe('room/2026/12/abc-123.thumb.webp');
    expect(thumbKeyFor('hostel/2026/01/x.PNG')).toBe('hostel/2026/01/x.thumb.webp');
  });
});
