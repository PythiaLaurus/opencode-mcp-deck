// @bun
// src/app/native/configuration-file-capabilities.ts
function configurationFileCapabilities(client) {
  const read = typeof client?.config?.get === "function";
  return {
    read,
    edit: read && typeof client?.file?.read === "function" && typeof client?.experimental?.file?.write === "function"
  };
}

export { configurationFileCapabilities };
