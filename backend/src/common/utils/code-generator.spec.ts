import { generateCode } from './code-generator';

describe('generateCode', () => {
  it('prefixes the code and includes an 8-digit date', () => {
    const code = generateCode('WO');
    expect(code).toMatch(/^WO-\d{8}-[0-9A-F]{4}$/);
  });

  it('generates unique-ish codes across calls', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateCode('INV')));
    // Random suffix should keep collisions extremely unlikely.
    expect(codes.size).toBeGreaterThan(45);
  });
});
