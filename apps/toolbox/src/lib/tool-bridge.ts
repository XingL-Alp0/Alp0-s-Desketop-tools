export const TOOL_BRIDGE_CHANNEL = "alp0-tool-bridge-v1";
export const TOOL_BRIDGE_READ_FILE = "read-file";
export const TOOL_BRIDGE_READ_FILE_RESULT = "read-file-result";

export interface ToolBridgeReadFileRequest {
  channel: typeof TOOL_BRIDGE_CHANNEL;
  type: typeof TOOL_BRIDGE_READ_FILE;
  requestId: number;
  path: string;
}

export interface ToolBridgeReadFileSuccess {
  channel: typeof TOOL_BRIDGE_CHANNEL;
  type: typeof TOOL_BRIDGE_READ_FILE_RESULT;
  requestId: number;
  ok: true;
  contentBase64: string;
  mimeType: string;
}

export interface ToolBridgeReadFileFailure {
  channel: typeof TOOL_BRIDGE_CHANNEL;
  type: typeof TOOL_BRIDGE_READ_FILE_RESULT;
  requestId: number;
  ok: false;
  status: number;
  message: string;
}

export type ToolBridgeReadFileResponse =
  | ToolBridgeReadFileSuccess
  | ToolBridgeReadFileFailure;

export function isToolBridgeReadFileRequest(
  value: unknown,
): value is ToolBridgeReadFileRequest {
  if (!value || typeof value !== "object") {
    return false;
  }
  const message = value as Record<string, unknown>;
  return (
    message.channel === TOOL_BRIDGE_CHANNEL &&
    message.type === TOOL_BRIDGE_READ_FILE &&
    typeof message.requestId === "number" &&
    Number.isFinite(message.requestId) &&
    typeof message.path === "string"
  );
}
