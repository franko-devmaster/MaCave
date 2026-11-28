import { labelCrop, THUMB_ASPECT } from './label-crop';

describe('labelCrop', () => {
  it('labelCrop for a portrait bottle photo should take the middle of the width, below the center', () => {
    const sut = labelCrop(960, 1280);

    expect(sut).toEqual({ x: 182, y: 396, width: 595, height: 744 });
    expect(sut.y + sut.height / 2).toBeCloseTo(1280 * 0.6, -1);
  });

  it('labelCrop for a landscape close-up should take the center at the thumbnail format', () => {
    const sut = labelCrop(1280, 960);

    expect(sut.height).toBe(864);
    expect(sut.width / sut.height).toBeCloseTo(THUMB_ASPECT, 2);
    expect(Math.abs(sut.x + sut.width / 2 - 640)).toBeLessThanOrEqual(1);
  });

  it.each([
    [960, 1280],
    [1280, 960],
    [1000, 1000],
    [400, 2000],
    [3000, 300],
  ])('labelCrop for %s × %s should stay inside the image', (width, height) => {
    const sut = labelCrop(width, height);

    expect(sut.x).toBeGreaterThanOrEqual(0);
    expect(sut.y).toBeGreaterThanOrEqual(0);
    expect(sut.x + sut.width).toBeLessThanOrEqual(width);
    expect(sut.y + sut.height).toBeLessThanOrEqual(height);
  });
});
