import { useEffect, type ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useSession } from "next-auth/react";
import { ToastProvider } from "@/context/ToastContext";
import { sessionFor, unauthenticatedSession } from "../utils/mockAuth";
import { jsonResponse } from "../utils/http";

const panTo = vi.fn();
const fakeMap = { panTo };

vi.mock("next-auth/react", () => ({ useSession: vi.fn() }));
vi.mock("@/app/hooks/useSightingsSocket", () => ({ useSightingsSocket: () => ({ connected: false }) }));
// Stands in for Google Maps: hands the page a map as soon as it mounts, like the real one
vi.mock("@react-google-maps/api", () => ({
  useJsApiLoader: () => ({ isLoaded: true, loadError: undefined }),
  GoogleMap: function GoogleMap({ onLoad, children }: { onLoad: (m: unknown) => void; children: ReactNode }) {
    useEffect(() => onLoad(fakeMap), [onLoad]);
    return <div data-testid="map">{children}</div>;
  },
  Marker: () => null,
  Circle: () => null,
  InfoWindow: () => null,
}));
import MapPage from "@/app/map/page";

const mockUseSession = vi.mocked(useSession);
const getCurrentPosition = vi.fn();
const HERE = { lat: 40.7, lng: -74 };

const found = (resolve: PositionCallback) =>
  resolve({ coords: { latitude: HERE.lat, longitude: HERE.lng } } as GeolocationPosition);
const denied = (_: PositionCallback, reject: PositionErrorCallback) =>
  reject({ code: 1 } as GeolocationPositionError);

function setGeolocation(value: unknown) {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value });
}

// Resolves once the sightings have loaded, so the page has settled
async function openMap() {
  render(
    <ToastProvider>
      <MapPage />
    </ToastProvider>
  );
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await screen.findByText("0 sightings");
}

const showMyArea = () => screen.getByRole("button", { name: /show my area/i });
const reportForm = () => screen.queryByRole("heading", { name: "Report a sighting" });

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSession.mockReturnValue(unauthenticatedSession);
  getCurrentPosition.mockImplementation(found);
  setGeolocation({ getCurrentPosition });
  vi.stubGlobal("google", { maps: { SymbolPath: { CIRCLE: 0 } } }); // used by the pin icon
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    jsonResponse(url.includes("/api/sightings") ? [] : { display_name: "Main St" })
  ));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("MapPage location", () => {
  it.each([
    ["logged out", unauthenticatedSession],
    ["logged in", sessionFor("USER")],
  ])("never asks for location when the map opens (%s)", async (_, session) => {
    mockUseSession.mockReturnValue(session);
    await openMap();

    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(panTo).not.toHaveBeenCalled();
  });

  it("Show my area moves the map without login and without opening the report form", async () => {
    await openMap();
    fireEvent.click(showMyArea());

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(panTo).toHaveBeenCalledWith(HERE);
    expect(reportForm()).toBeNull();
    expect(screen.queryByText("Sign in to add a report")).toBeNull();
  });

  it("says so when location is denied, and lets the user try again", async () => {
    getCurrentPosition.mockImplementation(denied);
    await openMap();
    fireEvent.click(showMyArea());

    expect(await screen.findByText(/couldn't get your location/i)).toBeTruthy();
    expect(panTo).not.toHaveBeenCalled();
    expect((showMyArea() as HTMLButtonElement).disabled).toBe(false);
  });

  it("says so when the browser has no location support", async () => {
    setGeolocation(undefined);
    await openMap();
    fireEvent.click(showMyArea());

    expect(await screen.findByText(/couldn't get your location/i)).toBeTruthy();
  });

  it("Use my location in the report form still drops a pin", async () => {
    mockUseSession.mockReturnValue(sessionFor("USER"));
    await openMap();
    fireEvent.click(screen.getByRole("button", { name: /report a sighting/i }));
    expect(getCurrentPosition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /use my location/i }));

    expect(await screen.findByText(/pin placed/i)).toBeTruthy();
    expect(await screen.findByDisplayValue("Main St")).toBeTruthy();
    expect(panTo).toHaveBeenCalledWith(HERE);
  });
});
