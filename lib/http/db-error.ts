/**
 * Maps a PostgREST/Postgres error code to the HTTP status the API should use.
 *
 * The profile routes used to answer 403 for every failure, which told the user
 * "you are not allowed" when the real problem was an invalid value or a broken
 * connection. Callers keep their own user-facing message and only borrow the
 * status from here.
 */
const STATUS_BY_CODE: Record<string, number> = {
  // Row Level Security / missing table privilege.
  "42501": 403,
  // Expired or missing JWT (PostgREST).
  PGRST301: 401,
  // Constraint and value errors: the payload is wrong, not the caller.
  "23502": 422, // not_null_violation
  "23503": 422, // foreign_key_violation
  "23514": 422, // check_violation
  "22001": 422, // string_data_right_truncation
  "22P02": 422, // invalid_text_representation
  "22023": 422, // invalid_parameter_value
};

export function statusForDbError(code: string | undefined): number {
  if (!code) return 500;
  return STATUS_BY_CODE[code] ?? 500;
}
