import { describe, expect, it } from 'vitest';
import { isAdministrator } from './authorize.ts';

describe('isAdministrator', () => {
  it('authorizes the exact admin id', () => {
    expect(isAdministrator('34600000001@s.whatsapp.net', ['34600000001@s.whatsapp.net'])).toBe(true);
  });

  it('matches a device-suffixed admin id against a plain sender', () => {
    expect(isAdministrator('34600000001@s.whatsapp.net', ['34600000001:12@s.whatsapp.net'])).toBe(
      true,
    );
  });

  it('matches a plain admin id against a device-suffixed sender', () => {
    expect(isAdministrator('34600000001:12@s.whatsapp.net', ['34600000001@s.whatsapp.net'])).toBe(
      true,
    );
  });

  it('does not match different numbers', () => {
    expect(
      isAdministrator('34600000002@s.whatsapp.net', ['34600000001@s.whatsapp.net']),
    ).toBe(false);
  });

  it('authorizes nobody when the admin list is empty', () => {
    expect(isAdministrator('34600000001@s.whatsapp.net', [])).toBe(false);
  });

  it('never authorizes an empty sender id', () => {
    expect(isAdministrator('', [''])).toBe(false);
    expect(isAdministrator('', ['34600000001@s.whatsapp.net'])).toBe(false);
  });
});
