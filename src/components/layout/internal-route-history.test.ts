import { afterEach, describe, expect, it } from "vitest";
import {
  hasInternalRouteToReturnTo,
  initializeInternalRouteHistory,
  recordInternalHistoryTraversal,
  recordInternalRoute,
} from "./internal-route-history";

afterEach(() => initializeInternalRouteHistory("/"));

describe("internal route history", () => {
  it("uses the fallback when the current route has no in-app predecessor", () => {
    initializeInternalRouteHistory("/booking");

    expect(hasInternalRouteToReturnTo("/booking")).toBe(false);
  });

  it("tracks SPA routes and browser back/forward traversal", () => {
    initializeInternalRouteHistory("/rooms/superior");
    recordInternalRoute("/booking");

    expect(hasInternalRouteToReturnTo("/booking")).toBe(true);

    recordInternalHistoryTraversal("/rooms/superior");
    expect(hasInternalRouteToReturnTo("/rooms/superior")).toBe(false);

    recordInternalHistoryTraversal("/booking");
    expect(hasInternalRouteToReturnTo("/booking")).toBe(true);
  });

  it("does not accept external-looking paths as in-app history", () => {
    initializeInternalRouteHistory("/");
    recordInternalRoute("//example.com");

    expect(hasInternalRouteToReturnTo("//example.com")).toBe(false);
    expect(hasInternalRouteToReturnTo("/")).toBe(false);
  });
});
