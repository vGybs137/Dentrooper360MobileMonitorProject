import { HEALTH, LICENSE_STATUS } from "./contracts.js";
import { createRandom, hash01, hashString, intBetween } from "./random.js";

/**
 * Synthetic estate: fictional clinics, the Windows synchronization installations
 * that serve them and their registered mobile devices. Identifiers are stable for
 * a given seed so every view and reset refers to the same entities.
 *
 * A single service installation can manage several clinics, which is why clinics
 * and installations are modelled separately and joined through `clinicIds`.
 */
const CLINIC_SEEDS = [
  { id: "cust_northgate", code: "NG", name: "Northgate Dental Group", region: "Manchester, UK", country: "GB", plan: "enterprise", devices: 64, regionCode: "eu-west-2" },
  { id: "cust_riverbend", code: "RB", name: "Riverbend Family Dentistry", region: "Austin, US", country: "US", plan: "standard", devices: 41, regionCode: "us-east-1" },
  { id: "cust_kaizen", code: "KZ", name: "Kaizen Dental Studio", region: "Singapore, SG", country: "SG", plan: "enterprise", devices: 58, regionCode: "ap-southeast-1" },
  { id: "cust_helvetia", code: "HV", name: "Helvetia Zahnklinik", region: "Zurich, CH", country: "CH", plan: "enterprise", devices: 37, regionCode: "eu-central-1" },
  { id: "cust_coralbay", code: "CB", name: "Coral Bay Orthodontics", region: "Gold Coast, AU", country: "AU", plan: "standard", devices: 29, regionCode: "ap-southeast-2" },
  { id: "cust_meridian", code: "MD", name: "Meridian Dental Partners", region: "Toronto, CA", country: "CA", plan: "enterprise", devices: 76, regionCode: "ca-central-1" },
  { id: "cust_blueharbor", code: "BH", name: "Blue Harbor Dental", region: "Seattle, US", country: "US", plan: "standard", devices: 52, regionCode: "us-west-2" },
  { id: "cust_sunridge", code: "SR", name: "Sunridge Oral Health", region: "Cape Town, ZA", country: "ZA", plan: "standard", devices: 45, regionCode: "af-south-1" },
];

/** Installations, each managing one or more clinics. */
const SERVICE_SEEDS = [
  { id: "svc_ng_01", hostname: "NG-SYNC-01", clinics: ["cust_northgate"], version: "3.4.1" },
  { id: "svc_rb_01", hostname: "RB-SYNC-01", clinics: ["cust_riverbend", "cust_coralbay"], version: "3.4.1" },
  { id: "svc_kz_01", hostname: "KZ-SYNC-01", clinics: ["cust_kaizen"], version: "3.3.8" },
  { id: "svc_hv_01", hostname: "HV-SYNC-01", clinics: ["cust_helvetia"], version: "3.4.0" },
  { id: "svc_md_01", hostname: "MD-SYNC-01", clinics: ["cust_meridian", "cust_blueharbor"], version: "3.2.9" },
  { id: "svc_sr_01", hostname: "SR-SYNC-01", clinics: ["cust_sunridge"], version: "3.4.1" },
];

const ACCOUNTS_PER_CLINIC = 6;

export function buildCatalog(seed = 20260101) {
  const customers = CLINIC_SEEDS.map((clinic) => {
    const serviceIds = SERVICE_SEEDS.filter((service) => service.clinics.includes(clinic.id)).map((service) => service.id);
    return {
      id: clinic.id,
      code: clinic.code,
      name: clinic.name,
      region: clinic.region,
      country: clinic.country,
      regionCode: clinic.regionCode,
      plan: clinic.plan,
      deviceCount: clinic.devices,
      serviceInstanceCount: serviceIds.length,
      serviceInstanceIds: serviceIds,
      lastSeenAt: 0,
    };
  });

  const services = SERVICE_SEEDS.map((service, index) => {
    const random = createRandom(hashString(`${service.id}:${seed}`));
    const primary = service.clinics[0];
    return {
      id: service.id,
      customerId: primary,
      clinicIds: service.clinics,
      name: "D360 Sync Service",
      hostname: service.hostname,
      version: service.version,
      state: HEALTH.HEALTHY,
      lastHeartbeatAt: null,
      heartbeatLagMs: null,
      reason: "Heartbeat received",
      installedAt: 0,
      lastRestartAt: null,
      licenseStatus: index === 4 ? LICENSE_STATUS.EXPIRING : LICENSE_STATUS.VALID,
      licenseFailureReason: null,
      coreConnectivity: true,
      apiConnectivity: true,
      lastSyncAt: null,
      currentActivity: "Idle",
      uptimeMs: 0,
      resources: {
        cpu: 6 + Math.round(random() * 12),
        memory: 22 + Math.round(random() * 18),
        diskFreeGb: 40 + Math.round(random() * 180),
      },
      heartbeatHistory: [],
    };
  });

  const devices = [];
  const accounts = [];
  for (const customer of customers) {
    for (let index = 0; index < ACCOUNTS_PER_CLINIC; index += 1) {
      accounts.push({
        id: `acc_${customer.code.toLowerCase()}_${String(index + 1).padStart(2, "0")}`,
        providerId: `prv_${customer.code.toLowerCase()}_${String(index + 1).padStart(2, "0")}`,
        customerId: customer.id,
      });
    }

    for (let index = 0; index < customer.deviceCount; index += 1) {
      const random = createRandom(hashString(`${customer.id}:${index}:${seed}`));
      const platform = random() > 0.45 ? "ios" : "android";
      const account = accounts[accounts.length - ACCOUNTS_PER_CLINIC + (index % ACCOUNTS_PER_CLINIC)];
      devices.push({
        id: `dev_${customer.code.toLowerCase()}_${String(index + 1).padStart(3, "0")}`,
        customerId: customer.id,
        platform,
        appVersion: `2.${3 + Math.floor(random() * 4)}.${Math.floor(random() * 9)}`,
        osVersion: platform === "ios" ? `17.${Math.floor(random() * 5)}` : `14.${Math.floor(random() * 4)}`,
        registeredAt: 0,
        lastSeenAt: 0,
        sessionValid: random() > 0.11,
        sessionId: `ses_${customer.code.toLowerCase()}_${String(index + 1).padStart(3, "0")}`,
        accountId: account.id,
        locked: random() > 0.985,
      });
    }
  }

  return { customers, services, devices, accounts };
}

export function customerRegionCode(customers, customerId) {
  return customers.find((customer) => customer.id === customerId)?.regionCode ?? "eu-west-1";
}

/** Every installation that manages a clinic (a clinic may be served by more than one). */
export function servicesForClinic(services, customerId) {
  if (!customerId) return services;
  return services.filter((service) => (service.clinicIds ?? [service.customerId]).includes(customerId));
}

export function clinicsForService(service) {
  return service.clinicIds ?? [service.customerId];
}

/** Deterministic spread used for per-entity and per-operation queue splits. */
export function distribute(seed, key, total, weights) {
  const sum = weights.reduce((acc, item) => acc + item.weight, 0);
  let remaining = total;
  return weights.map((item, index) => {
    if (index === weights.length - 1) return { key: item.key, value: Math.max(0, remaining) };
    const share = Math.round((total * item.weight) / sum + (hash01(seed ^ hashString(key), index) - 0.5) * 1.5);
    const value = Math.max(0, Math.min(remaining, share));
    remaining -= value;
    return { key: item.key, value };
  });
}

export function randomIntFor(seed, key, min, max) {
  const random = createRandom(seed ^ hashString(key));
  return intBetween(random, min, max);
}