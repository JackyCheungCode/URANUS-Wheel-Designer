import type { WheelDesign } from '../model/wheelSchema';

type CadWorkerResponse =
  | { id: string; ok: true; fileName: string; mimeType: string; bytes: ArrayBuffer; description?: string }
  | { id: string; ok: false; error: string };

type PendingRequest = {
  resolve: (response: Extract<CadWorkerResponse, { ok: true }>) => void;
  reject: (error: Error) => void;
};

let worker: Worker | undefined;
let requestSequence = 0;
const pending = new Map<string, PendingRequest>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./cad.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent<CadWorkerResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.ok) request.resolve(response);
    else request.reject(new Error(response.error));
  });
  worker.addEventListener('error', (event) => {
    const error = new Error(event.message || 'CAD worker failed.');
    pending.forEach((request) => request.reject(error));
    pending.clear();
    worker?.terminate();
    worker = undefined;
  });
  return worker;
}

/** Runs a 10 mm calibration-solid STEP export to verify the WASM kernel pipeline. */
export function runCadKernelSmokeTest(): Promise<{ fileName: string; mimeType: string; blob: Blob }> {
  const id = `cad-${Date.now()}-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (response) => resolve({
        fileName: response.fileName,
        mimeType: response.mimeType,
        blob: new Blob([response.bytes], { type: response.mimeType }),
      }),
      reject,
    });
    try {
      getWorker().postMessage({ id, type: 'kernel-smoke-test' });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Unable to start CAD worker.'));
    }
  });
}


/** Builds and exports the exact millimetre-based mounting interface only. */
export function runWheelInterfaceStep(design: WheelDesign): Promise<{ fileName: string; mimeType: string; blob: Blob; description: string }> {
  const id = `cad-interface-${Date.now()}-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (response) => resolve({
        fileName: response.fileName,
        mimeType: response.mimeType,
        blob: new Blob([response.bytes], { type: response.mimeType }),
        description: response.description ?? 'Mounting interface STEP exported.',
      }),
      reject,
    });
    try {
      getWorker().postMessage({ id, type: 'wheel-interface-step', design });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Unable to start CAD worker.'));
    }
  });
}


/** Builds and exports the revolved barrel-section prototype in millimetres. */
export function runWheelBarrelStep(design: WheelDesign): Promise<{ fileName: string; mimeType: string; blob: Blob; description: string }> {
  const id = `cad-barrel-${Date.now()}-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (response) => resolve({
        fileName: response.fileName,
        mimeType: response.mimeType,
        blob: new Blob([response.bytes], { type: response.mimeType }),
        description: response.description ?? 'Barrel prototype STEP exported.',
      }),
      reject,
    });
    try {
      getWorker().postMessage({ id, type: 'wheel-barrel-step', design });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Unable to start CAD worker.'));
    }
  });
}


/** Builds the current parametric spoke branches as separate B-rep assembly solids. */
export function runSpokeBranchPrototypeStep(design: WheelDesign): Promise<{ fileName: string; mimeType: string; blob: Blob; description: string }> {
  const id = `cad-spokes-${Date.now()}-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (response) => resolve({
        fileName: response.fileName,
        mimeType: response.mimeType,
        blob: new Blob([response.bytes], { type: response.mimeType }),
        description: response.description ?? 'Spoke branch prototype STEP exported.',
      }),
      reject,
    });
    try {
      getWorker().postMessage({ id, type: 'wheel-spoke-prototype-step', design });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Unable to start CAD worker.'));
    }
  });
}


/** Exports the full parametric wheel as a named, millimetre-based STEP assembly. */
export function runWheelAssemblyStep(design: WheelDesign): Promise<{ fileName: string; mimeType: string; blob: Blob; description: string }> {
  const id = `cad-assembly-${Date.now()}-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (response) => resolve({
        fileName: response.fileName,
        mimeType: response.mimeType,
        blob: new Blob([response.bytes], { type: response.mimeType }),
        description: response.description ?? 'Full wheel assembly STEP exported.',
      }),
      reject,
    });
    try {
      getWorker().postMessage({ id, type: 'wheel-assembly-step', design });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Unable to start CAD worker.'));
    }
  });
}
