/** Fetches JSON. Throws a `ResponseError` when the response is an error */
export const fetchJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) {
    throw new ResponseError(`${url} failed`, { status: response.status })
  }
  return (await response.json()) as T
}

/** An error the server responded with, by its HTTP status */
export class ResponseError extends Error {
  public override readonly name = `ResponseError`
  public readonly status: number

  public constructor(
    message: string,
    options: ErrorOptions & { status: number },
  ) {
    super(message, options)
    this.status = options.status
  }
}
