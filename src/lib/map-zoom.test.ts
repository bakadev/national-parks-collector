import { describe, expect, it } from "vitest";
import { IDENTITY, centreOn, clampView, contentSize, panBy, zoomAt, type Box } from "@/lib/map-zoom";

// A 390px phone: 366px map box, 24px + 34px of fixed padding around a 960×600 map.
const box: Box = { w: 366, h: 263, aspect: 600 / 960 };

describe("map zoom maths", () => {
  it("sizes the content: width scales, height grows by the map's aspect", () => {
    expect(contentSize(1, box)).toEqual({ w: 366, h: 263 });
    expect(contentSize(2, box)).toEqual({ w: 732, h: 263 + 366 * 0.625 });
  });

  it("clamps zoom to 1..4", () => {
    expect(clampView({ z: 9, x: 0, y: 0 }, box).z).toBe(4);
    expect(clampView({ z: 0.2, x: 0, y: 0 }, box).z).toBe(1);
  });

  it("is always the identity at 1×", () => {
    expect(clampView({ z: 1, x: -40, y: 25 }, box)).toEqual(IDENTITY);
    expect(panBy(IDENTITY, -50, -50, box)).toEqual(IDENTITY);
  });

  it("zooms about a point, keeping it under the fingers", () => {
    const centre = zoomAt(IDENTITY, 2, box.w / 2, box.h / 2, box);
    expect(centre.z).toBe(2);
    expect(centre.x).toBeCloseTo(-box.w / 2);
    expect(centre.y).toBeCloseTo(box.h / 2 - contentSize(2, box).h / 2);
    expect(zoomAt(IDENTITY, 2, 0, 0, box)).toEqual({ z: 2, x: 0, y: 0 });
  });

  it("zooming back out to 1× returns the identity", () => {
    const zoomed = zoomAt(IDENTITY, 3, 300, 200, box);
    expect(zoomAt(zoomed, 1, 10, 10, box)).toEqual(IDENTITY);
  });

  it("clamps panning to the map's edges", () => {
    const zoomed = zoomAt(IDENTITY, 2, 0, 0, box);
    expect(panBy(zoomed, 80, 80, box)).toEqual({ z: 2, x: 0, y: 0 });
    const far = panBy(zoomed, -5000, -5000, box);
    const size = contentSize(2, box);
    expect(far.x).toBeCloseTo(box.w - size.w);
    expect(far.y).toBeCloseTo(box.h - size.h);
    expect(panBy(zoomed, -30, -10, box)).toEqual({ z: 2, x: -30, y: -10 });
  });

  it("centres a point of the content, within the edges", () => {
    const zoomed = zoomAt(IDENTITY, 2, 0, 0, box);
    const mid = centreOn(zoomed, 0.5, 0.5, box);
    expect(mid.x).toBeCloseTo(box.w / 2 - 366);
    const corner = centreOn(zoomed, 1, 1, box);
    expect(corner.x).toBeCloseTo(box.w - 732);
    expect(centreOn(zoomed, 0, 0, box)).toEqual({ z: 2, x: 0, y: 0 });
  });
});
