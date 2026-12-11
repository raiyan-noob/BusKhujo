import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../src/i18n/LocaleProvider.jsx";
import { AuthProvider } from "../src/components/domain/AuthProvider.jsx";
import { RouteSearchForm } from "../src/components/search/RouteSearchForm.jsx";
import { SearchResultsView } from "../src/components/search/SearchResultsView.jsx";
import { SeatMapGrid } from "../src/components/trips/SeatMapGrid.jsx";
import { TripDetailsView } from "../src/components/trips/TripDetailsView.jsx";
import { CheckoutReviewView } from "../src/components/bookings/CheckoutReviewView.jsx";
import { CheckoutPayView } from "../src/components/bookings/CheckoutPayView.jsx";
import { DigitalTicketCard } from "../src/components/bookings/DigitalTicketCard.jsx";
import { PassengerDashboardView } from "../src/components/bookings/PassengerDashboardView.jsx";
import { authClient } from "../src/lib/authClient.js";

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParamsValue = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => mockSearchParamsValue,
}));

beforeEach(() => {
  mockPush.mockReset();
  mockReplace.mockReset();
  mockSearchParamsValue = new URLSearchParams();
  vi.spyOn(authClient, "getSession").mockResolvedValue({ user: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_LOCATIONS = [
  { id: "loc1", slug: "dhaka", nameEn: "Dhaka", nameBn: "ঢাকা" },
  { id: "loc2", slug: "coxs-bazar", nameEn: "Cox's Bazar", nameBn: "কক্সবাজার" },
];

describe("TASK-016: RouteSearchForm & SearchResultsView", () => {
  it("swaps origin/destination hubs, blocks identical cities, and submits search", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <RouteSearchForm
          initialFrom="dhaka"
          initialTo="coxs-bazar"
          initialDate="2099-12-20"
          initialLocations={SAMPLE_LOCATIONS}
          onSubmitSearch={onSubmit}
        />
      </LocaleProvider>
    );

    const fromSelect = screen.getByLabelText("From");
    const toSelect = screen.getByLabelText("To");
    expect(fromSelect).toHaveValue("dhaka");
    expect(toSelect).toHaveValue("coxs-bazar");

    await user.click(screen.getByRole("button", { name: "Swap origin and destination" }));
    expect(fromSelect).toHaveValue("coxs-bazar");
    expect(toSelect).toHaveValue("dhaka");

    await user.selectOptions(fromSelect, "dhaka");
    await user.click(screen.getByRole("button", { name: "Search Buses" }));
    expect(screen.getByText("Origin and destination cannot be the same.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.selectOptions(toSelect, "coxs-bazar");
    await user.click(screen.getByRole("button", { name: "Search Buses" }));
    expect(onSubmit).toHaveBeenCalledWith({
      from: "dhaka",
      to: "coxs-bazar",
      date: "2099-12-20",
    });
  });

  it("renders TripSummaryCard list and sold-out state inside SearchResultsView", () => {
    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <SearchResultsView
            initialFrom="dhaka"
            initialTo="coxs-bazar"
            initialDate="2099-12-20"
            initialLocations={SAMPLE_LOCATIONS}
            initialTrips={[
              {
                id: "trip1",
                departureAt: "2099-12-20T02:00:00.000Z",
                arrivalAt: "2099-12-20T12:00:00.000Z",
                durationMinutes: 600,
                minFareBdt: 1400,
                availableSeats: 12,
                totalSeats: 36,
                operator: { id: "op1", nameEn: "Green Line", nameBn: "গ্রীন লাইন" },
                bus: { id: "b1", coachType: "AC", coachNumber: "DHK-10", titleEn: "Scania" },
                route: {
                  id: "r1",
                  origin: SAMPLE_LOCATIONS[0],
                  destination: SAMPLE_LOCATIONS[1],
                },
              },
            ]}
          />
        </AuthProvider>
      </LocaleProvider>
    );

    expect(screen.getByText("Green Line")).toBeInTheDocument();
    expect(screen.getByText("৳1,400")).toBeInTheDocument();
    expect(screen.getByText(/12 seats left/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Seats" })).toHaveAttribute("href", "/trips/trip1");
  });
});

describe("TASK-017: SeatMapGrid, Bangla Fallback & Auth-Preserving Redirect", () => {
  it("enforces 4-seat cap (TC-025), accessible labels (TC-051), and SLEEPER deck tabs", async () => {
    const user = userEvent.setup();
    const snapshot = {
      layoutType: "SLEEPER_2x1",
      deckCount: 2,
      decks: [
        {
          deckCode: "LOWER",
          rows: 2,
          cols: 4,
          seats: [
            { seatCode: "L-A1", rowNum: 1, colNum: 1 },
            { seatCode: "L-A2", rowNum: 1, colNum: 2 },
            { seatCode: "L-A3", rowNum: 1, colNum: 4 },
            { seatCode: "L-B1", rowNum: 2, colNum: 1 },
            { seatCode: "L-B2", rowNum: 2, colNum: 2 },
          ],
        },
        {
          deckCode: "UPPER",
          rows: 1,
          cols: 4,
          seats: [{ seatCode: "U-A1", rowNum: 1, colNum: 1 }],
        },
      ],
    };
    const seats = [
      { seatCode: "L-A1", fareBdt: 1500, status: "AVAILABLE" },
      { seatCode: "L-A2", fareBdt: 1500, status: "AVAILABLE" },
      { seatCode: "L-A3", fareBdt: 1500, status: "AVAILABLE" },
      { seatCode: "L-B1", fareBdt: 1500, status: "AVAILABLE" },
      { seatCode: "L-B2", fareBdt: 1500, status: "AVAILABLE" },
      { seatCode: "U-A1", fareBdt: 1500, status: "BOOKED" },
    ];

    let selected = [];
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <SeatMapGrid
          snapshot={snapshot}
          seats={seats}
          selectedCodes={selected}
          onSelectionChange={(next) => {
            selected = next;
          }}
        />
      </LocaleProvider>
    );

    const a1Btn = screen.getByRole("button", { name: "L-A1, Available, ৳1,500" });
    expect(a1Btn).toBeEnabled();

    await user.click(a1Btn);
    rerender(
      <LocaleProvider initialLocale="en">
        <SeatMapGrid
          snapshot={snapshot}
          seats={seats}
          selectedCodes={["L-A1", "L-A2", "L-A3", "L-B1"]}
          onSelectionChange={(next) => {
            selected = next;
          }}
        />
      </LocaleProvider>
    );

    await user.click(screen.getByRole("button", { name: "L-B2, Available, ৳1,500" }));
    expect(screen.getByText("Maximum 4 seats allowed per booking.")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Upper Deck" }));
    expect(screen.getByRole("button", { name: "U-A1, Sold, ৳1,500" })).toBeDisabled();
  });

  it("renders Bangla fallback stop name (TC-024) and preserves ?seats= across auth redirect", async () => {
    const user = userEvent.setup();
    const tripData = {
      trip: {
        id: "trip99",
        departureAt: "2099-12-20T02:00:00.000Z",
        arrivalAt: "2099-12-20T12:00:00.000Z",
        baseFareBdt: 1200,
        isBookingOpen: true,
        operator: { id: "op1", nameEn: "Hanif", nameBn: "হানিফ" },
        bus: { coachType: "AC", coachNumber: "DHK-55" },
        route: {
          origin: SAMPLE_LOCATIONS[0],
          destination: SAMPLE_LOCATIONS[1],
          stops: [
            { id: "s1", nameEn: "Fakirapool", nameBn: null, stopType: "BOARDING", offsetMinutes: 0 },
            { id: "s2", nameEn: "Kolatoli", nameBn: "কলাতলী", stopType: "DROPPING", offsetMinutes: 500 },
          ],
        },
        seatLayoutSnapshot: {
          layoutType: "2x2",
          deckCount: 1,
          decks: [
            {
              deckCode: "LOWER",
              rows: 1,
              cols: 4,
              seats: [{ seatCode: "A1", rowNum: 1, colNum: 1 }],
            },
          ],
        },
      },
      seats: [{ seatCode: "A1", fareBdt: 1200, status: "AVAILABLE" }],
    };

    render(
      <LocaleProvider initialLocale="bn">
        <AuthProvider>
          <TripDetailsView tripId="trip99" initialData={tripData} />
        </AuthProvider>
      </LocaleProvider>
    );

    await user.click(screen.getByRole("button", { name: "A1, খালি, ৳১,২০০" }));
    const continueButtons = screen.getAllByRole("button", { name: "এগিয়ে যান" });
    await user.click(continueButtons[0]);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        "/auth/login?redirect=%2Ftrips%2Ftrip99%3Fseats%3DA1"
      );
    });

    await user.click(screen.getByRole("tab", { name: "স্টপেজ ও নীতিমালা" }));
    expect(screen.getByText("Fakirapool")).toBeInTheDocument();
  });
});

describe("TASK-018: Checkout, SSLCommerz Stub Pay, E-Ticket & Dashboard", () => {
  it("requires non-cancellable checkbox, blocks expired payment (TC-031), and renders printable ticket without cancel button (TC-040)", async () => {
    const user = userEvent.setup();
    const activeBooking = {
      id: "bk1",
      tripId: "trip1",
      status: "PENDING_PAYMENT",
      holdExpiresAt: new Date(Date.now() + 180_000).toISOString(),
      subtotalBdt: 1400,
      serviceFeeBdt: 0,
      totalAmountBdt: 1400,
      contactName: "Rafiq",
      contactPhone: "+8801712345678",
      tripSnapshot: {
        originNameEn: "Dhaka",
        destinationNameEn: "Cox's Bazar",
        operatorNameEn: "Green Line",
        coachNumber: "DHK-10",
        coachType: "AC",
        departureAt: "2099-12-20T02:00:00.000Z",
        boardingStopNameEn: "Gabtoli",
        droppingStopNameEn: "Kolatoli",
        seatCodes: ["A1"],
      },
    };

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <CheckoutReviewView bookingId="bk1" initialBooking={activeBooking} />
        </AuthProvider>
      </LocaleProvider>
    );

    const proceedBtn = screen.getByRole("button", { name: "Proceed to Payment" });
    expect(proceedBtn).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    expect(proceedBtn).toBeEnabled();
    cleanup();

    const expiredBooking = {
      ...activeBooking,
      status: "EXPIRED",
      holdExpiresAt: new Date(Date.now() - 10_000).toISOString(),
    };
    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <CheckoutPayView bookingId="bk1" initialBooking={expiredBooking} />
        </AuthProvider>
      </LocaleProvider>
    );
    expect(screen.getByText("Your 5-minute seat hold has expired.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay with SSLCommerz" })).toBeDisabled();
    cleanup();

    const confirmedBooking = {
      ...activeBooking,
      status: "CONFIRMED",
      pnrCode: "BK-261220-AB23",
      passengers: [{ seatCode: "A1", fareBdt: 1400, passengerName: "Rafiq" }],
    };
    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <DigitalTicketCard bookingId="bk1" initialBooking={confirmedBooking} paymentSuccess />
        </AuthProvider>
      </LocaleProvider>
    );
    expect(
      screen.getByText(/Payment verified with SSLCommerz! Your confirmed digital e-ticket is ready below\./i)
    ).toBeInTheDocument();
    expect(screen.getAllByText("BK-261220-AB23")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument();
    cleanup();

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <CheckoutPayView bookingId="bk1" initialBooking={activeBooking} paymentStatus="cancelled" />
        </AuthProvider>
      </LocaleProvider>
    );
    expect(
      screen.getByText(/Payment was cancelled before completion/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay with SSLCommerz" })).toBeEnabled();
    cleanup();

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <PassengerDashboardView initialBookings={[confirmedBooking]} />
        </AuthProvider>
      </LocaleProvider>
    );
    expect(screen.getByRole("link", { name: "View E-Ticket" })).toHaveAttribute(
      "href",
      "/tickets/bk1"
    );
    expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument();
  });
});
