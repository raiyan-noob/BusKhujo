import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../src/i18n/LocaleProvider.jsx";
import { AuthProvider } from "../src/components/domain/AuthProvider.jsx";
import { OperatorRevenueView } from "../src/components/operator/OperatorRevenueView.jsx";
import { AdminBookingsView } from "../src/components/admin/AdminBookingsView.jsx";
import { AdminUsersView } from "../src/components/admin/AdminUsersView.jsx";
import { AdminAnalyticsView } from "../src/components/admin/AdminAnalyticsView.jsx";
import { apiClient } from "../src/lib/apiClient.js";
import { authClient } from "../src/lib/authClient.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("TASK-020 & TASK-021: Revenue & Admin Oversight UI", () => {
  it("renders OperatorRevenueView totals and trip breakdown cleanly", () => {
    render(
      <LocaleProvider initialLocale="en">
        <OperatorRevenueView
          initialReport={{
            totals: {
              grossConfirmedBdt: 4500,
              platformFeeBdt: 0,
              confirmedBookingsCount: 2,
              onlineSeatsSold: 3,
              counterBlockedSeats: 4,
              totalTrips: 1,
            },
            byTrip: [
              {
                tripId: "t1",
                departureAt: "2099-12-20T15:00:00.000Z",
                originNameEn: "Dhaka",
                originNameBn: "ঢাকা",
                destinationNameEn: "Sylhet",
                destinationNameBn: "সিলেট",
                coachNumber: "DHK-77",
                confirmedBookingsCount: 2,
                onlineSeatsSold: 3,
                counterBlockedSeats: 4,
                grossConfirmedBdt: 4500,
              },
            ],
          }}
        />
      </LocaleProvider>
    );

    expect(screen.getAllByText("৳4,500")).toHaveLength(2);
    expect(screen.getByText("Dhaka → Sylhet")).toBeInTheDocument();
  });

  it("resolves conflict refunds, suspends users while hiding self-suspend, and renders analytics", async () => {
    const user = userEvent.setup();
    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
    });
    vi.spyOn(apiClient, "get").mockResolvedValue({ bookings: [], conflicts: [], users: [] });
    const patchSpy = vi.spyOn(apiClient, "patch").mockResolvedValue({ ok: true });

    render(
      <LocaleProvider initialLocale="en">
        <AdminBookingsView
          initialBookings={[]}
          initialConflicts={[
            {
              id: "ref-1",
              bookingId: "bk-1",
              amountBdt: 1500,
              reason: "EXPIRED_PAYMENT_CONFLICT",
              status: "PENDING",
              booking: { contactName: "Karim", contactPhone: "+8801712345678" },
              payment: { transactionRef: "TXN-C-1" },
            },
          ]}
        />
      </LocaleProvider>
    );

    await user.click(screen.getByRole("button", { name: "Resolve Refund" }));
    await user.type(screen.getByLabelText(/Bank \/ Gateway Refund Reference/i), "BKASH-991");
    const modalButtons = screen.getAllByRole("button", { name: "Resolve Refund" });
    await user.click(modalButtons[modalButtons.length - 1]);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/admin/refunds/ref-1/resolve", {
        status: "COMPLETED",
        resolutionRef: "BKASH-991",
        resolutionNotes: null,
      });
    });
    cleanup();

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <AdminUsersView
            initialUsers={[
              { id: "admin-1", name: "Self Admin", email: "admin@test.com", role: "ADMIN", status: "ACTIVE" },
              { id: "u-2", name: "Passenger Two", email: "p2@test.com", role: "PASSENGER", status: "ACTIVE" },
            ]}
          />
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Suspend" })).toHaveLength(1);
    });
    const suspendButtons = screen.getAllByRole("button", { name: "Suspend" });
    await user.click(suspendButtons[0]);
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/admin/users/u-2/status", {
        status: "SUSPENDED",
      });
    });
    cleanup();

    render(
      <LocaleProvider initialLocale="en">
        <AdminAnalyticsView
          initialAnalytics={{
            kpis: { totalGrossBdt: 12000, conversionRatePct: 62.5, totalUsers: 40 },
            topRoutes: [{ corridor: "Dhaka -> Cox's Bazar", confirmedBookings: 6, seatsSold: 10, grossBdt: 12000 }],
          }}
        />
      </LocaleProvider>
    );
    expect(screen.getAllByText("৳12,000")).toHaveLength(2);
    expect(screen.getByText("62.5%")).toBeInTheDocument();
  });
});
