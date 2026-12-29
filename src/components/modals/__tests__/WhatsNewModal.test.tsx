// @vitest-environment jsdom
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n, { ensureI18n } from "../../../i18n";
import WhatsNewModal from "../WhatsNewModal";
import type { WhatsNewGroup } from "../../../config/whatsNew/types";

beforeAll(() => {
  ensureI18n("fr");
});

const GROUPS: WhatsNewGroup[] = [
  {
    version: null,
    entries: [
      {
        id: "atmomicro-moyenne-journaliere",
        date: "2026-11-30",
        version: null,
        important: true,
        category: "feature",
      },
    ],
  },
  {
    version: "4.0.0",
    entries: [
      {
        id: "signalair-durees",
        date: "2026-11-02",
        version: "4.0.0",
        important: false,
        category: "fix",
      },
    ],
  },
];

const renderModal = (props: Partial<React.ComponentProps<typeof WhatsNewModal>> = {}) => {
  const onClose = vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <WhatsNewModal
        isOpen
        onClose={onClose}
        groups={GROUPS}
        unseenIds={new Set(["atmomicro-moyenne-journaliere"])}
        {...props}
      />
    </I18nextProvider>
  );
  return { onClose };
};

describe("WhatsNewModal", () => {
  it("affiche les groupes, catégories et textes traduits", () => {
    renderModal();

    expect(
      screen.getByRole("dialog", { name: "Quoi de neuf ?" })
    ).toBeInTheDocument();
    expect(screen.getByText("Prochaine version")).toBeInTheDocument();
    expect(screen.getByText("Version 4.0.0")).toBeInTheDocument();
    expect(
      screen.getByText("Moyennes journalières des microcapteurs AtmoSud")
    ).toBeInTheDocument();
    expect(screen.getByText("Correction")).toBeInTheDocument();
  });

  it("met en avant uniquement les nouveautés non vues", () => {
    renderModal();

    const unseen = screen.getByTestId("whats-new-entry-atmomicro-moyenne-journaliere");
    const seen = screen.getByTestId("whats-new-entry-signalair-durees");
    expect(within(unseen).getByText("Nouveau")).toBeInTheDocument();
    expect(within(seen).queryByText("Nouveau")).not.toBeInTheDocument();
  });

  it("se ferme avec Échap et avec le bouton", () => {
    const { onClose } = renderModal();

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByTestId("whats-new-got-it"));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("affiche un message quand il n'y a rien", () => {
    renderModal({ groups: [] });

    expect(
      screen.getByText("Aucune nouveauté pour le moment.")
    ).toBeInTheDocument();
  });

  it("n'affiche rien fermée", () => {
    renderModal({ isOpen: false });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
