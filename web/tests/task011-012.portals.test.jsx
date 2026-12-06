import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../src/i18n/LocaleProvider.jsx";
import { AuthProvider } from "../src/components/domain/AuthProvider.jsx";
import { AdminOperatorsView } from "../src/components/admin/AdminOperatorsView.jsx";
import { AdminLocationsView } from "../src/components/admin/AdminLocationsView.jsx";
import { OperatorShell } from "../src/components/operator/OperatorShell.jsx";
import { LayoutPreviewGrid } from "../src/components/operator/LayoutPreviewGrid.jsx";
import { OperatorFleetView } from "../src/components/operator/OperatorFleetView.jsx";
import { OperatorTripsView } from "../src/components/operator/OperatorTripsView.jsx";
import { apiClient } from "../src/lib/apiClient.js";
import { authClient } from "../src/lib/authClient.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("TASK-011: Admin Operators & Locations Portal", () => {
  it("lists pending operators, calls approve API, and creates operator via modal", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "get").mockResolvedValue({ operators: [] });
    const patchSpy = vi.spyOn(apiClient, "patch").mockResolvedValue({ ok: true });
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ ok: true });

    render(
      <LocaleProvider initialLocale="en">
        <AdminOperatorsView
          initialOperators={[
            {
              id: "op1",
              nameEn: "Star Line",
              nameBn: "স্টার লাইন",
              contactPhone: "+8801811223344",
              tradeLicenseNo: "TL-55",
              approvalStatus: "PENDING",
            },
          ]}
        />
      </LocaleProvider>
    );

    expect(screen.getByText("Star Line")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/admin/operators/op1/approve", {});
    });

    await user.click(screen.getByRole("button", { name: "+ Create Operator" }));
    await user.type(screen.getByLabelText(/Owner Full Name/i), "Hasan");
    await user.type(screen.getByLabelText(/Owner Login Email/i), "hasan@op.test");
    await user.type(screen.getByLabelText(/Initial Password/i), "Password123!");
    await user.type(screen.getByLabelText(/Company Name \(English\)/i), "Desh Travels");
    await user.type(screen.getByLabelText(/Bangladeshi Mobile Number/i), "01912345678");

    const submitButtons = screen.getAllByRole("button", { name: "+ Create Operator" });
    await user.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/v1/admin/operators",
        expect.objectContaining({
          ownerEmail: "hasan@op.test",
          nameEn: "Desh Travels",
          contactPhone: "+8801912345678",
        })
      );
    });
  });

  it("adds a standardized BD location hub from AdminLocationsView", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "get").mockResolvedValue({ locations: [] });
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ ok: true });

    render(
      <LocaleProvider initialLocale="en">
        <AdminLocationsView initialLocations={[]} />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Slug/i), "bandarban");
    await user.type(screen.getByLabelText(/Name \(English\)/i), "Bandarban");
    await user.type(screen.getByLabelText(/Name \(Bangla\)/i), "বান্দরবান");
    await user.type(screen.getByLabelText(/Division \(English\)/i), "Chattogram");
    await user.type(screen.getByLabelText(/Division \(Bangla\)/i), "চট্টগ্রাম");
    await user.click(screen.getByRole("button", { name: "Add Hub" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/v1/admin/locations", {
        slug: "bandarban",
        nameEn: "Bandarban",
        nameBn: "বান্দরবান",
        divisionEn: "Chattogram",
        divisionBn: "চট্টগ্রাম",
        isActive: true,
      });
    });
  });
});

describe("TASK-012: Operator Gate, Seat Layout Preview & Trip Scheduler", () => {
  it("locks supply portal behind PENDING gate banner and unlocks when APPROVED", async () => {
    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "u1", name: "Op User", email: "op@test.com", role: "PASSENGER" },
    });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <OperatorShell initialOperator={{ approvalStatus: "PENDING", nameEn: "Pending Co" }}>
            <div>Secret Supply Form</div>
          </OperatorShell>
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("operator-pending-gate")).toBeInTheDocument();
    });
    expect(screen.queryByText("Secret Supply Form")).not.toBeInTheDocument();

    cleanup();

    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "u1", name: "Op User", email: "op@test.com", role: "OPERATOR" },
    });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <OperatorShell initialOperator={{ approvalStatus: "APPROVED", nameEn: "Approved Co" }}>
            <div>Secret Supply Form</div>
          </OperatorShell>
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Secret Supply Form")).toBeInTheDocument();
    });
  });

  it("renders live LayoutPreviewGrid for 2x2 (36 seats) and SLEEPER_2x1 (30 seats, 2 decks) and switches in OperatorFleetView", async () => {
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <LayoutPreviewGrid layoutType="2x2" rows={9} deckCount={1} />
      </LocaleProvider>
    );
    expect(screen.getByTestId("layout-total-seats")).toHaveTextContent("Total Seats: 36");
    expect(screen.getByText("A1")).toBeInTheDocument();
    expect(screen.getByText("I4")).toBeInTheDocument();

    cleanup();

    render(
      <LocaleProvider initialLocale="en">
        <OperatorFleetView initialLayouts={[]} initialBuses={[]} />
      </LocaleProvider>
    );

    expect(screen.getByTestId("layout-total-seats")).toHaveTextContent("Total Seats: 36");

    await user.selectOptions(screen.getByLabelText(/Coach Layout Type/i), "SLEEPER_2x1");
    expect(screen.getByTestId("layout-total-seats")).toHaveTextContent("Total Seats: 30");
    expect(screen.getByRole("tab", { name: "Lower Deck" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Upper Deck" })).toBeInTheDocument();
    expect(screen.getByText("L-A1")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Upper Deck" }));
    expect(screen.getByText("U-A1")).toBeInTheDocument();
  });

  it("submits Asia/Dhaka trip schedule with BDT fare and cutoff from OperatorTripsView", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "get").mockResolvedValue({ routes: [], buses: [], trips: [] });
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ ok: true });

    render(
      <LocaleProvider initialLocale="en">
        <OperatorTripsView
          initialRoutes={[{ id: "r1", routeCode: "DHK-CXB-01" }]}
          initialBuses={[{ id: "b1", coachNumber: "DM-11", titleEn: "Hino", coachType: "AC" }]}
          initialTrips={[]}
        />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Departure Date/i), "2027-12-10");
    await user.type(screen.getByLabelText(/Arrival Date/i), "2027-12-11");
    await user.click(screen.getByRole("button", { name: /Publish Trip/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/v1/operator/trips", {
        routeId: "r1",
        busId: "b1",
        departureDate: "2027-12-10",
        departureTime: "22:30",
        arrivalDate: "2027-12-11",
        arrivalTime: "08:30",
        baseFareBdt: 1400,
        bookingCutoffMinutes: 30,
      });
    });
  });
});
