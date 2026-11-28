/** Aperçu de l'étiquette dans la liste : vignette au format portrait 4:5. */
export const THUMB_ASPECT = 4 / 5;

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Zone de la photo où se trouve le plus souvent l'étiquette, sans analyse d'image :
 * - photo de bouteille en portrait : l'étiquette occupe le milieu de la largeur, un peu sous
 *   le centre (le haut de l'image est le col et la capsule) ;
 * - photo carrée ou en paysage, prise au plus près de l'étiquette : le centre de l'image.
 * Le rectangle respecte le format de la vignette et reste dans l'image.
 */
export function labelCrop(width: number, height: number): CropRect {
  const portrait = height > width * 1.15;
  let cropWidth: number;
  let cropHeight: number;
  let centerY: number;
  if (portrait) {
    cropWidth = width * 0.62;
    cropHeight = cropWidth / THUMB_ASPECT;
    centerY = height * 0.6;
  } else {
    cropHeight = height * 0.9;
    cropWidth = cropHeight * THUMB_ASPECT;
    if (cropWidth > width) {
      cropWidth = width;
      cropHeight = width / THUMB_ASPECT;
    }
    centerY = height / 2;
  }
  cropHeight = Math.min(cropHeight, height);
  const x = (width - cropWidth) / 2;
  const y = Math.min(Math.max(centerY - cropHeight / 2, 0), height - cropHeight);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(cropWidth), height: Math.round(cropHeight) };
}
