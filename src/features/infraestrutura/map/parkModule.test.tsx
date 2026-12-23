import { Component, StrictMode, type ReactNode } from "react";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parkModule } from "./parkModule";

function delayed() {
  const view = vi.fn(({ label }: { label: string }) => <p>{label}</p>);
  let done!: () => void;
  const load = vi.fn(
    () =>
      new Promise<{ default: typeof view }>((resolve) => {
        done = () => resolve({ default: view });
      }),
  );
  const Screen = parkModule(load, <p>Abrindo</p>);
  return { Screen, view, load, finish: () => done() };
}

describe("parkModule", () => {
  it("waits for the guarded mount and presents current props after loading", async () => {
    const { Screen, load, finish } = delayed();
    expect(load).not.toHaveBeenCalled();
    const tree = render(<Screen label="antes" />);
    expect(screen.getByText("Abrindo")).toBeInTheDocument();
    tree.rerender(<Screen label="agora" />);
    await act(async () => finish());
    expect(screen.queryByText("antes")).toBeNull();
    expect(screen.getByText("agora")).toBeInTheDocument();
    tree.unmount();
    render(<Screen label="outra visita" />);
    expect(screen.getByText("outra visita")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("does not mount a component when its import finishes after leaving", async () => {
    const { Screen, view, finish, load } = delayed();
    const tree = render(<Screen label="saída" />);
    tree.unmount();
    await act(async () => finish());
    expect(view).not.toHaveBeenCalled();
    render(<Screen label="nova abertura" />);
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => finish());
    expect(screen.getByText("nova abertura")).toBeInTheDocument();
  });
  it("shares a pending import through a repeated effect setup", async () => {
    const { Screen, load, finish } = delayed();
    render(
      <StrictMode>
        <Screen label="visita" />
      </StrictMode>,
    );
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(screen.getByText("visita")).toBeInTheDocument();
  });
  it("propagates failure to the existing boundary and permits a new attempt", async () => {
    class Guard extends Component<{ children: ReactNode }> {
      override state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      override render() {
        return this.state.failed ? <p>Falha</p> : this.props.children;
      }
    }
    let first = true;
    const Screen = parkModule(async () => {
      if (first) {
        first = false;
        throw new Error("Import failed");
      }
      return { default: () => <p>Pronto</p> };
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const tree = render(
        <Guard>
          <Screen />
        </Guard>,
      );
      expect(await screen.findByText("Falha")).toBeInTheDocument();
      tree.unmount();
      render(
        <Guard>
          <Screen />
        </Guard>,
      );
      expect(await screen.findByText("Pronto")).toBeInTheDocument();
    } finally {
      error.mockRestore();
    }
  });
});
