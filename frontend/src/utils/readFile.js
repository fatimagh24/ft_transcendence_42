/**
 * Reads a picked File into memory, and keeps trying for a moment when the
 * first read fails (run 31).
 *
 * On Android a File from the picker is a content:// handle; its bytes are not
 * copied, they are read when first touched, and that read fails now and then —
 * NotReadableError from `arrayBuffer()`, or an empty buffer — for the same
 * photo that read fine a moment earlier. Known contributors: the picker still
 * materialising the file when the page reads it (the retry below), and the
 * hidden <input> being cleared before the read (every caller clears it
 * after). Not enough: on the author's Samsung (Brave and Chrome, Android photo
 * picker) NotReadableError still comes back on every retry for a file that
 * read fine a try earlier, even after a fresh load and with the File held
 * against GC. Parked (run 31); needs a remote-devtools session on the phone.
 * The copy this returns means nothing reads the handle again.
 *
 * @param {File} file
 * @returns {Promise<Blob>} an in-memory copy with the file's type
 * @throws {Error} plain message for the toast; `.name` carries the last
 *   browser error name for the console
 */
const WAITS = [0, 250, 700, 1500];

const readOnce = (file) =>
  new Promise((resolve, reject) => {
    // FileReader rather than file.arrayBuffer(): older WebViews lack the
    // latter, and both reach the same bytes.
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsArrayBuffer(file);
  });

export default async function readFileBytes(file) {
  let last = null;
  for (const wait of WAITS) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const bytes = await readOnce(file);
      if (bytes && bytes.byteLength > 0) return new Blob([bytes], { type: file.type });
      last = new Error('empty read');
      last.name = 'EmptyRead';
    } catch (err) {
      last = err;
    }
  }
  const error = new Error('That file could not be read. Pick it again.');
  error.name = last?.name || 'ReadError';
  console.warn('readFileBytes failed', file.name, error.name, last);
  throw error;
}
