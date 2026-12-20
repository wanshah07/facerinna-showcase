/* The part of denomailer 1.6.0 (https://deno.land/x/denomailer@1.6.0/mod.ts) that _shared/mail.ts uses. */
export interface SendConfig { from: string; to: string | string[]; replyTo?: string; subject: string; content?: string; html?: string }
export interface ClientOptions {
  connection: { hostname: string; port?: number; tls?: boolean; auth?: { username: string; password: string } };
  client?: { warning?: 'ignore' | 'log' | 'error' };
  pool?: boolean | { size?: number; timeout?: number };
}
export class SMTPClient { constructor(config: ClientOptions); send(config: SendConfig): Promise<void>; close(): Promise<void> }
