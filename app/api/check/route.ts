import { NextResponse } from "next/server";
import {
  AddressGuardError,
  normalizeAddressInput,
} from "@/lib/guardrails/address";
import {
  assertFloridaScreeningTarget,
  FloridaGuardError,
} from "@/lib/guardrails/florida";
import { clientKeyFromRequest } from "@/lib/guardrails/client-key";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";
import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import { lookupFloodHazard, FemaError } from "@/lib/fema";
import { attributionNoticesForCheck } from "@/lib/report/attribution";
import { requestHasAcceptedTerms, TERMS_REQUIRED_ERROR } from "@/lib/terms/gate";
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
import {
  lookupWetlands,
  WetlandsError,
  type WetlandsResult,
} from "@/lib/wetlands";
import { lookupCccl, CcclError, type CcclResult } from "@/lib/cccl";
import {
  lookupStormSurge,
  SurgeError,
  type SurgeResult,
} from "@/lib/surge";
import {
  lookupLandUse,
  LandUseError,
  type LandUseResult,
} from "@/lib/landuse";
import { lookupSeaLevelRise, SlrError, type SlrResult } from "@/lib/slr";
import {
  lookupConservation,
  ConservationError,
  type ConservationResult,
} from "@/lib/conservation";
import { lookupOfw, OfwError, type OfwResult } from "@/lib/ofw";
import { lookupErp, ErpError, type ErpResult } from "@/lib/erp";
import { lookupTanks, TanksError, type TanksResult } from "@/lib/tanks";
import {
  lookupHazwaste,
  HazwasteError,
  type HazwasteResult,
} from "@/lib/hazwaste";
import { lookupIcr, IcrError, type IcrResult } from "@/lib/icr";
import {
  lookupImpairedWaters,
  ImpairedError,
  type ImpairedResult,
} from "@/lib/impaired";
import { lookupUic, UicError, type UicResult } from "@/lib/uic";
import { lookupWafr, WafrError, type WafrResult } from "@/lib/wafr";
import { lookupPws, PwsError, type PwsResult } from "@/lib/pws";
import {
  lookupAquatic,
  AquaticError,
  type AquaticResult,
} from "@/lib/aquatic";
import { lookupSeptic, SepticError, type SepticResult } from "@/lib/septic";
import { lookupBmap, BmapError, type BmapResult } from "@/lib/bmap";
import {
  lookupMitigation,
  MitigationError,
  type MitigationResult,
} from "@/lib/mitigation";
import { lookupNnc, NncError, type NncResult } from "@/lib/nnc";
import {
  lookupAquifer,
  AquiferError,
  type AquiferResult,
} from "@/lib/aquifer";
import { lookupArms, ArmsError, type ArmsResult } from "@/lib/arms";
import {
  lookupCleanMarina,
  CleanMarinaError,
  type CleanMarinaResult,
} from "@/lib/clean-marina";

export type CheckSuccess = {
  address: string;
  lat: number;
  lon: number;
  floodZone: string;
  inSpecialFloodHazardArea: boolean;
  source: "FEMA National Flood Hazard Layer";
  retrievedAt: string;
  firmPanelEffectiveDate: string | null;
  attributions: string[];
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
  wetlands: WetlandsResult | null;
  wetlandsError: string | null;
  cccl: CcclResult | null;
  ccclError: string | null;
  surge: SurgeResult | null;
  surgeError: string | null;
  landUse: LandUseResult | null;
  landUseError: string | null;
  seaLevelRise: SlrResult | null;
  seaLevelRiseError: string | null;
  conservation: ConservationResult | null;
  conservationError: string | null;
  ofw: OfwResult | null;
  ofwError: string | null;
  erp: ErpResult | null;
  erpError: string | null;
  tanks: TanksResult | null;
  tanksError: string | null;
  hazwaste: HazwasteResult | null;
  hazwasteError: string | null;
  icr: IcrResult | null;
  icrError: string | null;
  impaired: ImpairedResult | null;
  impairedError: string | null;
  uic: UicResult | null;
  uicError: string | null;
  wafr: WafrResult | null;
  wafrError: string | null;
  pws: PwsResult | null;
  pwsError: string | null;
  aquatic: AquaticResult | null;
  aquaticError: string | null;
  septic: SepticResult | null;
  septicError: string | null;
  bmap: BmapResult | null;
  bmapError: string | null;
  mitigation: MitigationResult | null;
  mitigationError: string | null;
  nnc: NncResult | null;
  nncError: string | null;
  aquifer: AquiferResult | null;
  aquiferError: string | null;
  arms: ArmsResult | null;
  armsError: string | null;
  cleanMarina: CleanMarinaResult | null;
  cleanMarinaError: string | null;
};

