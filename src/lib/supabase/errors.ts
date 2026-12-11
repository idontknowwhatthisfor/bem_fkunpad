/** Maps Postgres error codes raised by our RPCs to HTTP statuses. */
export function httpStatusFor(code: string | undefined): number {
  switch (code) {
    case "42501": return 403; // insufficient_privilege
    case "P0002": return 404; // no_data_found
    case "22023": return 400; // invalid_parameter_value
    case "23505": return 409; // unique_violation
    default: return 500;
  }
}
