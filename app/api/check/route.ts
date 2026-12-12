import { NextResponse } from "next/server";
import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import { lookupFloodHazard, FemaError } from "@/lib/fema";

export type CheckSuccess = {
  address: string;
  lat: number;
  lon: number;
  floodZone: string;
  inSpecialFloodHazardArea: boolean;
  source: "FEMA National Flood Hazard Layer";
  retrievedAt: string;
};

export type CheckError = {
  error: string;
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<CheckError>(
      { error: "Please send a JSON body with an address." },
      { status: 400 },
    );
  }

  const address =
    typeof body === "object" &&
    body !== null &&
    "address" in body &&
    typeof (body as { address: unknown }).address === "string"
      ? (body as { address: string }).address
      : null;

  if (address === null) {
    return NextResponse.json<CheckError>(
      { error: "Please provide an address string." },
      { status: 400 },
    );
  }

  try {
    const geo = await geocodeAddress(address);
    const flood = await lookupFloodHazard(geo.lat, geo.lon);

    const result: CheckSuccess = {
      address: geo.address,
      lat: geo.lat,
      lon: geo.lon,
      floodZone: flood.floodZone,
      inSpecialFloodHazardArea: flood.inSpecialFloodHazardArea,
      source: flood.source,
      retrievedAt: flood.retrievedAt,
    };

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof GeocodeError || error instanceof FemaError) {
      return NextResponse.json<CheckError>(
        { error: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json<CheckError>(
      {
        error:
          "Something went wrong while checking this address. Please try again later.",
      },
      { status: 500 },
    );
  }
}
