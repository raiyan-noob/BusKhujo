import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../src/i18n/LocaleProvider.jsx";
import { OperatorTripControlView } from "../src/components/operator/OperatorTripControlView.jsx";
import { apiClient, ApiError } from "../src/lib/apiClient.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_DETAIL = {
  trip: {
    id: "trip-19",
    departureAt: "2099-12-20T16:00:00.000Z",
    routeSummary: {
      routeCode: "DHK-CXB",
      originNameEn: "Dhaka",
      originNameBn: "ঢাকা",
      destinationNameEn: "Cox's Bazar",
      destinationNameBn: "কক্সবাজার",
    },
    busSummary: {
      coachNumber: "DHK-19",
      coachType: "AC",
    },
    seatCounts: { available: 2, locked: 1, booked: 1, blocked: 1 },
    seatLayoutSnapshot: {
      layoutType: "2x2",
      deckCount: 1,
      decks: [
        {
          deckCode: "LOWER",
          rows: 2,
          cols: 4,
          seats: [
            { seatCode: "A1", rowNum: 1, colNum: 1 },
            { seatCode: "A2", rowNum: 1, colNum: 2 },
            { seatCode: "B1", rowNum: 2, colNum: 1 },
            { seatCode: "B2", rowNum: 2, colNum: 2 },
            { seatCode: "B3", rowNum: 2, colNum: 4 },
          ],
        },
      ],
    },
  },
  seats: [
    { seatCode: "A1", status: "AVAILABLE", fareBdt: 1400 },
    { seatCode: "A2", status: "LOCKED", fareBdt: 1400 },
    { seatCode: "B1", status: "BOOKED", fareBdt: 1400 },
    { seatCode: "B2", status: "BLOCKED", fareBdt: 1400 },
    { seatCode: "B3", status: "AVAILABLE", fareBdt: 1400 },
  ],
};

const SAMPLE_MANIFEST = {
  manifest: [
    {
      bookingId: "bk-confirmed",
      pnrCode: "BK-261210-CONF",
      seatCode: "B1",
      passengerName: "Nusrat Jahan",
      passengerPhone: "+8801812345678",
      contactPhone: "+8801812345678",
      boardingStopNameEn: "Gabtoli",
      droppingStopNameEn: "Kolatoli",
      fareBdt: 1400,
    },
  ],
};

describe("TASK-019: Operator Counter Seat Sync & Confirmed Manifest UI", () => {
  it("blocks AVAILABLE seats, recovers cleanly from 409 SEAT_CONFLICT (TC-038), unblocks BLOCKED seats, and shows confirmed manifest", async () => {
    const user = userEvent.setup();
    const patchSpy = vi
      .spyOn(apiClient, "patch")
      .mockResolvedValueOnce({
        ...SAMPLE_DETAIL,
        seats: SAMPLE_DETAIL.seats.map((s) =>
          s.seatCode === "A1" ? { ...s, status: "BLOCKED" } : s
        ),
      })
      .mockRejectedValueOnce(
        new ApiError("Seat B3 cannot be blocked because it is currently LOCKED", {
          status: 409,
          code: "SEAT_CONFLICT",
        })
      )
      .mockResolvedValueOnce({
        ...SAMPLE_DETAIL,
        seats: SAMPLE_DETAIL.seats.map((s) =>
          s.seatCode === "B2" ? { ...s, status: "AVAILABLE" } : s
        ),
      });

    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      ...SAMPLE_DETAIL,
      seats: SAMPLE_DETAIL.seats.map((s) =>
        s.seatCode === "B3" ? { ...s, status: "LOCKED" } : s
      ),
    });

    render(
      <LocaleProvider initialLocale="en">
        <OperatorTripControlView
          tripId="trip-19"
          initialDetail={SAMPLE_DETAIL}
          initialManifest={SAMPLE_MANIFEST}
        />
      </LocaleProvider>
    );

    // Online LOCKED and BOOKED seats are disabled
    expect(screen.getByRole("button", { name: "A2 LOCKED" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "B1 BOOKED" })).toBeDisabled();

    // Counter-block AVAILABLE A1
    await user.click(screen.getByRole("button", { name: "A1 AVAILABLE" }));
    await user.type(screen.getByLabelText(/Counter Reason/i), "Phone hold");
    await user.click(screen.getByRole("button", { name: /Counter-Block Selected/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/operator/trips/trip-19/seats/block", {
        seatCodes: ["A1"],
        reason: "Phone hold",
      });
    });

    // Simulate 409 SEAT_CONFLICT when locking B3 -> renders error & refreshes seat map
    await user.click(screen.getByRole("button", { name: "B3 AVAILABLE" }));
    await user.click(screen.getByRole("button", { name: /Counter-Block Selected/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Seat B3 cannot be blocked because it is currently LOCKED/i)
      ).toBeInTheDocument();
      expect(getSpy).toHaveBeenCalledWith("/api/v1/operator/trips/trip-19");
    });

    // Unblock counter BLOCKED seat B2
    await user.click(screen.getByRole("button", { name: "B2 BLOCKED" }));
    await user.click(screen.getByRole("button", { name: /Unblock Selected/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/operator/trips/trip-19/seats/unblock", {
        seatCodes: ["B2"],
      });
    });

    // Switch to Passenger Manifest tab & inspect confirmed passenger row
    await user.click(screen.getByRole("tab", { name: /Passenger Manifest/i }));
    expect(screen.getByText("BK-261210-CONF")).toBeInTheDocument();
    expect(screen.getByText("Nusrat Jahan")).toBeInTheDocument();
    expect(screen.getByText("Gabtoli → Kolatoli")).toBeInTheDocument();
  });
});
