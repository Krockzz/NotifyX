
export class NotifyXError extends Error {
  constructor(message, { statusCode = null, code = "UNKNOWN_ERROR", cause } = {}) {
    super(message);

    this.name = "NotifyXError";
    this.statusCode = statusCode;
    this.code = code;

    if (cause) {
      this.cause = cause;
    }
  }
}
