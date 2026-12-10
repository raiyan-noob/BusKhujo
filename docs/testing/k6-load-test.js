import http from "k6/http";
import { check, sleep } from "k6";

/**
 * BusKhujo Staging Load Profile (`TC-048` / `NFR-009`)
 * Run against Staging URL (with test credentials):
 *   k6 run -e BASE_URL=https://staging.buskhujo.example -e SEARCH_DATE=2026-12-25 docs/testing/k6-load-test.js
 */
export const options = {
  scenarios: {
    public_search_and_seatmap: {
      executor: "constant-vus",
      vus: 50,
      duration: "2m",
      exec: "browseTrips",
    },
  },
  thresholds: {
    "http_req_duration{endpoint:search}": ["p(95)<500"],
    "http_req_duration{endpoint:trip_detail}": ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const FROM_HUB = __ENV.FROM_HUB || "dhaka";
const TO_HUB = __ENV.TO_HUB || "coxs-bazar";
const SEARCH_DATE = __ENV.SEARCH_DATE || "2026-12-25";

export function browseTrips() {
  const searchRes = http.get(
    `${BASE_URL}/api/v1/trips/search?from=${FROM_HUB}&to=${TO_HUB}&date=${SEARCH_DATE}`,
    { tags: { endpoint: "search" } }
  );
  check(searchRes, { "search returns 200": (r) => r.status === 200 });

  const body = searchRes.json();
  const firstTripId = body?.trips?.[0]?.id;
  if (firstTripId) {
    const detailRes = http.get(`${BASE_URL}/api/v1/trips/${firstTripId}`, {
      tags: { endpoint: "trip_detail" },
    });
    check(detailRes, { "trip detail returns 200": (r) => r.status === 200 });
  }

  sleep(1);
}
