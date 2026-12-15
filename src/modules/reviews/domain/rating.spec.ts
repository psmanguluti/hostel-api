import { publicName, summarise } from './rating';

describe('ratings', () => {
  it('averages to one decimal', () => {
    expect(summarise([5, 4, 4])).toEqual({ avg: 4.3, count: 3 });
    expect(summarise([])).toEqual({ avg: 0, count: 0 });
  });
  it('shortens names', () => {
    expect(publicName('Chikondi Banda')).toBe('Chikondi B.');
    expect(publicName('Mary')).toBe('Mary');
    expect(publicName('  ')).toBe('Resident');
  });
});
