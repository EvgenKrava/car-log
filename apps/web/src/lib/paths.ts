// The app's home. `/` belongs to the static marketing site (served by CloudFront), so
// every in-app "go home" must target this instead.
export const GARAGE_PATH = '/garage';

// Where a signed-out visitor was heading (e.g. a link in a reminder email), kept across the
// round trip to the Only Tools sign-in page. Session storage: it must not outlive the tab.
const RETURN_KEY = 'carlog.returnTo';
export const saveReturnPath = (path: string): void => sessionStorage.setItem(RETURN_KEY, path);
export const readReturnPath = (): string => sessionStorage.getItem(RETURN_KEY) ?? GARAGE_PATH;
export const clearReturnPath = (): void => sessionStorage.removeItem(RETURN_KEY);