export type CheckError = {
  error: string;
};

async function softLookup<T>(
  run: () => Promise<T>,
  isExpectedError: (error: unknown) => error is Error,
  fallbackMessage: string,
): Promise<{ value: T | null; error: string | null }> {
  try {
    return { value: await run(), error: null };
  } catch (error) {
    if (isExpectedError(error)) {
      return { value: null, error: error.message };
    }
    return { value: null, error: fallbackMessage };
  }
}

export async function POST(request: Request) {
  if (!(await requestHasAcceptedTerms(request))) {
    return NextResponse.json<CheckError>(
      { error: TERMS_REQUIRED_ERROR },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<CheckError>(
      { error: "Please send a JSON body with an address." },
      { status: 400 },
    );
  }

  let address: string;
  try {
    const raw =
      typeof body === "object" &&
      body !== null &&
      "address" in body
        ? (body as { address: unknown }).address
        : null;
    address = normalizeAddressInput(raw);
  } catch (error) {
    const message =
      error instanceof AddressGuardError
        ? error.message
        : "Please provide an address string.";
    return NextResponse.json<CheckError>({ error: message }, { status: 400 });
  }

  try {
    consumeRateLimit(clientKeyFromRequest(request), {
      limit: 30,
      windowMs: 60_000,
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json<CheckError>(
        { error: error.message },
        { status: 429 },
      );
    }
    throw error;
  }

  try {
    const geo = await geocodeAddress(address);
    try {
      assertFloridaScreeningTarget({
        matchedAddress: geo.address,
        lat: geo.lat,
        lon: geo.lon,
      });
    } catch (error) {
      if (error instanceof FloridaGuardError) {
        return NextResponse.json<CheckError>(
          { error: error.message },
          { status: 400 },
        );
      }
      throw error;
    }
    const flood = await lookupFloodHazard(geo.lat, geo.lon);

    const [
      parcelResult,
      evacuationResult,
      windResult,
      contaminationResult,
      sinkholeResult,
      wetlandsResult,
      ccclResult,
      surgeResult,
      landUseResult,
      seaLevelRiseResult,
      conservationResult,
      ofwResult,
      erpResult,
      tanksResult,
      hazwasteResult,
      icrResult,
      impairedResult,
      uicResult,
      wafrResult,
      pwsResult,
      aquaticResult,
      septicResult,
      bmapResult,
      mitigationResult,
      nncResult,
      aquiferResult,
      armsResult,
      cleanMarinaResult,
    ] = await Promise.all([
      softLookup(
        () => lookupParcel(geo.lat, geo.lon),
        (error): error is ParcelError => error instanceof ParcelError,
        "Parcel data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupEvacuationZone(geo.lat, geo.lon),
        (error): error is EvacError => error instanceof EvacError,
        "Evacuation zone data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupWindDesign(geo.lat, geo.lon),
        (error): error is WindError => error instanceof WindError,
        "Wind design data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupContamination(geo.lat, geo.lon),
        (error): error is ContaminationError =>
          error instanceof ContaminationError,
        "Contamination data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupSinkhole(geo.lat, geo.lon),
        (error): error is SinkholeError => error instanceof SinkholeError,
        "Sinkhole / subsidence data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupWetlands(geo.lat, geo.lon),
        (error): error is WetlandsError => error instanceof WetlandsError,
        "Wetlands data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupCccl(geo.lat, geo.lon),
        (error): error is CcclError => error instanceof CcclError,
        "Coastal construction control line data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupStormSurge(geo.lat, geo.lon),
        (error): error is SurgeError => error instanceof SurgeError,
        "Storm surge zone data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupLandUse(geo.lat, geo.lon),
        (error): error is LandUseError => error instanceof LandUseError,
        "Land use / land cover data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupSeaLevelRise(geo.lat, geo.lon),
        (error): error is SlrError => error instanceof SlrError,
        "Sea level rise data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupConservation(geo.lat, geo.lon),
        (error): error is ConservationError =>
          error instanceof ConservationError,
        "Conservation / state lands data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupOfw(geo.lat, geo.lon),
        (error): error is OfwError => error instanceof OfwError,
        "Outstanding Florida Waters data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupErp(geo.lat, geo.lon),
        (error): error is ErpError => error instanceof ErpError,
        "Environmental Resource Permit data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupTanks(geo.lat, geo.lon),
        (error): error is TanksError => error instanceof TanksError,
        "Storage tank data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupHazwaste(geo.lat, geo.lon),
        (error): error is HazwasteError => error instanceof HazwasteError,
        "Hazardous waste data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupIcr(geo.lat, geo.lon),
        (error): error is IcrError => error instanceof IcrError,
        "Institutional controls data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupImpairedWaters(geo.lat, geo.lon),
        (error): error is ImpairedError => error instanceof ImpairedError,
        "Impaired waters data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupUic(geo.lat, geo.lon),
        (error): error is UicError => error instanceof UicError,
        "Underground injection well data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupWafr(geo.lat, geo.lon),
        (error): error is WafrError => error instanceof WafrError,
        "Wastewater / NPDES stormwater data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupPws(geo.lat, geo.lon),
        (error): error is PwsError => error instanceof PwsError,
        "Public water supply data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupAquatic(geo.lat, geo.lon),
        (error): error is AquaticError => error instanceof AquaticError,
        "Aquatic preserve data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupSeptic(geo.lat, geo.lon),
        (error): error is SepticError => error instanceof SepticError,
        "Septic system data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupBmap(geo.lat, geo.lon),
        (error): error is BmapError => error instanceof BmapError,
        "BMAP / restoration plan data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupMitigation(geo.lat, geo.lon),
        (error): error is MitigationError => error instanceof MitigationError,
        "Mitigation bank data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupNnc(geo.lat, geo.lon),
        (error): error is NncError => error instanceof NncError,
        "Numeric nutrient criteria data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupAquifer(geo.lat, geo.lon),
        (error): error is AquiferError => error instanceof AquiferError,
        "Aquifer DRASTIC data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupArms(geo.lat, geo.lon),
        (error): error is ArmsError => error instanceof ArmsError,
        "Air quality / ARMS data could not be retrieved for this location.",
      ),
      softLookup(
        () => lookupCleanMarina(geo.lat, geo.lon),
        (error): error is CleanMarinaError =>
          error instanceof CleanMarinaError,
        "Clean Marina / Clean Vessel Act data could not be retrieved for this location.",
      ),
    ]);

    const result: CheckSuccess = {
      address: geo.address,
      lat: geo.lat,
      lon: geo.lon,
      floodZone: flood.floodZone,
      inSpecialFloodHazardArea: flood.inSpecialFloodHazardArea,
      source: flood.source,
      retrievedAt: flood.retrievedAt,
      firmPanelEffectiveDate: flood.firmPanelEffectiveDate,
      attributions: attributionNoticesForCheck({
        firmPanelEffectiveDate: flood.firmPanelEffectiveDate,
      }),
      parcel: parcelResult.value,
      parcelError: parcelResult.error,
      evacuation: evacuationResult.value,
      evacuationError: evacuationResult.error,
      wind: windResult.value,
      windError: windResult.error,
      contamination: contaminationResult.value,
      contaminationError: contaminationResult.error,
      sinkhole: sinkholeResult.value,
      sinkholeError: sinkholeResult.error,
      wetlands: wetlandsResult.value,
      wetlandsError: wetlandsResult.error,
      cccl: ccclResult.value,
      ccclError: ccclResult.error,
      surge: surgeResult.value,
      surgeError: surgeResult.error,
      landUse: landUseResult.value,
      landUseError: landUseResult.error,
      seaLevelRise: seaLevelRiseResult.value,
      seaLevelRiseError: seaLevelRiseResult.error,
      conservation: conservationResult.value,
      conservationError: conservationResult.error,
      ofw: ofwResult.value,
      ofwError: ofwResult.error,
      erp: erpResult.value,
      erpError: erpResult.error,
      tanks: tanksResult.value,
      tanksError: tanksResult.error,
      hazwaste: hazwasteResult.value,
      hazwasteError: hazwasteResult.error,
      icr: icrResult.value,
      icrError: icrResult.error,
      impaired: impairedResult.value,
      impairedError: impairedResult.error,
      uic: uicResult.value,
      uicError: uicResult.error,
      wafr: wafrResult.value,
      wafrError: wafrResult.error,
      pws: pwsResult.value,
      pwsError: pwsResult.error,
      aquatic: aquaticResult.value,
      aquaticError: aquaticResult.error,
      septic: septicResult.value,
      septicError: septicResult.error,
      bmap: bmapResult.value,
      bmapError: bmapResult.error,
      mitigation: mitigationResult.value,
      mitigationError: mitigationResult.error,
      nnc: nncResult.value,
      nncError: nncResult.error,
      aquifer: aquiferResult.value,
      aquiferError: aquiferResult.error,
      arms: armsResult.value,
      armsError: armsResult.error,
      cleanMarina: cleanMarinaResult.value,
      cleanMarinaError: cleanMarinaResult.error,
    };

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof GeocodeError || error instanceof FemaError) {
      return NextResponse.json<CheckError>(
        { error: error.message },
        { status: error.status },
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
