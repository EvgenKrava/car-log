import { ShareSettingsSchema } from '@carlog/contracts';
import type { ApiResult } from './errors';
import { loadSharedCar, type PublicDeps } from './public-routes';
import type { ApiEvent } from './router';
import { withPreview } from './share-page';
import { toPublicCar } from './to-public-car';

export type SharePageDeps = PublicDeps & {
  loadAppShell: () => Promise<string | null>;
  webOrigin: string;
};

const HEADERS = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' };

// Handles GET /s/{carId} (unauthenticated, behind CloudFront): the same app.html as every other
// page, plus link-preview tags, because messengers do not run the app's JavaScript.
export async function handleSharePageRoute(deps: SharePageDeps, event: ApiEvent): Promise<ApiResult | undefined> {
  const { method, pathParams: { carId } } = event;
  if ((method !== 'GET' && method !== 'HEAD') || !carId) return undefined;

  const [shell, shared] = await Promise.all([
    deps.loadAppShell(),
    // The preview is a nicety: if the lookup fails, the page must still open.
    loadSharedCar(deps, carId).catch((err: unknown) => { console.error('share preview failed', err); return undefined; }),
  ]);
  if (!shell) return { statusCode: 503, headers: { ...HEADERS, 'Retry-After': '5' }, body: 'CarLog is unavailable. Please try again.' };
  // Not shared: the app itself explains that to the visitor.
  if (!shared) return { statusCode: shared === null ? 404 : 200, headers: HEADERS, body: shell };
  const { lang } = ShareSettingsSchema.parse(shared.car.shareSettings ?? {});
  return {
    statusCode: 200, headers: HEADERS,
    body: withPreview(shell, toPublicCar(shared.car, shared.events), lang, deps.webOrigin),
  };
}
