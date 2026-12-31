/** Small lookups shared by tables and detail panels. */
import { servicesForClinic } from "./catalog.js";

export function customerName(customers, customerId) {
  if (!customerId) return "All clinics";
  return customers?.find((customer) => customer.id === customerId)?.name ?? customerId;
}

export function clinicLabel(customers, customerId) {
  if (!customerId) return "All clinics";
  const customer = customers?.find((item) => item.id === customerId);
  return customer ? `${customer.name}` : customerId;
}

export function serviceName(services, serviceInstanceId) {
  if (!serviceInstanceId) return "—";
  const service = services?.find((item) => item.id === serviceInstanceId);
  return service ? `${service.hostname}` : serviceInstanceId;
}

/** Every installation serving a clinic, as a display string. */
export function serviceHostnames(services, customerId) {
  if (!customerId) return "—";
  const scoped = servicesForClinic(services, customerId);
  return scoped.length > 0 ? scoped.map((service) => service.hostname).join(", ") : "—";
}

export function customerCode(customers, customerId) {
  return customers?.find((customer) => customer.id === customerId)?.code ?? "—";
}