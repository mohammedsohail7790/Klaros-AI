import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock, replace: vi.fn() }), usePathname: () => "/" }));

import { BuildCta } from "@/components/marketing/BuildCta";
import { HeroIdeaForm } from "@/components/marketing/HeroIdeaForm";

describe("marketing → application flow", () => {
  beforeEach(() => {
    sessionStorage.clear();
    pushMock.mockReset();
  });

  it("Build My Business goes to sign-up for visitors and straight into the product when signed in", async () => {
    const { unmount } = render(<BuildCta />);
    expect(screen.getByRole("link", { name: /Build My Business/ })).toHaveAttribute("href", "/register");
    unmount();
    sessionStorage.setItem("klaros_access_token", "t");
    render(<BuildCta />);
    await waitFor(() => expect(screen.getByRole("link", { name: /Build My Business/ })).toHaveAttribute("href", "/business"));
  });

  it("carries the typed idea into the app through sign-up", () => {
    render(<HeroIdeaForm />);
    fireEvent.change(screen.getByLabelText("What are you building?"), { target: { value: "A dropshipping store" } });
    fireEvent.click(screen.getByRole("button", { name: /Build My Business/ }));
    expect(sessionStorage.getItem("klaros_pending_idea")).toBe("A dropshipping store");
    expect(pushMock).toHaveBeenCalledWith("/register");
  });

  it("goes straight to the product when already signed in", () => {
    sessionStorage.setItem("klaros_access_token", "t");
    render(<HeroIdeaForm />);
    fireEvent.click(screen.getByRole("button", { name: /Build My Business/ }));
    expect(pushMock).toHaveBeenCalledWith("/business");
  });

});
