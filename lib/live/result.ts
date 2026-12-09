// What a service function gives back to a route: data on success, or an HTTP
// status and message on failure. The route turns it into a response, so the
// service code never needs to know about HTTP.
export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

export const  success = <T>(data: T): ServiceResult<T> => {
  return { ok: true, data };
}

export const failure = (status: number, message: string): ServiceResult<never> => {
  return { ok: false, status, message };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Postgres throws on a malformed uuid, so check before asking.
export const isUuid = (value: unknown): value is string => {
  return typeof value === "string" && UUID.test(value);
}