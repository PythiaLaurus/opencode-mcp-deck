// @bun
// src/shared/lib/server-file/index.ts
function serverFileTarget(path) {
  const windows = /^[a-z]:[\\/]|^\\\\/iu.test(path);
  const absolute = windows ? /^[a-z]:[\\/]|^\\\\[^\\/]+[\\/][^\\/]+[\\/]/iu.test(path) : path.startsWith("/");
  const pieces = path.split(windows ? /[\\/]/u : /\//u);
  const index = windows ? Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) : path.lastIndexOf("/");
  const file = path.slice(index + 1);
  if (!absolute || path.includes("\x00") || !file || pieces.some((piece) => piece === "." || piece === ".."))
    throw new Error("OpenCode returned an unsafe or non-absolute configuration path.");
  let directory = path.slice(0, index);
  if (index === 0)
    directory = "/";
  else if (windows && index === 2)
    directory = path.slice(0, 3);
  return { location: { directory }, path: file };
}

export { serverFileTarget };
