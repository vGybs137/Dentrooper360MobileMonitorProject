/**
 * Cross-component investigation.
 *
 * Navigation only follows identifiers that actually exist on both sides
 * (clinic, service, correlation ID, batch ID, device). When the correlation data
 * is missing the link is omitted rather than guessed.
 */

function clinicLink(customer) {
  return { label: customer.name, to: "/clinics/$customerId", params: { customerId: customer.id } };
}

export function clinicInvestigation(snapshot, customerId) {
  const customer = snapshot.customers.find((item) => item.id === customerId);
  if (!customer) return null;
  const services = snapshot.services.filter((service) => service.clinicIds?.includes(customerId));
  const failedRuns = snapshot.syncExecutions.filter((execution) => execution.customerId === customerId && execution.status === "failed").slice(0, 8);
  const correlationIds = new Set(failedRuns.map((execution) => execution.correlationId));
  const apiRequests = snapshot.apiRequests.filter((request) => request.customerId === customerId && request.status >= 500).slice(0, 8);
  const dbInstances = snapshot.dbInstances.filter((instance) => instance.customerId === customerId);
  const mobileErrors = snapshot.mobileErrors.filter((error) => error.customerId === customerId).slice(0, 8);
  const license = snapshot.licenseValidations.find((record) => record.customerId === customerId) ?? null;
  const relatedEvents = snapshot.events.filter((event) => correlationIds.has(event.correlationId)).slice(0, 8);

  return {
    clinic: customer,
    services,
    failedRuns,
    apiRequests,
    dbInstances,
    mobileErrors,
    license,
    relatedEvents,
    links: [
      { label: "Clinic dashboard", to: "/clinics/$customerId", params: { customerId } },
      { label: "Synchronization", to: "/monitoring/synchronization", search: { clinic: customerId } },
      { label: "Outbox queues", to: "/monitoring/outbox-queues", search: { clinic: customerId } },
      { label: "Windows services", to: "/monitoring/windows-services", search: { clinic: customerId } },
      { label: "Authentication", to: "/monitoring/auth-security", search: { clinic: customerId } },
      { label: "Licensing", to: "/monitoring/licensing", search: { clinic: customerId } },
      { label: "System logs", to: "/monitoring/system-logs", search: { clinic: customerId } },
    ],
  };
}

export function deviceInvestigation(snapshot, deviceId) {
  const device = snapshot.devices.find((item) => item.id === deviceId);
  if (!device) return null;
  const clinicIds = device.clinicIds ?? [device.customerId];
  const clinics = clinicIds.map((id) => snapshot.customers.find((customer) => customer.id === id)).filter(Boolean);
  const errors = snapshot.mobileErrors.filter((error) => error.deviceId === deviceId).slice(0, 10);
  const authRecords = snapshot.authEvents.filter((record) => record.deviceId === deviceId).slice(0, 10);
  const syncRuns = snapshot.syncExecutions.filter((execution) => clinicIds.includes(execution.customerId)).slice(0, 8);

  return {
    device,
    clinics,
    errors,
    authRecords,
    syncRuns,
    links: [
      { label: "Device detail", to: "/devices/$deviceId", params: { deviceId } },
      { label: "Mobile application", to: "/monitoring/mobile-application", search: { clinic: clinicIds[0] } },
      { label: "Authentication", to: "/monitoring/auth-security", search: { clinic: clinicIds[0] } },
      { label: "System logs", to: "/monitoring/system-logs", search: { deviceId } },
    ],
  };
}

export function requestInvestigation(snapshot, requestId) {
  const request = snapshot.apiRequests.find((item) => item.id === requestId);
  if (!request) return null;
  const customer = request.customerId ? snapshot.customers.find((item) => item.id === request.customerId) ?? null : null;
  const events = snapshot.events.filter((event) => event.correlationId === request.correlationId).slice(0, 10);
  const syncRun = snapshot.syncExecutions.find((execution) => execution.correlationId === request.correlationId) ?? null;
  const dbSamples = snapshot.dbSamples.filter((sample) => sample.customerId === request.customerId && !sample.succeeded).slice(0, 8);

  return {
    request,
    customer,
    events,
    syncRun,
    dbSamples,
    links: [
      { label: "Endpoint explorer", to: "/monitoring/backend-api" },
      customer ? clinicLink(customer) : null,
      customer ? { label: "Synchronization", to: "/monitoring/synchronization", search: { clinic: customer.id } } : null,
      { label: "System logs", to: "/monitoring/system-logs", search: { correlationId: request.correlationId } },
    ].filter(Boolean),
  };
}