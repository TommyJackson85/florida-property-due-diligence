import { NextResponse } from "next/server";
import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import { lookupFloodHazard, FemaError } from "@/lib/fema";
import { lookupParcel, ParcelError, type ParcelResult } from "@/lib/parcel";
import {
  lookupEvacuationZone,
  EvacError,
  type EvacuationResult,
} from "@/lib/evac";
import { lookupWindDesign, WindError, type WindResult } from "@/lib/wind";
import {
  lookupContamination,
  ContaminationError,
  type ContaminationResult,
} from "@/lib/contamination";
import {
  lookupSinkhole,
  SinkholeError,
  type SinkholeResult,
} from "@/lib/sinkhole";

export type CheckSuccess = {
  address: string;
  lat: number;
  lon: number;
  floodZone: string;
  inSpecialFloodHazardArea: boolean;
  source: "FEMA National Flood Hazard Layer";
  retrievedAt: string;
  parcel: ParcelResult | null;
  parcelError: string | null;
  evacuation: EvacuationResult | null;
  evacuationError: string | null;
  wind: WindResult | null;
  windError: string | null;
  contamination: ContaminationResult | null;
  contaminationError: string | null;
  sinkhole: SinkholeResult | null;
  sinkholeError: string | null;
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

    let parcel: ParcelResult | null = null;
    let parcelError: string | null = null;
    try {
      parcel = await lookupParcel(geo.lat, geo.lon);
    } catch (error) {
      if (error instanceof ParcelError) {
        parcelError = error.message;
      } else {
        parcelError = "Parcel data could not be retrieved for this location.";
      }
    }

    let evacuation: EvacuationResult | null = null;
    let evacuationError: string | null = null;
    try {
      evacuation = await lookupEvacuationZone(geo.lat, geo.lon);
    } catch (error) {
      if (error instanceof EvacError) {
        evacuationError = error.message;
      } else {
        evacuationError =
          "Evacuation zone data could not be retrieved for this location.";
      }
    }

    let wind: WindResult | null = null;
    let windError: string | null = null;
    try {
      wind = await lookupWindDesign(geo.lat, geo.lon);
    } catch (error) {
      if (error instanceof WindError) {
        windError = error.message;
      } else {
        windError =
          "Wind design data could not be retrieved for this location.";
      }
    }

    let contamination: ContaminationResult | null = null;
    let contaminationError: string | null = null;
    try {
      contamination = await lookupContamination(geo.lat, geo.lon);
    } catch (error) {
      if (error instanceof ContaminationError) {
        contaminationError = error.message;
      } else {
        contaminationError =
          "Contamination data could not be retrieved for this location.";
      }
    }

    let sinkhole: SinkholeResult | null = null;
    let sinkholeError: string | null = null;
    try {
      sinkhole = await lookupSinkhole(geo.lat, geo.lon);
    } catch (error) {
      if (error instanceof SinkholeError) {
        sinkholeError = error.message;
      } else {
        sinkholeError =
          "Sinkhole / subsidence data could not be retrieved for this location.";
      }
    }

    const result: CheckSuccess = {
      address: geo.address,
      lat: geo.lat,
      lon: geo.lon,
      floodZone: flood.floodZone,
      inSpecialFloodHazardArea: flood.inSpecialFloodHazardArea,
      source: flood.source,
      retrievedAt: flood.retrievedAt,
      parcel,
      parcelError,
      evacuation,
      evacuationError,
      wind,
      windError,
      contamination,
      contaminationError,
      sinkhole,
      sinkholeError,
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
