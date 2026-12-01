// TC-420 [T-36] confronto con min_android_version
import { expect, test } from 'vitest';
import { isOlder } from '../version';

test('TC-420 [T-36] versione sotto il minimo', () => {
  expect(isOlder('1.0.0', '99.0.0')).toBe(true);
  expect(isOlder('1.2.0', '1.10.0')).toBe(true);
  expect(isOlder('1.0.0', '1.0.0')).toBe(false);
  expect(isOlder('2.0.0', '1.9.9')).toBe(false);
  expect(isOlder('1.0', '1.0.1')).toBe(true);
});
