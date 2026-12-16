export type LogLevel = "trace" | "debug" | "info" | "warn" | "error";

export interface LogEvent {
  ts: string;
  level: LogLevel;
  scope: string;
  msg: string;
  opId?: string;
  data?: Readonly<Record<string, unknown>>;
}

const events: LogEvent[] = [];

export function createOperationId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function logEvent(event: Omit<LogEvent, "ts">): void {
  events.push({ ...event, ts: new Date().toISOString() });
  if (events.length > 2_000) events.splice(0, events.length - 2_000);
}

export function readRecentLogs(): readonly LogEvent[] {
  return events.slice();
}

export function clearLogs(): void {
  events.length = 0;
}
