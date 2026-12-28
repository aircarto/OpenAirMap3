import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useShowSilentSensors } from "../useShowSilentSensors";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("useShowSilentSensors", () => {
  it("masqués par défaut ; le choix est partagé et retenu", () => {
    const menu = renderHook(() => useShowSilentSensors());
    const map = renderHook(() => useShowSilentSensors());
    expect(map.result.current[0]).toBe(false);

    act(() => menu.result.current[1](true));
    expect(menu.result.current[0]).toBe(true);
    expect(map.result.current[0]).toBe(true);
    expect(renderHook(() => useShowSilentSensors()).result.current[0]).toBe(true);

    act(() => menu.result.current[1](false));
    expect(map.result.current[0]).toBe(false);
  });

  it("fonctionne pour la session si le stockage est indisponible", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("indisponible");
    });
    const menu = renderHook(() => useShowSilentSensors());
    const map = renderHook(() => useShowSilentSensors());
    act(() => menu.result.current[1](true));
    expect(menu.result.current[0]).toBe(true);
    expect(map.result.current[0]).toBe(true);
  });
});
