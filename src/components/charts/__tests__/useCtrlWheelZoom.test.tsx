// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useCtrlWheelZoom } from "../hooks/useCtrlWheelZoom";

/**
 * Le conteneur écoute en capture ; l'enfant joue le canevas d'amCharts, qui
 * zoome s'il reçoit l'événement.
 */
const Harness: React.FC<{ onChartWheel: () => void }> = ({ onChartWheel }) => {
  const { ref, showHint } = useCtrlWheelZoom();
  const chartRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = chartRef.current!;
    el.addEventListener("wheel", onChartWheel);
    return () => el.removeEventListener("wheel", onChartWheel);
  }, [onChartWheel]);
  return (
    <div ref={ref}>
      <div ref={chartRef} data-testid="chart" />
      {showHint ? <span>indication</span> : null}
    </div>
  );
};

const wheel = (init: WheelEventInit) => {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  act(() => {
    screen.getByTestId("chart").dispatchEvent(event);
  });
  return event;
};

describe("useCtrlWheelZoom", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("arrête la molette sans Ctrl avant le graphique, sans bloquer la page", () => {
    vi.useFakeTimers();
    const onChartWheel = vi.fn();
    render(<Harness onChartWheel={onChartWheel} />);

    const event = wheel({ deltaY: 100 });

    expect(onChartWheel).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(screen.getByText("indication")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(screen.queryByText("indication")).not.toBeInTheDocument();
  });

  it.each([
    ["Ctrl + molette", { deltaY: 100, ctrlKey: true }],
    ["⌘ + molette", { deltaY: 100, metaKey: true }],
    ["geste horizontal", { deltaX: 80, deltaY: 5 }],
  ])("laisse passer %s jusqu'au graphique", (_, init) => {
    const onChartWheel = vi.fn();
    render(<Harness onChartWheel={onChartWheel} />);

    wheel(init);

    expect(onChartWheel).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("indication")).not.toBeInTheDocument();
  });
});
