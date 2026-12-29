// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../i18n";
import ExportMenu from "../ExportMenu";

ensureI18n("fr");

const openMenu = async () => {
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: i18n.t("panels.downloadChart") })
  );
  return user;
};

describe("ExportMenu", () => {
  it("lance l'export choisi puis se referme", async () => {
    const onExportCSV = vi.fn();
    render(
      <ExportMenu hasData onExportPNG={vi.fn()} onExportCSV={onExportCSV} />
    );

    const user = await openMenu();
    await user.click(
      screen.getByRole("menuitem", { name: i18n.t("panels.exportCSV") })
    );

    expect(onExportCSV).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    );
  });

  it("affiche l'erreur dans le menu au lieu d'une alerte", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onExportPNG = vi.fn().mockRejectedValue(new Error("canvas"));
    render(
      <ExportMenu hasData onExportPNG={onExportPNG} onExportCSV={vi.fn()} />
    );

    const user = await openMenu();
    await user.click(
      screen.getByRole("menuitem", { name: i18n.t("panels.exportPNG") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      i18n.t("errors.exportPng")
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
