import type { InstalledTool } from "../types";

const DB_NAME = "alp0-toolbox";
const DB_VERSION = 1;
const TOOLS_STORE = "tools";
const FILES_STORE = "files";

interface StoredFiles {
  id: string;
  files: Record<string, Uint8Array>;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("当前环境不支持 IndexedDB，无法在本机保存工具。"),
    );
  }
  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(TOOLS_STORE)) {
          database.createObjectStore(TOOLS_STORE, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(FILES_STORE)) {
          database.createObjectStore(FILES_STORE, { keyPath: "id" });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };
        resolve(database);
      };
      request.onerror = () => {
        databasePromise = null;
        reject(request.error ?? new Error("无法打开本地工具数据库。"));
      };
      request.onblocked = () => {
        databasePromise = null;
        reject(new Error("本地工具数据库被其他标签页占用，请关闭其他工具箱标签页后重试。"));
      };
    });
  }
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("读取本地数据失败。"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("写入本地数据失败。"));
    transaction.onabort = () => reject(transaction.error ?? new Error("写入本地数据被中止。"));
  });
}

export async function listInstalledTools(): Promise<InstalledTool[]> {
  const database = await openDatabase();
  const transaction = database.transaction(TOOLS_STORE, "readonly");
  const done = transactionDone(transaction);
  const request = transaction.objectStore(TOOLS_STORE).getAll() as IDBRequest<InstalledTool[]>;
  const tools = await requestResult(request);
  await done;
  return tools;
}

export async function getInstalledTool(id: string): Promise<InstalledTool | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(TOOLS_STORE, "readonly");
  const done = transactionDone(transaction);
  const request = transaction.objectStore(TOOLS_STORE).get(id) as IDBRequest<InstalledTool | undefined>;
  const tool = await requestResult(request);
  await done;
  return tool;
}

export async function getInstalledToolFiles(
  id: string,
): Promise<Record<string, Uint8Array> | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(FILES_STORE, "readonly");
  const done = transactionDone(transaction);
  const request = transaction.objectStore(FILES_STORE).get(id) as IDBRequest<
    StoredFiles | undefined
  >;
  const stored = await requestResult(request);
  await done;
  return stored?.files;
}

export async function saveInstalledTool(
  tool: InstalledTool,
  files: Record<string, Uint8Array>,
): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([TOOLS_STORE, FILES_STORE], "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore(TOOLS_STORE).put(tool);
  transaction.objectStore(FILES_STORE).put({ id: tool.id, files } satisfies StoredFiles);
  await done;
}

export async function deleteInstalledTool(id: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([TOOLS_STORE, FILES_STORE], "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore(TOOLS_STORE).delete(id);
  transaction.objectStore(FILES_STORE).delete(id);
  await done;
}

export async function clearInstalledTools(): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([TOOLS_STORE, FILES_STORE], "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore(TOOLS_STORE).clear();
  transaction.objectStore(FILES_STORE).clear();
  await done;
}
