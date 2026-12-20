let boot;

async function initialize() {
  const indexURL = new URL("./pyodide-0.29.0/", self.location.href).href;
  importScripts(`${indexURL}pyodide.js`);
  const python = await loadPyodide({ indexURL });
  const response = await fetch("./battle-engine.zip");
  if (!response.ok) throw new Error("The battle engine could not be loaded.");
  python.unpackArchive(await response.arrayBuffer(), "zip");
  return python.pyimport("battle").request;
}

self.addEventListener("message", async ({ data }) => {
  const { id, path, method, body, save } = data;
  try {
    const request = await (boot ??= initialize());
    self.postMessage({ id, ...JSON.parse(request(path, method, body, save)) });
  } catch (error) {
    console.error(error);
    self.postMessage({ id, error: "The battle engine could not start. Return to the preview and try again." });
  }
});
