// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  applySilentSensorsFromUrl,
  useShowSilentSensors,
} from "../useShowSilentSensors";

const STORAGE_KEY = "openairmap-show-silent-sensors";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  act(() => applySilentSensorsFromUrl(null));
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

  it("la valeur d'un lien l'emporte sans toucher à la préférence", () => {
    window.localStorage.setItem(STORAGE_KEY, "shown");
    const { result } = renderHook(() => useShowSilentSensors());
    expect(result.current[0]).toBe(true);

    act(() => applySilentSensorsFromUrl(false));
    expect(result.current[0]).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("shown");

    act(() => applySilentSensorsFromUrl(null));
    expect(result.current[0]).toBe(true);
  });

  it("un clic après l'ouverture d'un lien enregistre la préférence", () => {
    act(() => applySilentSensorsFromUrl(false));
    const { result } = renderHook(() => useShowSilentSensors());
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("shown");
  });

  it("suit les autres onglets pour ce seul réglage", () => {
    act(() => applySilentSensorsFromUrl(true));
    const { result } = renderHook(() => useShowSilentSensors());

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "autre" }));
    });
    expect(result.current[0]).toBe(true);

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });
    expect(result.current[0]).toBe(false);
  });
});
