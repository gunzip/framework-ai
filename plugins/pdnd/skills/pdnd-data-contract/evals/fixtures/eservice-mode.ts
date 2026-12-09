export const EserviceMode = {
  DELIVERY: "DELIVERY",
  RECEIVE: "RECEIVE",
} as const;

export const EserviceTechnology = {
  REST: "REST",
  SOAP: "SOAP",
} as const;

export type EserviceMode = (typeof EserviceMode)[keyof typeof EserviceMode];
