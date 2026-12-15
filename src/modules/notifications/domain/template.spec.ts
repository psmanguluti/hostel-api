import { renderTemplate } from './template';

describe('renderTemplate', () => {
  it('fills placeholders, including nested paths', () => {
    expect(renderTemplate('Hello {{name}}, room {{room.number}}', { name: 'Chikondi', room: { number: '214' } })).toBe('Hello Chikondi, room 214');
  });
  it('drops unknown placeholders and tidies spaces', () => {
    expect(renderTemplate('Status: {{status}}. {{note}}', { status: 'Resolved' })).toBe('Status: Resolved.');
  });
  it('does not execute anything inside placeholders', () => {
    expect(renderTemplate('{{constructor.name}}', {})).toBe('');
  });
});
