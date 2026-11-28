import { isReturnToParent } from './scroll-restore';

describe('isReturnToParent', () => {
  it.each([
    ['/cave/w1', '/cave', true],
    ['/cave/w1', '/cave?vue=souhaits', true],
    ['/cave/w1/modifier', '/cave/w1', true],
    ['/cave', '/cave/w1', false],
    ['/cave', '/accords', false],
    ['/cave?vue=souhaits', '/cave', false],
    ['/caveau/w1', '/cave', false],
  ])('isReturnToParent from %s to %s should be %s', (from, to, expected) => {
    expect(isReturnToParent(from, to)).toBe(expected);
  });
});
