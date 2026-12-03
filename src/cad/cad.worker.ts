import opencascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import { makeBaseBox, setOC } from 'replicad';

type CadRequest = { id: string; type: 'kernel-smoke-test' };
type CadResponse =
  | { id: string; ok: true; fileName: string; mimeType: string; bytes: ArrayBuffer }
  | { id: string; ok: false; error: string };

let kernelReady: Promise<void> | undefined;

async function initializeKernel(): Promise<void> {
  if (!kernelReady) {
    kernelReady = (async () => {
      const oc = await opencascade({ locateFile: () => wasmUrl });
      setOC(oc);
    })().catch((error: unknown) => {
      kernelReady = undefined;
      throw error;
    });
  }
  await kernelReady;
}

const workerScope = self as unknown as {
  addEventListener: (type: 'message', listener: (event: MessageEvent<CadRequest>) => void) => void;
  postMessage: (message: CadResponse, transfer?: Transferable[]) => void;
};

workerScope.addEventListener('message', async (event: MessageEvent<CadRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'kernel-smoke-test' || typeof request.id !== 'string') return;

  try {
    await initializeKernel();

    // Deliberately exports a calibration primitive only. This is not wheel geometry.
    const calibrationSolid = makeBaseBox(10, 10, 10);
    const stepBlob = calibrationSolid.blobSTEP();
    const bytes = await stepBlob.arrayBuffer();
    const response: CadResponse = {
      id: request.id,
      ok: true,
      fileName: 'uranus-cad-kernel-calibration-10mm.step',
      mimeType: 'application/step',
      bytes,
    };
    workerScope.postMessage(response, [bytes]);
  } catch (error) {
    const response: CadResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'OpenCascade CAD kernel initialization or STEP export failed.',
    };
    workerScope.postMessage(response);
  }
});
