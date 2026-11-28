/** Chemin sans paramètres ni fragment : `/cave?vue=souhaits` → `/cave`. */
function pathOf(url: string): string {
  return url.split(/[?#]/)[0];
}

/**
 * Retour d'un écran enfant vers son parent par un lien (fiche → liste, modification → fiche) :
 * la position du parent est rendue, comme avec le bouton retour du navigateur.
 */
export function isReturnToParent(fromUrl: string, toUrl: string): boolean {
  const from = pathOf(fromUrl);
  const to = pathOf(toUrl);
  return from !== to && from.startsWith(to.endsWith('/') ? to : `${to}/`);
}
