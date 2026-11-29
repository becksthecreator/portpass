// heic-decode ships no types. It turns a HEIC/HEIF file into raw RGBA
// pixels (lib/imageProcess.ts hands them to sharp). `all` reads the
// container first and gives each picture's size before any pixels are
// decoded, so a file can be refused for its size without decoding it.
declare module "heic-decode" {
  type Decoded = { width: number; height: number; data: Uint8ClampedArray };
  type Lazy = { width: number; height: number; decode: () => Promise<Decoded> };
  const decode: ((input: { buffer: Uint8Array }) => Promise<Decoded>) & {
    all: (input: { buffer: Uint8Array }) => Promise<Lazy[] & { dispose: () => void }>;
  };
  export default decode;
}
