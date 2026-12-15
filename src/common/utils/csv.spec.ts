import { toCsv } from './csv';

describe('csv', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(toCsv([{ a: 'x,y', b: 'say "hi"' }])).toBe('a,b\n"x,y","say ""hi"""');
  });
  it('blocks formula injection but keeps negative numbers', () => {
    expect(toCsv([{ a: '=SUM(A1)', b: '-5' }])).toBe("a,b\n'=SUM(A1),-5");
  });
  it('writes dates as ISO strings and empties for null', () => {
    expect(toCsv([{ d: new Date('2026-01-02T03:04:05Z'), n: null }])).toBe('d,n\n2026-01-02T03:04:05.000Z,');
  });
});
