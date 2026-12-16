const routes: string[] = [];
let currentIndex = -1;

function isInternalPath(pathname: string): boolean {
  return pathname.startsWith("/") && !pathname.startsWith("//");
}

export function initializeInternalRouteHistory(pathname: string): void {
  routes.length = 0;
  if (!isInternalPath(pathname)) {
    currentIndex = -1;
    return;
  }

  routes.push(pathname);
  currentIndex = 0;
}

export function recordInternalRoute(pathname: string): void {
  if (!isInternalPath(pathname)) return;
  if (currentIndex < 0) {
    initializeInternalRouteHistory(pathname);
    return;
  }
  if (routes[currentIndex] === pathname) return;

  routes.splice(currentIndex + 1);
  routes.push(pathname);
  currentIndex = routes.length - 1;
}

export function recordInternalHistoryTraversal(pathname: string): void {
  if (!isInternalPath(pathname)) return;
  if (currentIndex < 0) {
    initializeInternalRouteHistory(pathname);
    return;
  }
  if (routes[currentIndex] === pathname) return;

  if (routes[currentIndex - 1] === pathname) {
    currentIndex -= 1;
    return;
  }
  if (routes[currentIndex + 1] === pathname) {
    currentIndex += 1;
    return;
  }

  const existingIndex = routes.lastIndexOf(pathname);
  if (existingIndex >= 0) {
    currentIndex = existingIndex;
    return;
  }

  routes.splice(currentIndex + 1);
  routes.push(pathname);
  currentIndex = routes.length - 1;
}

export function hasInternalRouteToReturnTo(pathname: string): boolean {
  return (
    isInternalPath(pathname) &&
    routes[currentIndex] === pathname &&
    currentIndex > 0 &&
    isInternalPath(routes[currentIndex - 1])
  );
}
