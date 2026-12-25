// Auto deco's generating, off the page's own thread, so that the editor keeps moving and Cancel works at once (it ends
// this worker). tm_autodeco.js starts one for every run and sends {files, parts, opts}: files are the page's own script
// addresses, so a worker never mixes versions. Back come {progress, text}, then {done: result} or {failed, loaded}.
const START = 0.03;
self.addEventListener('message', (e) => {
  if (!e.data?.files) return; // tm_runtime.js has messages of its own
  const { files, parts, opts } = e.data;
  let loaded = false,
    last = 0,
    said = null;
  try {
    const tell = (share, text) => {
      const now = performance.now();
      if (text == said && now - last < 60) return;
      (last = now), (said = text);
      self.postMessage({ progress: share, text });
    };
    // One by one: they make up a few hundredths of the whole.
    files.forEach((f, i) => (importScripts(f), tell((START * (i + 1)) / files.length, 'Getting the blocks ready')));
    loaded = true;
    opts.progress = (share, text) => tell(START + (1 - START) * share, text);
    self.postMessage({ done: self.TM.autodeco.engine.decorate(parts, opts) });
  } catch (err) {
    console.error('Auto deco:', err);
    self.postMessage({ failed: String(err?.message ?? err), loaded });
  }
});
