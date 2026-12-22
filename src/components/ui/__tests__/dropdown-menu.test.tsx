import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu";

/**
 * Un menu fermé reste monté jusqu'à la fin de son animation de sortie. jsdom
 * n'exécute pas les animations : avec un nom d'animation déclaré sur l'état
 * fermé, le contenu reste monté indéfiniment, comme sur un appareil lent
 * pendant ces quelques centaines de millisecondes.
 */
const exitAnimation = document.createElement("style");
exitAnimation.textContent =
  '[role="menu"][data-state="closed"] { animation-name: exit; animation-duration: 150ms; }';

afterEach(() => exitAnimation.remove());

const Menu = () => (
  <DropdownMenu>
    <DropdownMenuTrigger>Valeurs</DropdownMenuTrigger>
    <DropdownMenuContent data-testid="menu">
      <DropdownMenuItem>Horaires</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

describe("DropdownMenu", () => {
  it("se rouvre pendant son animation de fermeture", async () => {
    document.head.appendChild(exitAnimation);
    const user = userEvent.setup();
    render(<Menu />);
    const trigger = screen.getByRole("button", { name: "Valeurs" });

    await user.click(trigger);
    await waitFor(() =>
      expect(trigger).toHaveAttribute("data-state", "open")
    );
    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("data-state", "closed");
    // Encore monté : l'animation de sortie n'est pas terminée.
    expect(screen.getByTestId("menu")).toHaveAttribute("data-state", "closed");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("data-state", "open");
    expect(screen.getByTestId("menu")).toHaveAttribute("data-state", "open");
  });

  it("le déclencheur referme toujours le menu ouvert", async () => {
    const user = userEvent.setup();
    render(<Menu />);
    const trigger = screen.getByRole("button", { name: "Valeurs" });

    await user.click(trigger);
    expect(trigger).toHaveAttribute("data-state", "open");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("data-state", "closed");
  });

  it("un clic ailleurs ferme toujours le menu", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">ailleurs</button>
        <Menu />
      </>
    );
    const trigger = screen.getByRole("button", { name: "Valeurs" });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("data-state", "open");
    await user.click(screen.getByRole("button", { name: "ailleurs" }));
    expect(trigger).toHaveAttribute("data-state", "closed");
  });
});
