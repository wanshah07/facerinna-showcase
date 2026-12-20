/* A stand-in for the Deno globals the functions use, for tools/fn-check.mjs only. The real types come with Deno. */
declare namespace Deno {
  function serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  const env: { get(name: string): string | undefined };
  function connectTls(options: { hostname: string; port: number }): Promise<unknown>;
}
