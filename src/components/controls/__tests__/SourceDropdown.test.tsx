// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../i18n";
import SourceDropdown from "../SourceDropdown";

type Props = React.ComponentProps<typeof SourceDropdown>;

const renderMenu = (selectedSources: string[], overrides: Partial<Props> = {}) => {
  const onSourceChange = vi.fn();
  render(
    <SourceDropdown
      selectedSources={selectedSources}
      onSourceChange={onSourceChange}
      mobileAirSlot={() => <div data-testid="mobileair-slot" />}
      {...overrides}
    />
  );
  fireEvent.click(screen.getByRole("button"));
  return {
    onSourceChange,
    main: screen.getByTestId("sources-group-main-all"),
    fixed: screen.getByTestId("sources-section-fixed"),
  };
};

describe("SourceDropdown", () => {
  it.each([
    [["atmoRef", "atmoMicro"], "true"],
    [["atmoMicro"], "mixed"],
    [["communautaire.nebuleair"], "false"],
  ])("« Sources principales » : %j donne aria-checked=%s", (selected, state) => {
    expect(renderMenu(selected).main).toHaveAttribute("aria-checked", state);
  });

  it("complète un groupe partiel sans toucher aux autres sources", () => {
    const { main, onSourceChange } = renderMenu([
      "atmoMicro",
      "communautaire.nebuleair",
    ]);
    fireEvent.click(main);
    expect(onSourceChange).toHaveBeenCalledExactlyOnceWith([
      "atmoMicro",
      "communautaire.nebuleair",
      "atmoRef",
    ]);
  });

  it("vide un groupe complet sans toucher aux autres sources", () => {
    const { main, onSourceChange } = renderMenu([
      "atmoRef",
      "atmoMicro",
      "communautaire.nebuleair",
    ]);
    fireEvent.click(main);
    expect(onSourceChange).toHaveBeenCalledExactlyOnceWith([
      "communautaire.nebuleair",
    ]);
  });

  it("en mode mobilité, la case du groupe fait sortir du mode", () => {
    const onExitMobilityModeViaSource = vi.fn();
    const { main, onSourceChange } = renderMenu([], {
      isMobileAirMobilityMode: true,
      onExitMobilityModeViaSource,
    });
    fireEvent.click(main);
    expect(onExitMobilityModeViaSource).toHaveBeenCalledExactlyOnceWith([
      "atmoRef",
      "atmoMicro",
    ]);
    expect(onSourceChange).not.toHaveBeenCalled();
  });

  it("range les communautaires en mesures fixes et MobileAir en mobilité", () => {
    const { fixed } = renderMenu([]);
    expect(
      within(fixed).getByTestId("sources-group-communautaire-all")
    ).toBeInTheDocument();
    expect(within(fixed).queryByTestId("mobileair-slot")).toBeNull();
    expect(
      within(screen.getByTestId("sources-section-mobile")).getByTestId(
        "mobileair-slot"
      )
    ).toBeInTheDocument();
  });
});
