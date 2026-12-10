import { localPhone } from './local-phone';

describe('localPhone', () => {
  it('shows a stored Saudi mobile in the 05 form', () => {
    expect(localPhone('+966500000000')).toBe('0500000000');
  });

  it('keeps any other number and empty values as they are', () => {
    expect(localPhone('+971501234567')).toBe('+971501234567');
    expect(localPhone('0112345678')).toBe('0112345678');
    expect(localPhone(null)).toBe('');
  });
});
