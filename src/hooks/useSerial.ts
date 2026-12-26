import { useCallback, useEffect, useRef, useState } from 'react';

export const serialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

/** Web Serial connection at 9600 baud that emits complete lines. */
export function useSerial(onLine: (line: string) => void, onStatus: (msg: string) => void) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const portRef = useRef<SerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
  const pipeRef = useRef<Promise<void> | null>(null);
  const keepReading = useRef(false);
  const onLineRef = useRef(onLine);
  const onStatusRef = useRef(onStatus);

  useEffect(() => {
    onLineRef.current = onLine;
    onStatusRef.current = onStatus;
  });

  const cleanup = useCallback(async () => {
    keepReading.current = false;
    try {
      await readerRef.current?.cancel();
    } catch {
      /* ignore */
    }
    try {
      await pipeRef.current;
    } catch {
      /* ignore */
    }
    try {
      await portRef.current?.close();
    } catch {
      /* ignore */
    }
    readerRef.current = null;
    pipeRef.current = null;
    portRef.current = null;
    setConnected(false);
  }, []);

  const readLoop = useCallback(
    async (port: SerialPort) => {
      let buffer = '';
      while (port.readable && keepReading.current) {
        const decoder = new TextDecoderStream();
        pipeRef.current = port.readable
          .pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>)
          .catch(() => undefined);
        const reader = decoder.readable.getReader();
        readerRef.current = reader;
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += value;
            let idx: number;
            while ((idx = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, idx).replace(/\r$/, '');
              buffer = buffer.slice(idx + 1);
              if (line.trim()) onLineRef.current(line);
            }
          }
        } catch (e) {
          if (keepReading.current) onStatusRef.current(`Error de lectura: ${(e as Error).message}`);
        } finally {
          reader.releaseLock();
        }
        if (!keepReading.current) break;
        await pipeRef.current;
      }
      if (keepReading.current) {
        onStatusRef.current('El Arduino se desconectó.');
        await cleanup();
      }
    },
    [cleanup],
  );

  const connect = useCallback(async () => {
    if (!serialSupported) {
      onStatusRef.current('Web Serial no está disponible en este navegador. Usa Google Chrome o Microsoft Edge.');
      return;
    }
    setConnecting(true);
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      portRef.current = port;
      keepReading.current = true;
      setConnected(true);
      onStatusRef.current('Conectado a 9600 baud. El Arduino se reinicia al abrir el puerto, espera ~2 s.');
      void readLoop(port);
    } catch (e) {
      const err = e as Error;
      if (err.name !== 'NotFoundError') onStatusRef.current(`No se pudo conectar: ${err.message}`);
      else onStatusRef.current('Conexión cancelada: no se eligió ningún puerto.');
    } finally {
      setConnecting(false);
    }
  }, [readLoop]);

  const disconnect = useCallback(async () => {
    await cleanup();
    onStatusRef.current('Puerto serial cerrado.');
  }, [cleanup]);

  const write = useCallback(async (cmd: string) => {
    const port = portRef.current;
    if (!port?.writable) return false;
    const writer = port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(`${cmd}\n`));
      return true;
    } catch (e) {
      onStatusRef.current(`Error al enviar: ${(e as Error).message}`);
      return false;
    } finally {
      writer.releaseLock();
    }
  }, []);

  useEffect(() => {
    if (!serialSupported) return;
    const onDisconnect = (ev: Event) => {
      if ((ev.target as SerialPort) === portRef.current) {
        onStatusRef.current('El Arduino se desconectó (cable USB).');
        void cleanup();
      }
    };
    navigator.serial.addEventListener('disconnect', onDisconnect);
    return () => navigator.serial.removeEventListener('disconnect', onDisconnect);
  }, [cleanup]);

  return { supported: serialSupported, connected, connecting, connect, disconnect, write };
}
